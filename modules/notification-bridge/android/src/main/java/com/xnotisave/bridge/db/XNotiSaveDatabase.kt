package com.xnotisave.bridge.db

import android.content.Context
import android.util.Log
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import com.xnotisave.bridge.security.DatabaseKeyManager
import com.xnotisave.bridge.security.DatabaseSecurityErrorCode
import com.xnotisave.bridge.security.DatabaseSecurityException
import net.zetetic.database.sqlcipher.SQLiteDatabase
import net.zetetic.database.sqlcipher.SupportOpenHelperFactory
import java.io.File
import java.io.FileInputStream
import java.util.concurrent.atomic.AtomicBoolean

data class DatabaseSecurityStatus(
  val isEncrypted: Boolean,
  val keyAlias: String,
  val hasKeyMaterial: Boolean,
  val isReady: Boolean,
  val errorCode: String?,
  val errorMessage: String?
)

@Database(
  entities = [
    NotificationRecordEntity::class,
    NotificationEventEntity::class,
    NotificationMessageEntity::class,
    MonitoredAppEntity::class
  ],
  version = 2,
  exportSchema = true
)
abstract class XNotiSaveDatabase : RoomDatabase() {
  abstract fun notificationRecordDao(): NotificationRecordDao
  abstract fun notificationEventDao(): NotificationEventDao
  abstract fun notificationMessageDao(): NotificationMessageDao
  abstract fun monitoredAppDao(): MonitoredAppDao

  companion object {
    private const val TAG = "XNotiSaveDB"
    const val DATABASE_NAME = "xnotisave_archive.db"
    private val SQLITE_PLAINTEXT_HEADER = "SQLite format 3\u0000".toByteArray(Charsets.US_ASCII)

    @Volatile
    private var INSTANCE: XNotiSaveDatabase? = null

    @Volatile
    private var lastErrorCode: String? = null

    @Volatile
    private var lastErrorMessage: String? = null

    private val sqlCipherLoaded = AtomicBoolean(false)

    val MIGRATION_1_2 = object : Migration(1, 2) {
      override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL(
          "ALTER TABLE notification_records ADD COLUMN isPermanentlyRedacted INTEGER NOT NULL DEFAULT 0"
        )
        db.execSQL(
          "ALTER TABLE monitored_apps ADD COLUMN redactPreviews INTEGER NOT NULL DEFAULT 0"
        )
      }
    }

    private val MIGRATIONS: Array<Migration> = arrayOf(MIGRATION_1_2)

    fun getInstance(context: Context): XNotiSaveDatabase {
      return INSTANCE ?: synchronized(this) {
        INSTANCE ?: buildEncryptedDatabase(context.applicationContext).also {
          INSTANCE = it
          lastErrorCode = null
          lastErrorMessage = null
        }
      }
    }

    fun getSecurityStatus(context: Context): DatabaseSecurityStatus {
      val appContext = context.applicationContext
      val hasKey = DatabaseKeyManager.hasKeyMaterial(appContext)
      val alias = DatabaseKeyManager.getKeyAlias()

      if (INSTANCE != null && lastErrorCode == null) {
        return DatabaseSecurityStatus(
          isEncrypted = true,
          keyAlias = alias,
          hasKeyMaterial = hasKey,
          isReady = true,
          errorCode = null,
          errorMessage = null
        )
      }

      return try {
        getInstance(appContext)
        DatabaseSecurityStatus(
          isEncrypted = true,
          keyAlias = alias,
          hasKeyMaterial = DatabaseKeyManager.hasKeyMaterial(appContext),
          isReady = true,
          errorCode = null,
          errorMessage = null
        )
      } catch (sec: DatabaseSecurityException) {
        lastErrorCode = sec.code.name
        lastErrorMessage = sec.message
        DatabaseSecurityStatus(
          isEncrypted = false,
          keyAlias = alias,
          hasKeyMaterial = hasKey,
          isReady = false,
          errorCode = sec.code.name,
          errorMessage = sec.message
        )
      } catch (t: Throwable) {
        lastErrorCode = DatabaseSecurityErrorCode.DATABASE_OPEN_FAILED.name
        lastErrorMessage = t.message ?: "Unable to initialize encrypted database."
        DatabaseSecurityStatus(
          isEncrypted = false,
          keyAlias = alias,
          hasKeyMaterial = hasKey,
          isReady = false,
          errorCode = lastErrorCode,
          errorMessage = lastErrorMessage
        )
      }
    }

    private fun ensureSqlCipherLoaded() {
      if (sqlCipherLoaded.compareAndSet(false, true)) {
        try {
          System.loadLibrary("sqlcipher")
        } catch (t: Throwable) {
          sqlCipherLoaded.set(false)
          throw DatabaseSecurityException(
            DatabaseSecurityErrorCode.DATABASE_OPEN_FAILED,
            "Failed to load SQLCipher native library.",
            t
          )
        }
      }
    }

    private fun buildEncryptedDatabase(appContext: Context): XNotiSaveDatabase {
      ensureSqlCipherLoaded()
      val passphrase = DatabaseKeyManager.getOrCreatePassphrase(appContext)
      val dbFile = appContext.getDatabasePath(DATABASE_NAME)

      if (dbFile.exists() && isPlaintextSqliteFile(dbFile)) {
        migratePlaintextDatabaseToSqlCipher(dbFile, passphrase)
      }

      val factory = SupportOpenHelperFactory(passphrase)
      val db = Room.databaseBuilder(
        appContext,
        XNotiSaveDatabase::class.java,
        DATABASE_NAME
      )
        .openHelperFactory(factory)
        .addMigrations(*MIGRATIONS)
        .setJournalMode(JournalMode.WRITE_AHEAD_LOGGING)
        .build()

      // Verify SQLCipher can actually read the database header/version without silently wiping
      try {
        db.openHelper.writableDatabase
      } catch (t: Throwable) {
        try {
          db.close()
        } catch (_: Throwable) {
        }
        throw DatabaseSecurityException(
          DatabaseSecurityErrorCode.DATABASE_OPEN_FAILED,
          "Encrypted database could not be opened. Existing records were preserved.",
          t
        )
      }

      return db
    }

    private fun isPlaintextSqliteFile(file: File): Boolean {
      if (!file.exists() || file.length() < SQLITE_PLAINTEXT_HEADER.size) {
        return false
      }
      return try {
        val header = ByteArray(SQLITE_PLAINTEXT_HEADER.size)
        FileInputStream(file).use { input ->
          val read = input.read(header)
          read == SQLITE_PLAINTEXT_HEADER.size && header.contentEquals(SQLITE_PLAINTEXT_HEADER)
        }
      } catch (_: Throwable) {
        false
      }
    }

    /**
     * Converts an existing unencrypted Phase 2 Room database into a SQLCipher-encrypted
     * database without losing records. Original DB is never deleted unless encrypted copy
     * is verified readable.
     */
    private fun migratePlaintextDatabaseToSqlCipher(
      plainFile: File,
      passphrase: ByteArray
    ) {
      val encryptedTempFile = File(plainFile.parentFile, "$DATABASE_NAME.enc.tmp")
      val backupFile = File(plainFile.parentFile, "$DATABASE_NAME.plain.bak")
      if (encryptedTempFile.exists()) {
        encryptedTempFile.delete()
      }

      val hexKey = passphrase.joinToString("") { "%02x".format(it) }
      var userVersion = 1

      try {
        val plainDb = SQLiteDatabase.openDatabase(
          plainFile.absolutePath,
          ByteArray(0),
          null,
          SQLiteDatabase.OPEN_READWRITE,
          null
        )
        try {
          plainDb.rawExecSQL("PRAGMA wal_checkpoint(FULL);")
          plainDb.rawQuery("PRAGMA user_version;", null).use { cursor ->
            if (cursor.moveToFirst()) {
              userVersion = cursor.getInt(0)
            }
          }
          val escapedPath = encryptedTempFile.absolutePath.replace("'", "''")
          plainDb.rawExecSQL("ATTACH DATABASE '$escapedPath' AS encrypted KEY \"x'$hexKey'\";")
          plainDb.rawExecSQL("SELECT sqlcipher_export('encrypted');")
          plainDb.rawExecSQL("PRAGMA encrypted.user_version = $userVersion;")
          plainDb.rawExecSQL("DETACH DATABASE encrypted;")
        } finally {
          plainDb.close()
        }

        // Verify the newly encrypted database can be opened and queried with the passphrase
        val verifyDb = SQLiteDatabase.openDatabase(
          encryptedTempFile.absolutePath,
          passphrase,
          null,
          SQLiteDatabase.OPEN_READONLY,
          null
        )
        try {
          verifyDb.rawQuery("SELECT count(*) FROM sqlite_master;", null).use { cursor ->
            if (!cursor.moveToFirst()) {
              throw IllegalStateException("Encrypted database verification returned empty cursor.")
            }
          }
        } finally {
          verifyDb.close()
        }

        if (backupFile.exists()) {
          backupFile.delete()
        }
        if (!plainFile.renameTo(backupFile)) {
          throw IllegalStateException("Unable to stage plaintext database backup.")
        }
        if (!encryptedTempFile.renameTo(plainFile)) {
          backupFile.renameTo(plainFile)
          throw IllegalStateException("Unable to promote encrypted database file.")
        }

        File("${plainFile.path}-wal").delete()
        File("${plainFile.path}-shm").delete()
        backupFile.delete()
        Log.i(TAG, "Successfully migrated plaintext Phase 2 archive to SQLCipher encryption.")
      } catch (t: Throwable) {
        if (encryptedTempFile.exists()) {
          encryptedTempFile.delete()
        }
        throw DatabaseSecurityException(
          DatabaseSecurityErrorCode.ENCRYPTION_MIGRATION_FAILED,
          "Plaintext-to-SQLCipher migration failed. Original database preserved.",
          t
        )
      }
    }
  }
}

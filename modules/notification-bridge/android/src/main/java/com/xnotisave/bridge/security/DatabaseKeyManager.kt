package com.xnotisave.bridge.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

enum class DatabaseSecurityErrorCode {
  KEYSTORE_UNAVAILABLE,
  KEY_INVALIDATED,
  KEY_FILE_CORRUPT,
  DECRYPTION_FAILED,
  ENCRYPTION_MIGRATION_FAILED,
  DATABASE_OPEN_FAILED
}

class DatabaseSecurityException(
  val code: DatabaseSecurityErrorCode,
  message: String,
  cause: Throwable? = null
) : Exception(message, cause)

object DatabaseKeyManager {
  private const val ANDROID_KEYSTORE = "AndroidKeyStore"
  private const val KEY_ALIAS = "xnotisave_db_master_key_v1"
  private const val TRANSFORMATION = "AES/GCM/NoPadding"
  private const val GCM_TAG_LENGTH_BITS = 128
  private const val KEY_FILE_NAME = "xnotisave_key.bin"
  private const val PASSPHRASE_BYTE_LENGTH = 32
  private const val KEY_FORMAT_VERSION = 1

  @Synchronized
  fun getOrCreatePassphrase(context: Context): ByteArray {
    val appContext = context.applicationContext
    val keyFile = File(appContext.filesDir, KEY_FILE_NAME)

    if (keyFile.exists()) {
      return unwrapStoredPassphrase(keyFile)
    }

    val keyStore = loadKeyStore()
    val secretKey = getOrCreateKeystoreSecretKey(keyStore)

    val rawPassphrase = ByteArray(PASSPHRASE_BYTE_LENGTH)
    SecureRandom().nextBytes(rawPassphrase)

    wrapAndSavePassphrase(keyFile, secretKey, rawPassphrase)
    return rawPassphrase
  }

  fun hasKeyMaterial(context: Context): Boolean {
    return File(context.applicationContext.filesDir, KEY_FILE_NAME).exists()
  }

  fun getKeyAlias(): String = KEY_ALIAS

  private fun loadKeyStore(): KeyStore {
    return try {
      KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    } catch (t: Throwable) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.KEYSTORE_UNAVAILABLE,
        "Android Keystore is unavailable on this device.",
        t
      )
    }
  }

  private fun getOrCreateKeystoreSecretKey(keyStore: KeyStore): SecretKey {
    try {
      val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
      if (existing != null) {
        return existing
      }

      val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
      val spec = KeyGenParameterSpec.Builder(
        KEY_ALIAS,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .setRandomizedEncryptionRequired(true)
        .build()

      generator.init(spec)
      return generator.generateKey()
    } catch (t: Throwable) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.KEYSTORE_UNAVAILABLE,
        "Failed to initialize Android Keystore key.",
        t
      )
    }
  }

  private fun wrapAndSavePassphrase(
    keyFile: File,
    secretKey: SecretKey,
    rawPassphrase: ByteArray
  ) {
    try {
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.ENCRYPT_MODE, secretKey)
      val iv = cipher.iv
      val encryptedBytes = cipher.doFinal(rawPassphrase)

      val tempFile = File(keyFile.parentFile, "$KEY_FILE_NAME.tmp")
      DataOutputStream(FileOutputStream(tempFile)).use { out ->
        out.writeInt(KEY_FORMAT_VERSION)
        out.writeInt(iv.size)
        out.write(iv)
        out.writeInt(encryptedBytes.size)
        out.write(encryptedBytes)
        out.flush()
      }
      if (!tempFile.renameTo(keyFile)) {
        tempFile.copyTo(keyFile, overwrite = true)
        tempFile.delete()
      }
    } catch (t: Throwable) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.KEYSTORE_UNAVAILABLE,
        "Failed to wrap database key with Android Keystore.",
        t
      )
    }
  }

  private fun unwrapStoredPassphrase(keyFile: File): ByteArray {
    val keyStore = loadKeyStore()
    val secretKey = try {
      keyStore.getKey(KEY_ALIAS, null) as? SecretKey
    } catch (t: KeyPermanentlyInvalidatedException) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.KEY_INVALIDATED,
        "Android Keystore key was permanently invalidated. Existing encrypted archive is preserved.",
        t
      )
    } catch (t: Throwable) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.KEYSTORE_UNAVAILABLE,
        "Unable to load Android Keystore key for existing encrypted archive.",
        t
      )
    } ?: throw DatabaseSecurityException(
      DatabaseSecurityErrorCode.KEY_INVALIDATED,
      "Android Keystore key entry missing while encrypted key material exists. Database was not deleted."
    )

    val iv: ByteArray
    val ciphertext: ByteArray
    try {
      DataInputStream(FileInputStream(keyFile)).use { input ->
        val version = input.readInt()
        if (version != KEY_FORMAT_VERSION) {
          throw DatabaseSecurityException(
            DatabaseSecurityErrorCode.KEY_FILE_CORRUPT,
            "Unsupported wrapped key format version: $version"
          )
        }
        val ivLen = input.readInt()
        if (ivLen !in 12..32) {
          throw DatabaseSecurityException(
            DatabaseSecurityErrorCode.KEY_FILE_CORRUPT,
            "Invalid IV length in wrapped key file."
          )
        }
        iv = ByteArray(ivLen)
        input.readFully(iv)

        val cipherLen = input.readInt()
        if (cipherLen !in 16..256) {
          throw DatabaseSecurityException(
            DatabaseSecurityErrorCode.KEY_FILE_CORRUPT,
            "Invalid ciphertext length in wrapped key file."
          )
        }
        ciphertext = ByteArray(cipherLen)
        input.readFully(ciphertext)
      }
    } catch (e: DatabaseSecurityException) {
      throw e
    } catch (t: Throwable) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.KEY_FILE_CORRUPT,
        "Stored encrypted key material could not be read.",
        t
      )
    }

    return try {
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
      cipher.doFinal(ciphertext)
    } catch (t: KeyPermanentlyInvalidatedException) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.KEY_INVALIDATED,
        "Android Keystore key was permanently invalidated. Existing encrypted archive is preserved.",
        t
      )
    } catch (t: AEADBadTagException) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.DECRYPTION_FAILED,
        "Android Keystore failed to authenticate wrapped database key.",
        t
      )
    } catch (t: Throwable) {
      throw DatabaseSecurityException(
        DatabaseSecurityErrorCode.DECRYPTION_FAILED,
        "Failed to decrypt SQLCipher database key using Android Keystore.",
        t
      )
    }
  }
}


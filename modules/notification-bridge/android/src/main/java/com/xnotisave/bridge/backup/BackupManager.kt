package com.xnotisave.bridge.backup

import android.content.Context
import android.net.Uri
import android.util.Log
import com.xnotisave.bridge.db.MonitoredAppEntity
import com.xnotisave.bridge.db.NotificationEventEntity
import com.xnotisave.bridge.db.NotificationMessageEntity
import com.xnotisave.bridge.db.NotificationRecordEntity
import com.xnotisave.bridge.db.XNotiSaveDatabase
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.OutputStream
import java.security.MessageDigest
import java.util.UUID

data class ExportSummary(
  val formatVersion: Int,
  val encrypted: Boolean,
  val exportedAt: Long,
  val recordCount: Int,
  val eventCount: Int,
  val messageCount: Int,
  val appCount: Int,
  val byteSize: Long
)

data class BackupPreviewResult(
  val valid: Boolean,
  val requiresPassphrase: Boolean,
  val error: String?,
  val formatVersion: Int,
  val encrypted: Boolean,
  val exportedAt: Long,
  val totalRecordsInFile: Int,
  val newRecordsCount: Int,
  val duplicateRecordsCount: Int,
  val totalEventsInFile: Int,
  val newEventsCount: Int,
  val duplicateEventsCount: Int,
  val totalMessagesInFile: Int,
  val appsCount: Int,
  val excludedAppsCount: Int,
  val maskedAppsCount: Int,
  val skippedInvalidCount: Int
)

data class BackupImportResult(
  val success: Boolean,
  val error: String?,
  val mode: String,
  val importedRecords: Int,
  val skippedDuplicateRecords: Int,
  val importedEvents: Int,
  val skippedDuplicateEvents: Int,
  val importedMessages: Int,
  val restoredAppRulesCount: Int,
  val skippedInvalidCount: Int
)

private data class ParsedBackupData(
  val formatVersion: Int,
  val encrypted: Boolean,
  val exportedAt: Long,
  val apps: List<MonitoredAppEntity>,
  val records: List<NotificationRecordEntity>,
  val events: List<NotificationEventEntity>,
  val messages: List<NotificationMessageEntity>,
  val skippedInvalidCount: Int
)

object BackupManager {
  private const val TAG = "XNotiSaveBackup"
  const val SUPPORTED_FORMAT_VERSION = 1
  private const val MAX_IMPORT_BYTES = 50 * 1024 * 1024
  private const val SQLITE_CHUNK_SIZE = 400

  fun exportToUri(
    context: Context,
    uri: Uri,
    packageNames: List<String>?,
    fromTimestamp: Long?,
    toTimestamp: Long?,
    password: String?
  ): ExportSummary {
    val (bytes, summary) = buildSerializedBackup(
      context = context,
      packageNames = packageNames,
      fromTimestamp = fromTimestamp,
      toTimestamp = toTimestamp,
      password = password
    )

    context.contentResolver.openOutputStream(uri)?.use { stream ->
      writeBytes(stream, bytes)
    } ?: throw IllegalStateException("Unable to open destination file for writing.")

    return summary
  }

  fun exportToShareCacheFile(
    context: Context,
    fileName: String,
    packageNames: List<String>?,
    fromTimestamp: Long?,
    toTimestamp: Long?,
    password: String?
  ): Pair<File, ExportSummary> {
    val (bytes, summary) = buildSerializedBackup(
      context = context,
      packageNames = packageNames,
      fromTimestamp = fromTimestamp,
      toTimestamp = toTimestamp,
      password = password
    )

    val exportsDir = File(context.cacheDir, "exports")
    if (!exportsDir.exists()) {
      exportsDir.mkdirs()
    } else {
      // Remove stale temporary export files
      exportsDir.listFiles()?.forEach { old ->
        if (System.currentTimeMillis() - old.lastModified() > 3_600_000L) {
          old.delete()
        }
      }
    }

    val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
    val outFile = File(exportsDir, safeName)
    outFile.writeBytes(bytes)
    return outFile to summary
  }

  fun previewBackupFromUri(
    context: Context,
    uri: Uri,
    password: String?
  ): BackupPreviewResult {
    return try {
      val rootJson = readJsonObjectFromUri(context, uri)
      val header = validateOuterEnvelope(rootJson)
      if (header.encrypted && password.isNullOrEmpty()) {
        return BackupPreviewResult(
          valid = true,
          requiresPassphrase = true,
          error = null,
          formatVersion = header.formatVersion,
          encrypted = true,
          exportedAt = header.exportedAt,
          totalRecordsInFile = 0,
          newRecordsCount = 0,
          duplicateRecordsCount = 0,
          totalEventsInFile = 0,
          newEventsCount = 0,
          duplicateEventsCount = 0,
          totalMessagesInFile = 0,
          appsCount = 0,
          excludedAppsCount = 0,
          maskedAppsCount = 0,
          skippedInvalidCount = 0
        )
      }

      val parsed = parseBackupContent(rootJson, password)
      val db = XNotiSaveDatabase.getInstance(context)

      val existingIdentities = db.notificationRecordDao().getAllIdentities()
      val existingIds = HashSet<String>(existingIdentities.size)
      val existingSignatures = HashMap<String, String>(existingIdentities.size)
      for (item in existingIdentities) {
        existingIds.add(item.id)
        existingSignatures[recordSignature(item.notificationKey, item.postedAt, item.contentHash)] =
          item.id
      }

      var newRecords = 0
      var dupRecords = 0
      val remappedRecordIds = HashMap<String, String>(parsed.records.size)

      for (rec in parsed.records) {
        val sig = recordSignature(rec.notificationKey, rec.postedAt, rec.contentHash)
        val matchedExistingId = when {
          existingIds.contains(rec.id) -> rec.id
          existingSignatures.containsKey(sig) -> existingSignatures[sig]
          else -> null
        }
        if (matchedExistingId != null) {
          dupRecords += 1
          remappedRecordIds[rec.id] = matchedExistingId
        } else {
          newRecords += 1
          remappedRecordIds[rec.id] = rec.id
        }
      }

      val existingEventIdentities = db.notificationEventDao().getAllIdentities()
      val existingEventIds = HashSet<String>(existingEventIdentities.size)
      val existingEventSignatures = HashSet<String>(existingEventIdentities.size)
      for (ev in existingEventIdentities) {
        existingEventIds.add(ev.id)
        existingEventSignatures.add(
          eventSignature(ev.notificationRecordId, ev.eventType, ev.eventTimestamp)
        )
      }

      var newEvents = 0
      var dupEvents = 0
      for (ev in parsed.events) {
        val targetRecordId = remappedRecordIds[ev.notificationRecordId] ?: ev.notificationRecordId
        val sig = eventSignature(targetRecordId, ev.eventType, ev.eventTimestamp)
        if (existingEventIds.contains(ev.id) || existingEventSignatures.contains(sig)) {
          dupEvents += 1
        } else {
          newEvents += 1
        }
      }

      BackupPreviewResult(
        valid = true,
        requiresPassphrase = false,
        error = null,
        formatVersion = parsed.formatVersion,
        encrypted = parsed.encrypted,
        exportedAt = parsed.exportedAt,
        totalRecordsInFile = parsed.records.size,
        newRecordsCount = newRecords,
        duplicateRecordsCount = dupRecords,
        totalEventsInFile = parsed.events.size,
        newEventsCount = newEvents,
        duplicateEventsCount = dupEvents,
        totalMessagesInFile = parsed.messages.size,
        appsCount = parsed.apps.size,
        excludedAppsCount = parsed.apps.count { it.isExcluded },
        maskedAppsCount = parsed.apps.count { it.redactPreviews },
        skippedInvalidCount = parsed.skippedInvalidCount
      )
    } catch (t: Throwable) {
      Log.w(TAG, "Backup preview failed: ${t.javaClass.simpleName}")
      BackupPreviewResult(
        valid = false,
        requiresPassphrase = false,
        error = sanitizeBackupError(t),
        formatVersion = 0,
        encrypted = false,
        exportedAt = 0L,
        totalRecordsInFile = 0,
        newRecordsCount = 0,
        duplicateRecordsCount = 0,
        totalEventsInFile = 0,
        newEventsCount = 0,
        duplicateEventsCount = 0,
        totalMessagesInFile = 0,
        appsCount = 0,
        excludedAppsCount = 0,
        maskedAppsCount = 0,
        skippedInvalidCount = 0
      )
    }
  }

  fun importBackupFromUri(
    context: Context,
    uri: Uri,
    mode: String,
    password: String?
  ): BackupImportResult {
    val normalizedMode = if (mode == "replace") "replace" else "merge"
    return try {
      val rootJson = readJsonObjectFromUri(context, uri)
      val parsed = parseBackupContent(rootJson, password)
      val db = XNotiSaveDatabase.getInstance(context)

      var importedRecords = 0
      var skippedDuplicateRecords = 0
      var importedEvents = 0
      var skippedDuplicateEvents = 0
      var importedMessages = 0
      var restoredAppRulesCount = 0

      db.runInTransaction {
        val appDao = db.monitoredAppDao()
        val recordDao = db.notificationRecordDao()
        val eventDao = db.notificationEventDao()
        val messageDao = db.notificationMessageDao()

        if (normalizedMode == "replace") {
          messageDao.clearAll()
          eventDao.clearAll()
          recordDao.clearAll()
          appDao.clearAll()

          for (app in parsed.apps) {
            appDao.upsert(app)
            restoredAppRulesCount += 1
          }
          for (rec in parsed.records) {
            ensureAppExists(appDao, rec)
            recordDao.insert(rec)
            importedRecords += 1
          }
          val validRecordIds = parsed.records.map { it.id }.toSet()
          for (ev in parsed.events) {
            if (validRecordIds.contains(ev.notificationRecordId)) {
              eventDao.insert(ev)
              importedEvents += 1
            }
          }
          for (msg in parsed.messages) {
            if (validRecordIds.contains(msg.notificationRecordId)) {
              messageDao.insertIgnore(msg)
              importedMessages += 1
            }
          }
        } else {
          // Merge mode: never overwrite existing records; preserve/apply app exclusion & preview rules
          for (app in parsed.apps) {
            val existingApp = appDao.getByPackageName(app.packageName)
            if (existingApp == null) {
              appDao.insertIfAbsent(app)
              restoredAppRulesCount += 1
            } else {
              val mergedExcluded = existingApp.isExcluded || app.isExcluded
              val mergedRedact = existingApp.redactPreviews || app.redactPreviews
              val mergedLastAt = maxOf(existingApp.lastNotificationAt, app.lastNotificationAt)
              if (
                mergedExcluded != existingApp.isExcluded ||
                mergedRedact != existingApp.redactPreviews ||
                mergedLastAt != existingApp.lastNotificationAt
              ) {
                appDao.upsert(
                  existingApp.copy(
                    appName = existingApp.appName.ifBlank { app.appName },
                    isExcluded = mergedExcluded,
                    redactPreviews = mergedRedact,
                    lastNotificationAt = mergedLastAt
                  )
                )
              }
              restoredAppRulesCount += 1
            }
          }

          val existingIdentities = recordDao.getAllIdentities()
          val existingIds = HashSet<String>(existingIdentities.size)
          val existingSignatures = HashMap<String, String>(existingIdentities.size)
          for (item in existingIdentities) {
            existingIds.add(item.id)
            existingSignatures[
              recordSignature(item.notificationKey, item.postedAt, item.contentHash)
            ] = item.id
          }

          val remappedRecordIds = HashMap<String, String>(parsed.records.size)
          val newlyInsertedRecordIds = HashSet<String>()

          for (rec in parsed.records) {
            val sig = recordSignature(rec.notificationKey, rec.postedAt, rec.contentHash)
            val matchedId = when {
              existingIds.contains(rec.id) -> rec.id
              existingSignatures.containsKey(sig) -> existingSignatures[sig]
              else -> null
            }
            if (matchedId != null) {
              skippedDuplicateRecords += 1
              remappedRecordIds[rec.id] = matchedId
            } else {
              ensureAppExists(appDao, rec)
              recordDao.insertIgnore(rec)
              existingIds.add(rec.id)
              existingSignatures[sig] = rec.id
              remappedRecordIds[rec.id] = rec.id
              newlyInsertedRecordIds.add(rec.id)
              importedRecords += 1
            }
          }

          val existingEventIdentities = eventDao.getAllIdentities()
          val existingEventIds = HashSet<String>(existingEventIdentities.size)
          val existingEventSignatures = HashSet<String>(existingEventIdentities.size)
          for (ev in existingEventIdentities) {
            existingEventIds.add(ev.id)
            existingEventSignatures.add(
              eventSignature(ev.notificationRecordId, ev.eventType, ev.eventTimestamp)
            )
          }

          for (ev in parsed.events) {
            val targetRecordId = remappedRecordIds[ev.notificationRecordId] ?: continue
            if (!existingIds.contains(targetRecordId)) continue

            val sig = eventSignature(targetRecordId, ev.eventType, ev.eventTimestamp)
            if (existingEventIds.contains(ev.id) || existingEventSignatures.contains(sig)) {
              skippedDuplicateEvents += 1
            } else {
              val eventToInsert = if (targetRecordId == ev.notificationRecordId) {
                ev
              } else {
                ev.copy(
                  id = UUID.randomUUID().toString(),
                  notificationRecordId = targetRecordId
                )
              }
              eventDao.insertIgnore(eventToInsert)
              existingEventIds.add(eventToInsert.id)
              existingEventSignatures.add(sig)
              importedEvents += 1
            }
          }

          for (msg in parsed.messages) {
            val targetRecordId = remappedRecordIds[msg.notificationRecordId] ?: continue
            if (newlyInsertedRecordIds.contains(targetRecordId)) {
              messageDao.insertIgnore(msg)
              importedMessages += 1
            }
          }
        }
      }

      BackupImportResult(
        success = true,
        error = null,
        mode = normalizedMode,
        importedRecords = importedRecords,
        skippedDuplicateRecords = skippedDuplicateRecords,
        importedEvents = importedEvents,
        skippedDuplicateEvents = skippedDuplicateEvents,
        importedMessages = importedMessages,
        restoredAppRulesCount = restoredAppRulesCount,
        skippedInvalidCount = parsed.skippedInvalidCount
      )
    } catch (t: Throwable) {
      Log.w(TAG, "Backup import failed: ${t.javaClass.simpleName}")
      BackupImportResult(
        success = false,
        error = sanitizeBackupError(t),
        mode = normalizedMode,
        importedRecords = 0,
        skippedDuplicateRecords = 0,
        importedEvents = 0,
        skippedDuplicateEvents = 0,
        importedMessages = 0,
        restoredAppRulesCount = 0,
        skippedInvalidCount = 0
      )
    }
  }

  private fun buildSerializedBackup(
    context: Context,
    packageNames: List<String>?,
    fromTimestamp: Long?,
    toTimestamp: Long?,
    password: String?
  ): Pair<ByteArray, ExportSummary> {
    val db = XNotiSaveDatabase.getInstance(context)
    val recordDao = db.notificationRecordDao()
    val eventDao = db.notificationEventDao()
    val messageDao = db.notificationMessageDao()
    val appDao = db.monitoredAppDao()

    val cleanPackages = packageNames?.map { it.trim() }?.filter { it.isNotEmpty() }?.distinct()
    val records = if (!cleanPackages.isNullOrEmpty()) {
      recordDao.getFilteredForExport(cleanPackages, fromTimestamp, toTimestamp)
    } else {
      recordDao.getAllForExport(fromTimestamp, toTimestamp)
    }

    val recordIds = records.map { it.id }
    val events = mutableListOf<NotificationEventEntity>()
    val messages = mutableListOf<NotificationMessageEntity>()
    for (chunk in recordIds.chunked(SQLITE_CHUNK_SIZE)) {
      events.addAll(eventDao.getEventsForRecordIds(chunk))
      messages.addAll(messageDao.getMessagesForRecordIds(chunk))
    }

    val allApps = appDao.getAllRaw()
    val exportedApps = if (!cleanPackages.isNullOrEmpty()) {
      val pkgSet = cleanPackages.toSet()
      allApps.filter { pkgSet.contains(it.packageName) }
    } else {
      allApps
    }

    val exportedAt = System.currentTimeMillis()
    val root = JSONObject()
      .put("app", "X NotiSave")
      .put("packageName", "com.xnotisave.app")
      .put("formatVersion", SUPPORTED_FORMAT_VERSION)
      .put("encrypted", false)
      .put("exportedAt", exportedAt)
      .put(
        "filters",
        JSONObject()
          .put(
            "packageNames",
            if (!cleanPackages.isNullOrEmpty()) JSONArray(cleanPackages) else JSONObject.NULL
          )
          .put("fromTimestamp", fromTimestamp ?: JSONObject.NULL)
          .put("toTimestamp", toTimestamp ?: JSONObject.NULL)
      )
      .put(
        "counts",
        JSONObject()
          .put("apps", exportedApps.size)
          .put("excludedApps", exportedApps.count { it.isExcluded })
          .put("maskedPreviewApps", exportedApps.count { it.redactPreviews })
          .put("records", records.size)
          .put("events", events.size)
          .put("messages", messages.size)
      )

    val appsArray = JSONArray()
    for (app in exportedApps) {
      appsArray.put(
        JSONObject()
          .put("packageName", app.packageName)
          .put("appName", app.appName)
          .put("isExcluded", app.isExcluded)
          .put("redactPreviews", app.redactPreviews)
          .put("firstSeenAt", app.firstSeenAt)
          .put("lastNotificationAt", app.lastNotificationAt)
      )
    }
    root.put("applications", appsArray)

    val recordsArray = JSONArray()
    for (rec in records) {
      recordsArray.put(
        JSONObject()
          .put("id", rec.id)
          .put("notificationKey", rec.notificationKey)
          .put("packageName", rec.packageName)
          .put("appName", rec.appName)
          .put("notificationId", rec.notificationId)
          .put("tag", rec.tag ?: JSONObject.NULL)
          .put("title", rec.title ?: JSONObject.NULL)
          .put("text", rec.text ?: JSONObject.NULL)
          .put("bigText", rec.bigText ?: JSONObject.NULL)
          .put("textLines", rec.textLines ?: JSONObject.NULL)
          .put("subText", rec.subText ?: JSONObject.NULL)
          .put("summaryText", rec.summaryText ?: JSONObject.NULL)
          .put("conversationTitle", rec.conversationTitle ?: JSONObject.NULL)
          .put("sender", rec.sender ?: JSONObject.NULL)
          .put("category", rec.category ?: JSONObject.NULL)
          .put("channelId", rec.channelId ?: JSONObject.NULL)
          .put("groupKey", rec.groupKey ?: JSONObject.NULL)
          .put("flags", rec.flags)
          .put("postedAt", rec.postedAt)
          .put("firstCapturedAt", rec.firstCapturedAt)
          .put("lastUpdatedAt", rec.lastUpdatedAt)
          .put("isOngoing", rec.isOngoing)
          .put("isClearable", rec.isClearable)
          .put("isSilent", rec.isSilent)
          .put("isGroupSummary", rec.isGroupSummary)
          .put("isActive", rec.isActive)
          .put("isPermanentlyRedacted", rec.isPermanentlyRedacted)
          .put("contentHash", rec.contentHash)
      )
    }
    root.put("records", recordsArray)

    val eventsArray = JSONArray()
    for (ev in events) {
      eventsArray.put(
        JSONObject()
          .put("id", ev.id)
          .put("notificationKey", ev.notificationKey)
          .put("notificationRecordId", ev.notificationRecordId)
          .put("eventType", ev.eventType)
          .put("eventTimestamp", ev.eventTimestamp)
          .put("removalReason", ev.removalReason ?: JSONObject.NULL)
          .put("eventPayload", ev.eventPayload ?: JSONObject.NULL)
      )
    }
    root.put("events", eventsArray)

    val messagesArray = JSONArray()
    for (msg in messages) {
      messagesArray.put(
        JSONObject()
          .put("id", msg.id)
          .put("notificationRecordId", msg.notificationRecordId)
          .put("sender", msg.sender ?: JSONObject.NULL)
          .put("messageText", msg.messageText)
          .put("messageTimestamp", msg.messageTimestamp)
      )
    }
    root.put("messages", messagesArray)

    val rawJsonText = root.toString(2)
    val usePassword = !password.isNullOrEmpty()
    val finalBytes = if (usePassword) {
      BackupCrypto.encryptJsonWithPassword(rawJsonText, password!!, exportedAt)
        .toString(2)
        .toByteArray(Charsets.UTF_8)
    } else {
      rawJsonText.toByteArray(Charsets.UTF_8)
    }

    return finalBytes to ExportSummary(
      formatVersion = SUPPORTED_FORMAT_VERSION,
      encrypted = usePassword,
      exportedAt = exportedAt,
      recordCount = records.size,
      eventCount = events.size,
      messageCount = messages.size,
      appCount = exportedApps.size,
      byteSize = finalBytes.size.toLong()
    )
  }

  private fun readJsonObjectFromUri(context: Context, uri: Uri): JSONObject {
    val bytes = context.contentResolver.openInputStream(uri)?.use { input ->
      val out = ByteArrayOutputStream()
      val buffer = ByteArray(16_384)
      var total = 0
      while (true) {
        val read = input.read(buffer)
        if (read == -1) break
        total += read
        if (total > MAX_IMPORT_BYTES) {
          throw IllegalArgumentException("Backup file exceeds the 50 MB import safety limit.")
        }
        out.write(buffer, 0, read)
      }
      out.toByteArray()
    } ?: throw IllegalStateException("Unable to read selected backup file.")

    val text = String(bytes, Charsets.UTF_8).trim()
    if (text.isEmpty()) {
      throw IllegalArgumentException("Selected backup file is empty.")
    }
    return JSONObject(text)
  }

  private data class EnvelopeHeader(
    val formatVersion: Int,
    val encrypted: Boolean,
    val exportedAt: Long
  )

  private fun validateOuterEnvelope(root: JSONObject): EnvelopeHeader {
    val app = root.optString("app")
    if (app != "X NotiSave") {
      throw IllegalArgumentException("File is not a valid X NotiSave backup.")
    }
    if (!root.has("formatVersion")) {
      throw IllegalArgumentException("Missing formatVersion in backup file.")
    }
    val formatVersion = root.optInt("formatVersion", -1)
    if (formatVersion != SUPPORTED_FORMAT_VERSION) {
      throw IllegalArgumentException(
        "Unsupported backup formatVersion ($formatVersion). Supported: $SUPPORTED_FORMAT_VERSION."
      )
    }
    val encrypted = root.optBoolean("encrypted", false)
    val exportedAt = root.optLong("exportedAt", 0L)
    return EnvelopeHeader(formatVersion, encrypted, exportedAt)
  }

  private fun parseBackupContent(
    outerJson: JSONObject,
    password: String?
  ): ParsedBackupData {
    val header = validateOuterEnvelope(outerJson)

    val payloadJson = if (header.encrypted) {
      if (password.isNullOrEmpty()) {
        throw IllegalArgumentException("Password is required to decrypt this backup.")
      }
      val decrypted = try {
        BackupCrypto.decryptEnvelope(outerJson, password)
      } catch (_: Throwable) {
        throw IllegalArgumentException("Incorrect backup password or corrupted encrypted file.")
      }
      val inner = JSONObject(decrypted)
      validateOuterEnvelope(inner)
      inner
    } else {
      outerJson
    }

    val recordsJson = payloadJson.optJSONArray("records")
      ?: throw IllegalArgumentException("Invalid backup schema: missing 'records' array.")
    val eventsJson = payloadJson.optJSONArray("events") ?: JSONArray()
    val messagesJson = payloadJson.optJSONArray("messages") ?: JSONArray()
    val appsJson = payloadJson.optJSONArray("applications") ?: JSONArray()

    var skippedInvalid = 0

    val apps = mutableListOf<MonitoredAppEntity>()
    for (i in 0 until appsJson.length()) {
      val obj = appsJson.optJSONObject(i)
      if (obj == null) {
        skippedInvalid += 1
        continue
      }
      val pkg = obj.optString("packageName").trim()
      if (pkg.isEmpty()) {
        skippedInvalid += 1
        continue
      }
      val appName = obj.optString("appName").trim().ifEmpty { pkg }
      apps.add(
        MonitoredAppEntity(
          packageName = pkg,
          appName = appName,
          isExcluded = obj.optBoolean("isExcluded", false),
          firstSeenAt = obj.optLong("firstSeenAt", System.currentTimeMillis()),
          lastNotificationAt = obj.optLong("lastNotificationAt", 0L),
          redactPreviews = obj.optBoolean("redactPreviews", false)
        )
      )
    }

    val records = mutableListOf<NotificationRecordEntity>()
    for (i in 0 until recordsJson.length()) {
      val obj = recordsJson.optJSONObject(i)
      if (obj == null) {
        skippedInvalid += 1
        continue
      }
      val id = obj.optString("id").trim()
      val key = obj.optString("notificationKey").trim()
      val pkg = obj.optString("packageName").trim()
      if (id.isEmpty() || key.isEmpty() || pkg.isEmpty()) {
        skippedInvalid += 1
        continue
      }
      val appName = obj.optString("appName").trim().ifEmpty { pkg }
      val postedAt = obj.optLong("postedAt", 0L)
      val firstCapturedAt = obj.optLong("firstCapturedAt", postedAt)
      val lastUpdatedAt = obj.optLong("lastUpdatedAt", firstCapturedAt)
      val title = obj.optNullableString("title")
      val text = obj.optNullableString("text")
      val bigText = obj.optNullableString("bigText")
      val contentHash = obj.optNullableString("contentHash")
        ?: fallbackContentHash(pkg, title, text, bigText, postedAt)

      records.add(
        NotificationRecordEntity(
          id = id,
          notificationKey = key,
          packageName = pkg,
          appName = appName,
          notificationId = obj.optInt("notificationId", 0),
          tag = obj.optNullableString("tag"),
          title = title,
          text = text,
          bigText = bigText,
          textLines = obj.optNullableString("textLines"),
          subText = obj.optNullableString("subText"),
          summaryText = obj.optNullableString("summaryText"),
          conversationTitle = obj.optNullableString("conversationTitle"),
          sender = obj.optNullableString("sender"),
          category = obj.optNullableString("category"),
          channelId = obj.optNullableString("channelId"),
          groupKey = obj.optNullableString("groupKey"),
          flags = obj.optInt("flags", 0),
          postedAt = postedAt,
          firstCapturedAt = firstCapturedAt,
          lastUpdatedAt = lastUpdatedAt,
          isOngoing = obj.optBoolean("isOngoing", false),
          isClearable = obj.optBoolean("isClearable", true),
          isSilent = obj.optBoolean("isSilent", false),
          isGroupSummary = obj.optBoolean("isGroupSummary", false),
          isActive = obj.optBoolean("isActive", false),
          contentHash = contentHash,
          isPermanentlyRedacted = obj.optBoolean("isPermanentlyRedacted", false)
        )
      )
    }

    val events = mutableListOf<NotificationEventEntity>()
    for (i in 0 until eventsJson.length()) {
      val obj = eventsJson.optJSONObject(i)
      if (obj == null) {
        skippedInvalid += 1
        continue
      }
      val id = obj.optString("id").trim()
      val key = obj.optString("notificationKey").trim()
      val recordId = obj.optString("notificationRecordId").trim()
      val eventType = obj.optString("eventType").trim().uppercase()
      if (id.isEmpty() || key.isEmpty() || recordId.isEmpty() ||
        (eventType != "POSTED" && eventType != "UPDATED" && eventType != "REMOVED")
      ) {
        skippedInvalid += 1
        continue
      }
      events.add(
        NotificationEventEntity(
          id = id,
          notificationKey = key,
          notificationRecordId = recordId,
          eventType = eventType,
          eventTimestamp = obj.optLong("eventTimestamp", 0L),
          removalReason = obj.optNullableString("removalReason"),
          eventPayload = obj.optNullableString("eventPayload")
        )
      )
    }

    val messages = mutableListOf<NotificationMessageEntity>()
    for (i in 0 until messagesJson.length()) {
      val obj = messagesJson.optJSONObject(i)
      if (obj == null) {
        skippedInvalid += 1
        continue
      }
      val id = obj.optString("id").trim()
      val recordId = obj.optString("notificationRecordId").trim()
      val messageText = obj.optNullableString("messageText")
      if (id.isEmpty() || recordId.isEmpty() || messageText == null) {
        skippedInvalid += 1
        continue
      }
      messages.add(
        NotificationMessageEntity(
          id = id,
          notificationRecordId = recordId,
          sender = obj.optNullableString("sender"),
          messageText = messageText,
          messageTimestamp = obj.optLong("messageTimestamp", 0L)
        )
      )
    }

    return ParsedBackupData(
      formatVersion = header.formatVersion,
      encrypted = header.encrypted,
      exportedAt = header.exportedAt,
      apps = apps,
      records = records,
      events = events,
      messages = messages,
      skippedInvalidCount = skippedInvalid
    )
  }

  private fun ensureAppExists(
    appDao: com.xnotisave.bridge.db.MonitoredAppDao,
    rec: NotificationRecordEntity
  ) {
    appDao.insertIfAbsent(
      MonitoredAppEntity(
        packageName = rec.packageName,
        appName = rec.appName,
        isExcluded = false,
        firstSeenAt = rec.firstCapturedAt,
        lastNotificationAt = rec.lastUpdatedAt,
        redactPreviews = false
      )
    )
  }

  private fun recordSignature(notificationKey: String, postedAt: Long, contentHash: String): String {
    return "$notificationKey|$postedAt|$contentHash"
  }

  private fun eventSignature(recordId: String, eventType: String, eventTimestamp: Long): String {
    return "$recordId|$eventType|$eventTimestamp"
  }

  private fun fallbackContentHash(
    pkg: String,
    title: String?,
    text: String?,
    bigText: String?,
    postedAt: Long
  ): String {
    val digest = MessageDigest.getInstance("SHA-256")
    val bytes = digest.digest(
      "$pkg|${title.orEmpty()}|${text.orEmpty()}|${bigText.orEmpty()}|$postedAt"
        .toByteArray(Charsets.UTF_8)
    )
    return bytes.joinToString("") { "%02x".format(it) }
  }

  private fun JSONObject.optNullableString(key: String): String? {
    if (!has(key) || isNull(key)) return null
    val v = optString(key, "")
    return v.ifEmpty { null }
  }

  private fun writeBytes(stream: OutputStream, bytes: ByteArray) {
    stream.write(bytes)
    stream.flush()
  }

  private fun sanitizeBackupError(t: Throwable): String {
    val msg = t.message?.trim()
    return if (!msg.isNullOrEmpty()) msg else "Invalid or corrupted backup file."
  }
}


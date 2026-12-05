package com.xnotisave.bridge

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.StatFs
import android.provider.OpenableColumns
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.os.bundleOf
import com.xnotisave.bridge.analytics.AnalyticsAggregator
import com.xnotisave.bridge.backup.BackupManager
import com.xnotisave.bridge.db.MonitoredAppEntity
import com.xnotisave.bridge.db.NotificationEventEntity
import com.xnotisave.bridge.db.NotificationRecordDao
import com.xnotisave.bridge.db.NotificationRecordWithLatestEvent
import com.xnotisave.bridge.db.XNotiSaveDatabase
import com.xnotisave.bridge.privacy.PrivacyPreferences
import com.xnotisave.bridge.retention.RetentionManager
import com.xnotisave.bridge.security.BiometricAuthHelper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.Calendar
import java.util.concurrent.Executors

class NotificationBridgeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var observer: BridgeEventObserver? = null
  private val backupExecutor = Executors.newSingleThreadExecutor()

  private data class PendingExportRequest(
    val packageNames: List<String>?,
    val fromTimestamp: Long?,
    val toTimestamp: Long?,
    val password: String?,
    val promise: Promise
  )

  @Volatile
  private var pendingExport: PendingExportRequest? = null

  @Volatile
  private var pendingImportPickPromise: Promise? = null

  companion object {
    private const val REQUEST_CODE_EXPORT_SAVE = 41001
    private const val REQUEST_CODE_IMPORT_PICK = 41002
  }

  override fun definition() = ModuleDefinition {
    Name("NotificationBridge")

    Events("onNotificationCaptured", "onListenerStatusChanged")

    OnCreate {
      try {
        RetentionManager.scheduleOrCancel(context)
      } catch (_: Throwable) {
      }
    }

    OnStartObserving {
      val newObserver = object : BridgeEventObserver {
        override fun onDatabaseUpdated(recordId: String, packageName: String, eventType: String) {
          try {
            sendEvent(
              "onNotificationCaptured",
              bundleOf(
                "recordId" to recordId,
                "packageName" to packageName,
                "eventType" to eventType
              )
            )
          } catch (_: Throwable) {
          }
        }

        override fun onListenerConnectionChanged(isConnected: Boolean) {
          try {
            sendEvent(
              "onListenerStatusChanged",
              bundleOf(
                "isConnected" to isConnected,
                "hasNotificationAccess" to ListenerStateManager.isNotificationAccessGranted(context)
              )
            )
          } catch (_: Throwable) {
          }
        }
      }
      observer = newObserver
      ListenerStateManager.addObserver(newObserver)
    }

    OnStopObserving {
      observer?.let { ListenerStateManager.removeObserver(it) }
      observer = null
    }

    OnDestroy {
      observer?.let { ListenerStateManager.removeObserver(it) }
      observer = null
      pendingExport?.promise?.resolve(mapOf("cancelled" to true))
      pendingExport = null
      pendingImportPickPromise?.resolve(mapOf("cancelled" to true))
      pendingImportPickPromise = null
    }

    OnActivityResult { _, (requestCode, resultCode, data) ->
      if (requestCode == REQUEST_CODE_EXPORT_SAVE) {
        val req = pendingExport
        pendingExport = null
        if (req == null) return@OnActivityResult

        val uri = data?.data
        if (resultCode != Activity.RESULT_OK || uri == null) {
          req.promise.resolve(mapOf("cancelled" to true, "saved" to false))
          return@OnActivityResult
        }

        backupExecutor.execute {
          try {
            val summary = BackupManager.exportToUri(
              context = context,
              uri = uri,
              packageNames = req.packageNames,
              fromTimestamp = req.fromTimestamp,
              toTimestamp = req.toTimestamp,
              password = req.password
            )
            req.promise.resolve(
              mapOf(
                "cancelled" to false,
                "saved" to true,
                "fileName" to queryDisplayName(uri),
                "formatVersion" to summary.formatVersion,
                "encrypted" to summary.encrypted,
                "exportedAt" to summary.exportedAt.toDouble(),
                "recordCount" to summary.recordCount,
                "eventCount" to summary.eventCount,
                "messageCount" to summary.messageCount,
                "appCount" to summary.appCount,
                "byteSize" to summary.byteSize.toDouble()
              )
            )
          } catch (t: Throwable) {
            req.promise.resolve(
              mapOf(
                "cancelled" to false,
                "saved" to false,
                "error" to (t.message ?: "Failed to write backup file.")
              )
            )
          }
        }
      } else if (requestCode == REQUEST_CODE_IMPORT_PICK) {
        val promise = pendingImportPickPromise
        pendingImportPickPromise = null
        if (promise == null) return@OnActivityResult

        val uri = data?.data
        if (resultCode != Activity.RESULT_OK || uri == null) {
          promise.resolve(mapOf("cancelled" to true))
          return@OnActivityResult
        }

        try {
          context.contentResolver.takePersistableUriPermission(
            uri,
            Intent.FLAG_GRANT_READ_URI_PERMISSION
          )
        } catch (_: Throwable) {
        }

        promise.resolve(
          mapOf(
            "cancelled" to false,
            "uri" to uri.toString(),
            "fileName" to (queryDisplayName(uri) ?: "backup.json")
          )
        )
      }
    }

    AsyncFunction("getPermissionStatus") {
      val granted = ListenerStateManager.isNotificationAccessGranted(context)
      val connected = ListenerStateManager.isListenerConnected()
      val componentName = ComponentName(context, XNotiSaveListenerService::class.java).flattenToString()
      mapOf(
        "isNativeModuleLinked" to true,
        "hasNotificationAccess" to granted,
        "isServiceRunning" to connected,
        "isListenerConnected" to connected,
        "componentName" to componentName
      )
    }

    AsyncFunction("getListenerStatus") {
      val granted = ListenerStateManager.isNotificationAccessGranted(context)
      val connected = ListenerStateManager.isListenerConnected()
      mapOf(
        "isNativeModuleLinked" to true,
        "hasNotificationAccess" to granted,
        "isServiceRunning" to connected,
        "isListenerConnected" to connected,
        "reason" to when {
          !granted -> "Notification Access is disabled in Android Settings."
          !connected -> "Permission granted; awaiting Android listener service bind."
          else -> "NotificationListenerService connected and archiving locally."
        }
      )
    }

    AsyncFunction("openNotificationSettings") {
      try {
        val listenerIntent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (listenerIntent.resolveActivity(context.packageManager) != null) {
          context.startActivity(listenerIntent)
          mapOf("opened" to true)
        } else {
          val appDetailsIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(appDetailsIntent)
          mapOf("opened" to true)
        }
      } catch (_: Throwable) {
        mapOf("opened" to false, "reason" to "intent_failed")
      }
    }

    AsyncFunction("getDatabaseSecurityStatus") {
      val status = XNotiSaveDatabase.getSecurityStatus(context)
      mapOf(
        "isEncrypted" to status.isEncrypted,
        "keyAlias" to status.keyAlias,
        "hasKeyMaterial" to status.hasKeyMaterial,
        "isReady" to status.isReady,
        "errorCode" to status.errorCode,
        "errorMessage" to status.errorMessage
      )
    }

    AsyncFunction("getNotifications") {
        limit: Int,
        offset: Int,
        searchQuery: String?,
        packageName: String?,
        fromTimestamp: Double?,
        toTimestamp: Double?,
        eventType: String?,
        sortOrder: String? ->
      val db = XNotiSaveDatabase.getInstance(context)
      executeNotificationsQuery(
        dao = db.notificationRecordDao(),
        limit = limit,
        offset = offset,
        searchQuery = searchQuery,
        packageName = packageName,
        packageNames = null,
        fromTimestamp = fromTimestamp,
        toTimestamp = toTimestamp,
        eventType = eventType,
        sortOrder = sortOrder,
        weekdayIndex = null,
        hourOfDay = null
      )
    }

    AsyncFunction("getNotificationsWithOptions") { options: Map<String, Any?> ->
      val db = XNotiSaveDatabase.getInstance(context)
      val pkgList = (options["packageNames"] as? List<*>)?.mapNotNull { it as? String }
      executeNotificationsQuery(
        dao = db.notificationRecordDao(),
        limit = (options["limit"] as? Number)?.toInt() ?: 30,
        offset = (options["offset"] as? Number)?.toInt() ?: 0,
        searchQuery = options["searchQuery"] as? String,
        packageName = options["packageName"] as? String,
        packageNames = pkgList,
        fromTimestamp = (options["fromTimestamp"] as? Number)?.toDouble(),
        toTimestamp = (options["toTimestamp"] as? Number)?.toDouble(),
        eventType = options["eventType"] as? String,
        sortOrder = options["sortOrder"] as? String,
        weekdayIndex = (options["weekdayIndex"] as? Number)?.toInt(),
        hourOfDay = (options["hourOfDay"] as? Number)?.toInt()
      )
    }

    AsyncFunction("getAnalyticsDashboard") {
        fromTimestamp: Double?,
        toTimestamp: Double?,
        packageNames: List<String>? ->
      val db = XNotiSaveDatabase.getInstance(context)
      val recordDao = db.notificationRecordDao()
      val eventDao = db.notificationEventDao()
      val cleanPackages = packageNames
        .orEmpty()
        .map { it.trim() }
        .filter { it.isNotEmpty() && it != "all" }
        .distinct()

      var resultMap: Map<String, Any?> = emptyMap()
      db.runInTransaction {
        val oldestEffectiveTs = recordDao.getEarliestEffectiveTimestamp()
        val nowMs = System.currentTimeMillis()
        val resolvedFromMs = fromTimestamp?.toLong() ?: oldestEffectiveTs ?: startOfTodayMs()
        val resolvedToMs = maxOf(resolvedFromMs, toTimestamp?.toLong() ?: nowMs)
        val (prevFromMs, prevToMs) = AnalyticsAggregator.computePreviousPeriodBounds(
          resolvedFromMs,
          resolvedToMs
        )

        val currentRows = if (cleanPackages.isEmpty()) {
          recordDao.getAllAnalyticsRowsInRange(resolvedFromMs, resolvedToMs)
        } else {
          recordDao.getFilteredAnalyticsRowsInRange(cleanPackages, resolvedFromMs, resolvedToMs)
        }

        val previousTotal = if (cleanPackages.isEmpty()) {
          recordDao.getCountInRange(prevFromMs, prevToMs)
        } else {
          recordDao.getFilteredCountInRange(cleanPackages, prevFromMs, prevToMs)
        }

        val lifecycleEventCount = if (cleanPackages.isEmpty()) {
          eventDao.getAllEventCountForRecordsInRange(resolvedFromMs, resolvedToMs)
        } else {
          eventDao.getFilteredEventCountForRecordsInRange(cleanPackages, resolvedFromMs, resolvedToMs)
        }

        val installedCache = HashMap<String, Boolean>()
        val isInstalledCached: (String) -> Boolean = { pkg ->
          installedCache.getOrPut(pkg) { isPackageInstalled(pkg) }
        }

        resultMap = AnalyticsAggregator.compute(
          rows = currentRows,
          fromMs = resolvedFromMs,
          toMs = resolvedToMs,
          previousTotal = previousTotal,
          previousFromMs = prevFromMs,
          previousToMs = prevToMs,
          oldestRecordTimestamp = oldestEffectiveTs,
          lifecycleEventCount = lifecycleEventCount,
          installedLookup = isInstalledCached
        )
      }
      resultMap
    }

    AsyncFunction("getNotificationById") { id: String ->
      val db = XNotiSaveDatabase.getInstance(context)
      db.notificationRecordDao().getByIdWithLatestEvent(id)?.let { mapRecordWithEvent(it) }
    }

    AsyncFunction("getNotificationEvents") { notificationKey: String ->
      val db = XNotiSaveDatabase.getInstance(context)
      db.notificationEventDao().getEventsByNotificationKey(notificationKey).map(::mapNotificationEvent)
    }

    AsyncFunction("getNotificationEventsByRecordId") { notificationRecordId: String ->
      val db = XNotiSaveDatabase.getInstance(context)
      db.notificationEventDao().getEventsByRecordId(notificationRecordId).map(::mapNotificationEvent)
    }

    AsyncFunction("getNotificationMessages") { notificationRecordId: String ->
      val db = XNotiSaveDatabase.getInstance(context)
      db.notificationMessageDao().getMessagesByRecordId(notificationRecordId).map { message ->
        mapOf(
          "id" to message.id,
          "notificationRecordId" to message.notificationRecordId,
          "sender" to message.sender,
          "messageText" to message.messageText,
          "messageTimestamp" to message.messageTimestamp.toDouble()
        )
      }
    }

    AsyncFunction("getApplicationList") {
      val db = XNotiSaveDatabase.getInstance(context)
      db.monitoredAppDao().getAllAppsWithStats().map { app ->
        mapOf(
          "packageName" to app.packageName,
          "appName" to app.appName,
          "isExcluded" to app.isExcluded,
          "redactPreviews" to app.redactPreviews,
          "firstSeenAt" to app.firstSeenAt.toDouble(),
          "lastNotificationAt" to app.lastNotificationAt.toDouble(),
          "notificationCount" to app.notificationCount
        )
      }
    }

    AsyncFunction("getInstalledAndMonitoredApps") {
      val db = XNotiSaveDatabase.getInstance(context)
      val trackedMap = db.monitoredAppDao().getAllAppsWithStats().associateBy { it.packageName }
      val merged = linkedMapOf<String, Map<String, Any?>>()

      for (tracked in trackedMap.values) {
        merged[tracked.packageName] = mapOf(
          "packageName" to tracked.packageName,
          "appName" to tracked.appName,
          "isExcluded" to tracked.isExcluded,
          "redactPreviews" to tracked.redactPreviews,
          "firstSeenAt" to tracked.firstSeenAt.toDouble(),
          "lastNotificationAt" to tracked.lastNotificationAt.toDouble(),
          "notificationCount" to tracked.notificationCount,
          "isInstalled" to isPackageInstalled(tracked.packageName)
        )
      }

      val pm = context.packageManager
      val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val resolveInfos = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.queryIntentActivities(launcherIntent, PackageManager.ResolveInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.queryIntentActivities(launcherIntent, 0)
      }

      for (info in resolveInfos) {
        val pkg = info.activityInfo?.packageName ?: continue
        if (pkg == context.packageName || merged.containsKey(pkg)) {
          continue
        }
        val label = try {
          info.loadLabel(pm).toString().takeIf { it.isNotBlank() } ?: pkg
        } catch (_: Throwable) {
          pkg
        }
        merged[pkg] = mapOf(
          "packageName" to pkg,
          "appName" to label,
          "isExcluded" to false,
          "redactPreviews" to false,
          "firstSeenAt" to 0.0,
          "lastNotificationAt" to 0.0,
          "notificationCount" to 0,
          "isInstalled" to true
        )
      }

      merged.values.sortedWith(
        compareByDescending<Map<String, Any?>> { (it["notificationCount"] as? Int) ?: 0 }
          .thenBy { ((it["appName"] as? String) ?: "").lowercase() }
      )
    }

    AsyncFunction("setApplicationExcluded") { packageName: String, isExcluded: Boolean ->
      val db = XNotiSaveDatabase.getInstance(context)
      val appDao = db.monitoredAppDao()
      ensureMonitoredAppExists(packageName)
      appDao.setExcluded(packageName, isExcluded) > 0
    }

    AsyncFunction("setApplicationRedactPreviews") { packageName: String, redactPreviews: Boolean ->
      val db = XNotiSaveDatabase.getInstance(context)
      val appDao = db.monitoredAppDao()
      ensureMonitoredAppExists(packageName)
      appDao.setRedactPreviews(packageName, redactPreviews) > 0
    }

    AsyncFunction("getAppIcon") { packageName: String ->
      AppIconCache.getIconDataUri(context, packageName)
    }

    AsyncFunction("getNotificationCount") {
      val db = XNotiSaveDatabase.getInstance(context)
      db.notificationRecordDao().getTotalCount()
    }

    AsyncFunction("getTodayNotificationCount") {
      val db = XNotiSaveDatabase.getInstance(context)
      db.notificationRecordDao().getCountSince(startOfTodayMs())
    }

    AsyncFunction("deleteNotification") { id: String ->
      val db = XNotiSaveDatabase.getInstance(context)
      db.notificationRecordDao().deleteById(id) > 0
    }

    AsyncFunction("permanentlyRedactNotification") { id: String ->
      val db = XNotiSaveDatabase.getInstance(context)
      var updated = false
      db.runInTransaction {
        val count = db.notificationRecordDao().permanentlyRedactById(id)
        db.notificationMessageDao().permanentlyRedactByRecordId(id)
        db.notificationEventDao().clearPayloadsByRecordId(id)
        updated = count > 0
      }
      updated
    }

    AsyncFunction("deleteNotificationsByPackage") { packageName: String ->
      val db = XNotiSaveDatabase.getInstance(context)
      db.notificationRecordDao().deleteByPackageName(packageName)
    }

    AsyncFunction("deleteNotificationsOlderThan") { cutoffTimestampMs: Double ->
      RetentionManager.deleteOlderThan(
        context = context,
        cutoffTimestampMs = cutoffTimestampMs.toLong(),
        preserveActiveAndOngoing = false
      )
    }

    AsyncFunction("clearAllNotifications") {
      val db = XNotiSaveDatabase.getInstance(context)
      var deleted = 0
      db.runInTransaction {
        db.notificationMessageDao().clearAll()
        db.notificationEventDao().clearAll()
        deleted = db.notificationRecordDao().clearAll()
      }
      deleted
    }

    AsyncFunction("getStorageStats") {
      val db = XNotiSaveDatabase.getInstance(context)
      val dbFile: File = context.getDatabasePath(XNotiSaveDatabase.DATABASE_NAME)
      val walFile = File("${dbFile.path}-wal")
      val shmFile = File("${dbFile.path}-shm")
      val totalBytes =
        (if (dbFile.exists()) dbFile.length() else 0L) +
          (if (walFile.exists()) walFile.length() else 0L) +
          (if (shmFile.exists()) shmFile.length() else 0L)

      val statFs = StatFs(context.filesDir.absolutePath)
      val availableDeviceBytes = statFs.availableBytes
      val totalDeviceBytes = statFs.totalBytes

      mapOf(
        "databaseSizeBytes" to totalBytes.toDouble(),
        "recordCount" to db.notificationRecordDao().getTotalCount(),
        "eventCount" to db.notificationEventDao().getTotalEventCount(),
        "messageCount" to db.notificationMessageDao().getTotalMessageCount(),
        "appCount" to db.monitoredAppDao().getTotalAppCount(),
        "includedAppCount" to db.monitoredAppDao().getIncludedAppCount(),
        "representedAppCount" to db.notificationRecordDao().getUniqueAppCount(),
        "oldestRecordTimestamp" to db.notificationRecordDao().getOldestTimestamp()?.toDouble(),
        "availableDeviceBytes" to availableDeviceBytes.toDouble(),
        "totalDeviceBytes" to totalDeviceBytes.toDouble()
      )
    }

    Function("getOnboardingCompleted") {
      PrivacyPreferences.isOnboardingCompleted(context)
    }

    Function("setOnboardingCompleted") { completed: Boolean ->
      PrivacyPreferences.setOnboardingCompleted(context, completed)
    }

    AsyncFunction("getPrivacySettings") {
      mapOf(
        "retentionDays" to PrivacyPreferences.getRetentionDays(context),
        "redactOtpInUi" to PrivacyPreferences.isRedactOtpInUi(context),
        "hideSensitivePreviews" to PrivacyPreferences.isHideSensitivePreviews(context),
        "biometricLockEnabled" to PrivacyPreferences.isBiometricLockEnabled(context),
        "lastRetentionCleanupAt" to PrivacyPreferences.getLastRetentionCleanupAt(context).toDouble()
      )
    }

    AsyncFunction("setPrivacySettings") {
        retentionDays: Int?,
        redactOtpInUi: Boolean?,
        hideSensitivePreviews: Boolean?,
        biometricLockEnabled: Boolean? ->
      if (retentionDays != null) {
        PrivacyPreferences.setRetentionDays(context, retentionDays)
        RetentionManager.scheduleOrCancel(context)
      }
      if (redactOtpInUi != null) {
        PrivacyPreferences.setRedactOtpInUi(context, redactOtpInUi)
      }
      if (hideSensitivePreviews != null) {
        PrivacyPreferences.setHideSensitivePreviews(context, hideSensitivePreviews)
      }
      if (biometricLockEnabled != null) {
        PrivacyPreferences.setBiometricLockEnabled(context, biometricLockEnabled)
      }
      mapOf(
        "retentionDays" to PrivacyPreferences.getRetentionDays(context),
        "redactOtpInUi" to PrivacyPreferences.isRedactOtpInUi(context),
        "hideSensitivePreviews" to PrivacyPreferences.isHideSensitivePreviews(context),
        "biometricLockEnabled" to PrivacyPreferences.isBiometricLockEnabled(context),
        "lastRetentionCleanupAt" to PrivacyPreferences.getLastRetentionCleanupAt(context).toDouble()
      )
    }

    AsyncFunction("runRetentionCleanupNow") {
      RetentionManager.runCleanupNow(context)
    }

    AsyncFunction("checkBiometricAvailability") {
      val info = BiometricAuthHelper.checkAvailability(context)
      mapOf(
        "available" to info.available,
        "statusCode" to info.statusCode,
        "reason" to info.reason
      )
    }

    AsyncFunction("authenticateBiometric") { title: String, subtitle: String, promise: Promise ->
      BiometricAuthHelper.authenticate(
        activity = appContext.currentActivity,
        title = title,
        subtitle = subtitle
      ) { authenticated, errorMessage ->
        promise.resolve(
          mapOf(
            "authenticated" to authenticated,
            "errorMessage" to errorMessage
          )
        )
      }
    }

    AsyncFunction("exportBackupToDevice") {
        fileName: String,
        packageNames: List<String>?,
        fromTimestamp: Double?,
        toTimestamp: Double?,
        password: String?,
        promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(
          mapOf(
            "cancelled" to false,
            "saved" to false,
            "error" to "File picker requires an active foreground activity."
          )
        )
        return@AsyncFunction
      }
      if (pendingExport != null) {
        promise.resolve(
          mapOf(
            "cancelled" to false,
            "saved" to false,
            "error" to "An export operation is already in progress."
          )
        )
        return@AsyncFunction
      }

      pendingExport = PendingExportRequest(
        packageNames = packageNames,
        fromTimestamp = fromTimestamp?.toLong(),
        toTimestamp = toTimestamp?.toLong(),
        password = password,
        promise = promise
      )

      activity.runOnUiThread {
        try {
          val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/json"
            putExtra(Intent.EXTRA_TITLE, fileName)
          }
          activity.startActivityForResult(intent, REQUEST_CODE_EXPORT_SAVE)
        } catch (t: Throwable) {
          pendingExport = null
          promise.resolve(
            mapOf(
              "cancelled" to false,
              "saved" to false,
              "error" to (t.message ?: "Unable to open Android file saver.")
            )
          )
        }
      }
    }

    AsyncFunction("shareBackupExport") {
        fileName: String,
        packageNames: List<String>?,
        fromTimestamp: Double?,
        toTimestamp: Double?,
        password: String? ->
      val activity = appContext.currentActivity
        ?: return@AsyncFunction mapOf(
          "shared" to false,
          "error" to "Share sheet requires an active foreground activity."
        )

      try {
        val (outFile, summary) = BackupManager.exportToShareCacheFile(
          context = context,
          fileName = fileName,
          packageNames = packageNames,
          fromTimestamp = fromTimestamp?.toLong(),
          toTimestamp = toTimestamp?.toLong(),
          password = password
        )
        val authority = "${context.packageName}.backupprovider"
        val contentUri = FileProvider.getUriForFile(context, authority, outFile)

        val sendIntent = Intent(Intent.ACTION_SEND).apply {
          type = "application/json"
          putExtra(Intent.EXTRA_STREAM, contentUri)
          putExtra(Intent.EXTRA_SUBJECT, fileName)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(sendIntent, "Export X NotiSave Backup").apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        activity.startActivity(chooser)

        mapOf(
          "shared" to true,
          "fileName" to outFile.name,
          "formatVersion" to summary.formatVersion,
          "encrypted" to summary.encrypted,
          "exportedAt" to summary.exportedAt.toDouble(),
          "recordCount" to summary.recordCount,
          "eventCount" to summary.eventCount,
          "messageCount" to summary.messageCount,
          "appCount" to summary.appCount,
          "byteSize" to summary.byteSize.toDouble()
        )
      } catch (t: Throwable) {
        mapOf(
          "shared" to false,
          "error" to (t.message ?: "Unable to launch Android share sheet.")
        )
      }
    }

    AsyncFunction("pickBackupFile") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(mapOf("cancelled" to true, "error" to "No active foreground activity."))
        return@AsyncFunction
      }
      if (pendingImportPickPromise != null) {
        promise.resolve(mapOf("cancelled" to true, "error" to "File picker already open."))
        return@AsyncFunction
      }
      pendingImportPickPromise = promise

      activity.runOnUiThread {
        try {
          val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            putExtra(
              Intent.EXTRA_MIME_TYPES,
              arrayOf("application/json", "text/plain", "application/octet-stream")
            )
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
          activity.startActivityForResult(intent, REQUEST_CODE_IMPORT_PICK)
        } catch (t: Throwable) {
          pendingImportPickPromise = null
          promise.resolve(
            mapOf(
              "cancelled" to true,
              "error" to (t.message ?: "Unable to open Android file picker.")
            )
          )
        }
      }
    }

    AsyncFunction("previewBackupFile") { uriString: String, password: String? ->
      val uri = Uri.parse(uriString)
      val preview = BackupManager.previewBackupFromUri(context, uri, password)
      mapOf(
        "valid" to preview.valid,
        "requiresPassphrase" to preview.requiresPassphrase,
        "error" to preview.error,
        "formatVersion" to preview.formatVersion,
        "encrypted" to preview.encrypted,
        "exportedAt" to preview.exportedAt.toDouble(),
        "totalRecordsInFile" to preview.totalRecordsInFile,
        "newRecordsCount" to preview.newRecordsCount,
        "duplicateRecordsCount" to preview.duplicateRecordsCount,
        "totalEventsInFile" to preview.totalEventsInFile,
        "newEventsCount" to preview.newEventsCount,
        "duplicateEventsCount" to preview.duplicateEventsCount,
        "totalMessagesInFile" to preview.totalMessagesInFile,
        "appsCount" to preview.appsCount,
        "excludedAppsCount" to preview.excludedAppsCount,
        "maskedAppsCount" to preview.maskedAppsCount,
        "skippedInvalidCount" to preview.skippedInvalidCount
      )
    }

    AsyncFunction("importBackupFile") { uriString: String, mode: String, password: String? ->
      val uri = Uri.parse(uriString)
      val res = BackupManager.importBackupFromUri(context, uri, mode, password)
      mapOf(
        "success" to res.success,
        "error" to res.error,
        "mode" to res.mode,
        "importedRecords" to res.importedRecords,
        "skippedDuplicateRecords" to res.skippedDuplicateRecords,
        "importedEvents" to res.importedEvents,
        "skippedDuplicateEvents" to res.skippedDuplicateEvents,
        "importedMessages" to res.importedMessages,
        "restoredAppRulesCount" to res.restoredAppRulesCount,
        "skippedInvalidCount" to res.skippedInvalidCount
      )
    }
  }

  private fun queryDisplayName(uri: Uri): String? {
    return try {
      context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
        ?.use { cursor ->
          if (cursor.moveToFirst()) {
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0) cursor.getString(idx) else null
          } else {
            null
          }
        }
    } catch (_: Throwable) {
      null
    }
  }

  private fun ensureMonitoredAppExists(packageName: String) {
    val db = XNotiSaveDatabase.getInstance(context)
    val appDao = db.monitoredAppDao()
    if (appDao.getByPackageName(packageName) != null) {
      return
    }
    val label = resolveAppLabel(packageName)
    appDao.insertIfAbsent(
      MonitoredAppEntity(
        packageName = packageName,
        appName = label,
        isExcluded = false,
        firstSeenAt = System.currentTimeMillis(),
        lastNotificationAt = 0L,
        redactPreviews = false
      )
    )
  }

  private fun resolveAppLabel(packageName: String): String {
    return try {
      val pm = context.packageManager
      val appInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.getApplicationInfo(packageName, PackageManager.ApplicationInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.getApplicationInfo(packageName, 0)
      }
      pm.getApplicationLabel(appInfo).toString().takeIf { it.isNotBlank() } ?: packageName
    } catch (_: Throwable) {
      packageName
    }
  }

  private fun isPackageInstalled(packageName: String): Boolean {
    return try {
      val pm = context.packageManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.getPackageInfo(packageName, 0)
      }
      true
    } catch (_: Throwable) {
      false
    }
  }

  private fun startOfTodayMs(): Long {
    return Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis
  }

  private fun executeNotificationsQuery(
    dao: NotificationRecordDao,
    limit: Int,
    offset: Int,
    searchQuery: String?,
    packageName: String?,
    packageNames: List<String>?,
    fromTimestamp: Double?,
    toTimestamp: Double?,
    eventType: String?,
    sortOrder: String?,
    weekdayIndex: Int?,
    hourOfDay: Int?
  ): List<Map<String, Any?>> {
    val cleanQuery = searchQuery?.trim()?.takeIf { it.isNotEmpty() }
    val cleanPackages = (packageNames.orEmpty() + listOfNotNull(packageName))
      .map { it.trim() }
      .filter { it.isNotEmpty() && it != "all" }
      .distinct()
    val cleanEventType = eventType?.trim()?.uppercase()?.takeIf {
      it == "POSTED" || it == "UPDATED" || it == "REMOVED"
    }
    val safeLimit = limit.coerceIn(1, 200)
    val safeOffset = offset.coerceAtLeast(0)
    val fromMs = fromTimestamp?.toLong()
    val toMs = toTimestamp?.toLong()

    val rows = if (weekdayIndex == null && hourOfDay == null) {
      queryNotificationPage(
        dao = dao,
        limit = safeLimit,
        offset = safeOffset,
        searchQuery = cleanQuery,
        packageNames = cleanPackages,
        fromMs = fromMs,
        toMs = toMs,
        eventType = cleanEventType,
        ascending = sortOrder == "oldest"
      )
    } else {
      queryNotificationsByLocalTimeSlot(
        dao = dao,
        limit = safeLimit,
        offset = safeOffset,
        searchQuery = cleanQuery,
        packageNames = cleanPackages,
        fromMs = fromMs,
        toMs = toMs,
        eventType = cleanEventType,
        ascending = sortOrder == "oldest",
        weekdayIndex = weekdayIndex,
        hourOfDay = hourOfDay
      )
    }
    return rows.map { item -> mapRecordWithEvent(item) }
  }

  private fun queryNotificationPage(
    dao: NotificationRecordDao,
    limit: Int,
    offset: Int,
    searchQuery: String?,
    packageNames: List<String>,
    fromMs: Long?,
    toMs: Long?,
    eventType: String?,
    ascending: Boolean
  ): List<NotificationRecordWithLatestEvent> {
    return when {
      packageNames.size > 1 -> if (ascending) {
        dao.queryNotificationsByPackagesAsc(limit, offset, searchQuery, packageNames, fromMs, toMs, eventType)
      } else {
        dao.queryNotificationsByPackagesDesc(limit, offset, searchQuery, packageNames, fromMs, toMs, eventType)
      }
      else -> {
        val singlePkg = packageNames.firstOrNull()
        if (ascending) {
          dao.queryNotificationsAsc(limit, offset, searchQuery, singlePkg, fromMs, toMs, eventType)
        } else {
          dao.queryNotificationsDesc(limit, offset, searchQuery, singlePkg, fromMs, toMs, eventType)
        }
      }
    }
  }

  private fun queryNotificationsByLocalTimeSlot(
    dao: NotificationRecordDao,
    limit: Int,
    offset: Int,
    searchQuery: String?,
    packageNames: List<String>,
    fromMs: Long?,
    toMs: Long?,
    eventType: String?,
    ascending: Boolean,
    weekdayIndex: Int?,
    hourOfDay: Int?
  ): List<NotificationRecordWithLatestEvent> {
    val matches = mutableListOf<NotificationRecordWithLatestEvent>()
    val cal = Calendar.getInstance()
    val batchSize = 250
    var sqlOffset = 0
    var matchedSkipped = 0

    while (matches.size < limit) {
      val batch = queryNotificationPage(
        dao = dao,
        limit = batchSize,
        offset = sqlOffset,
        searchQuery = searchQuery,
        packageNames = packageNames,
        fromMs = fromMs,
        toMs = toMs,
        eventType = eventType,
        ascending = ascending
      )
      if (batch.isEmpty()) break

      for (item in batch) {
        val ts = if (item.record.postedAt > 0L) item.record.postedAt else item.record.firstCapturedAt
        if (ts <= 0L) continue
        cal.timeInMillis = ts
        if (weekdayIndex != null && AnalyticsAggregator.toMonFirstWeekdayIndex(cal.get(Calendar.DAY_OF_WEEK)) != weekdayIndex) {
          continue
        }
        if (hourOfDay != null && cal.get(Calendar.HOUR_OF_DAY) != hourOfDay) {
          continue
        }
        if (matchedSkipped < offset) {
          matchedSkipped += 1
          continue
        }
        matches.add(item)
        if (matches.size >= limit) break
      }

      if (batch.size < batchSize) break
      sqlOffset += batchSize
    }
    return matches
  }

  private fun mapNotificationEvent(event: NotificationEventEntity): Map<String, Any?> {
    return mapOf(
      "id" to event.id,
      "notificationKey" to event.notificationKey,
      "notificationRecordId" to event.notificationRecordId,
      "eventType" to event.eventType,
      "eventTimestamp" to event.eventTimestamp.toDouble(),
      "removalReason" to event.removalReason,
      "eventPayload" to event.eventPayload
    )
  }

  private fun mapRecordWithEvent(item: NotificationRecordWithLatestEvent): Map<String, Any?> {
    val r = item.record
    return mapOf(
      "id" to r.id,
      "notificationKey" to r.notificationKey,
      "packageName" to r.packageName,
      "appName" to r.appName,
      "notificationId" to r.notificationId,
      "tag" to r.tag,
      "title" to r.title,
      "text" to r.text,
      "bigText" to r.bigText,
      "textLines" to r.textLines,
      "subText" to r.subText,
      "summaryText" to r.summaryText,
      "conversationTitle" to r.conversationTitle,
      "sender" to r.sender,
      "category" to r.category,
      "channelId" to r.channelId,
      "groupKey" to r.groupKey,
      "flags" to r.flags,
      "postedAt" to r.postedAt.toDouble(),
      "firstCapturedAt" to r.firstCapturedAt.toDouble(),
      "lastUpdatedAt" to r.lastUpdatedAt.toDouble(),
      "isOngoing" to r.isOngoing,
      "isClearable" to r.isClearable,
      "isSilent" to r.isSilent,
      "isGroupSummary" to r.isGroupSummary,
      "isActive" to r.isActive,
      "isPermanentlyRedacted" to r.isPermanentlyRedacted,
      "latestEventType" to item.latestEventType,
      "latestEventTimestamp" to item.latestEventTimestamp?.toDouble(),
      "latestRemovalReason" to item.latestRemovalReason
    )
  }
}

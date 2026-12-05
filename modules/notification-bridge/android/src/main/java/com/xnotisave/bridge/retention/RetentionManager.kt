package com.xnotisave.bridge.retention

import android.content.Context
import android.util.Log
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.xnotisave.bridge.db.XNotiSaveDatabase
import com.xnotisave.bridge.privacy.PrivacyPreferences
import java.util.concurrent.TimeUnit

object RetentionManager {
  private const val TAG = "XNotiSaveRetention"
  private const val UNIQUE_WORK_NAME = "xnotisave_retention_cleanup"
  private const val ONE_DAY_MS = 24L * 60L * 60L * 1000L

  fun scheduleOrCancel(context: Context) {
    val appContext = context.applicationContext
    val days = PrivacyPreferences.getRetentionDays(appContext)
    val workManager = WorkManager.getInstance(appContext)

    if (days <= 0) {
      workManager.cancelUniqueWork(UNIQUE_WORK_NAME)
      return
    }

    val request = PeriodicWorkRequestBuilder<RetentionCleanupWorker>(24, TimeUnit.HOURS)
      .build()

    workManager.enqueueUniquePeriodicWork(
      UNIQUE_WORK_NAME,
      ExistingPeriodicWorkPolicy.KEEP,
      request
    )
  }

  fun runCleanupNow(context: Context): Int {
    val appContext = context.applicationContext
    val days = PrivacyPreferences.getRetentionDays(appContext)
    if (days <= 0) {
      return 0
    }

    val cutoffMs = System.currentTimeMillis() - (days.toLong() * ONE_DAY_MS)
    return deleteOlderThan(appContext, cutoffMs, preserveActiveAndOngoing = true)
  }

  fun deleteOlderThan(
    context: Context,
    cutoffTimestampMs: Long,
    preserveActiveAndOngoing: Boolean
  ): Int {
    return try {
      val db = XNotiSaveDatabase.getInstance(context.applicationContext)
      var deletedCount = 0
      db.runInTransaction {
        deletedCount = if (preserveActiveAndOngoing) {
          db.notificationRecordDao().deleteInactiveOlderThan(cutoffTimestampMs)
        } else {
          db.notificationRecordDao().deleteAllOlderThan(cutoffTimestampMs)
        }
      }
      PrivacyPreferences.setLastRetentionCleanupAt(context.applicationContext, System.currentTimeMillis())
      deletedCount
    } catch (t: Throwable) {
      Log.e(TAG, "Retention cleanup failed: ${t.javaClass.simpleName}")
      0
    }
  }
}


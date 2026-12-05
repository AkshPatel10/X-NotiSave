package com.xnotisave.bridge.retention

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

class RetentionCleanupWorker(
  appContext: Context,
  workerParams: WorkerParameters
) : Worker(appContext, workerParams) {
  override fun doWork(): Result {
    RetentionManager.runCleanupNow(applicationContext)
    return Result.success()
  }
}


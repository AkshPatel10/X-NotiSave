package com.xnotisave.bridge

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService
import android.util.Log
import com.xnotisave.bridge.retention.RetentionManager

class BootAndUpdateReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
      return
    }

    try {
      RetentionManager.scheduleOrCancel(context)
    } catch (_: Throwable) {
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N &&
      ListenerStateManager.isNotificationAccessGranted(context)
    ) {
      try {
        NotificationListenerService.requestRebind(
          ComponentName(context, XNotiSaveListenerService::class.java)
        )
      } catch (t: Throwable) {
        Log.w("XNotiSaveBootReceiver", "requestRebind failed: ${t.javaClass.simpleName}")
      }
    }
  }
}

package com.xnotisave.bridge

import android.content.ComponentName
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

class XNotiSaveListenerService : NotificationListenerService() {
  companion object {
    private const val TAG = "XNotiSaveListener"
  }

  override fun onListenerConnected() {
    super.onListenerConnected()
    ListenerStateManager.setListenerConnected(true)
    Log.i(TAG, "NotificationListenerService connected")

    // Capture currently active notifications safely without duplicating existing keys
    try {
      val currentRanking = currentRanking
      val active = activeNotifications
      if (active != null) {
        for (sbn in active) {
          if (sbn != null) {
            NotificationEventProcessor.processPostedAsync(this, sbn, currentRanking)
          }
        }
      }
    } catch (t: Throwable) {
      Log.w(TAG, "Unable to read initial active notifications: ${t.javaClass.simpleName}")
    }
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    ListenerStateManager.setListenerConnected(false)
    Log.i(TAG, "NotificationListenerService disconnected")

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N &&
      ListenerStateManager.isNotificationAccessGranted(this)
    ) {
      try {
        requestRebind(ComponentName(this, XNotiSaveListenerService::class.java))
      } catch (t: Throwable) {
        Log.w(TAG, "Rebind request skipped: ${t.javaClass.simpleName}")
      }
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?, rankingMap: RankingMap?) {
    if (sbn == null) return
    NotificationEventProcessor.processPostedAsync(this, sbn, rankingMap)
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    NotificationEventProcessor.processPostedAsync(this, sbn, null)
  }

  override fun onNotificationRemoved(
    sbn: StatusBarNotification?,
    rankingMap: RankingMap?,
    reason: Int
  ) {
    if (sbn == null) return
    NotificationEventProcessor.processRemovedAsync(this, sbn, rankingMap, reason)
  }

  override fun onNotificationRemoved(sbn: StatusBarNotification?) {
    if (sbn == null) return
    NotificationEventProcessor.processRemovedAsync(this, sbn, null, null)
  }
}


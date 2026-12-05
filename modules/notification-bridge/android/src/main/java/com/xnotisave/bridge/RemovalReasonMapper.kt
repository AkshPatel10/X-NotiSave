package com.xnotisave.bridge

import android.service.notification.NotificationListenerService
import android.os.Build

object RemovalReasonMapper {
  fun map(reason: Int?): String {
    if (reason == null) {
      return "UNSPECIFIED"
    }
    return when (reason) {
      NotificationListenerService.REASON_CLICK -> "USER_CLICKED"
      NotificationListenerService.REASON_CANCEL -> "USER_DISMISSED"
      NotificationListenerService.REASON_CANCEL_ALL -> "USER_CLEARED_ALL"
      NotificationListenerService.REASON_ERROR -> "SYSTEM_ERROR"
      NotificationListenerService.REASON_PACKAGE_CHANGED -> "PACKAGE_CHANGED"
      NotificationListenerService.REASON_USER_STOPPED -> "USER_STOPPED"
      NotificationListenerService.REASON_PACKAGE_BANNED -> "APP_NOTIFICATIONS_BLOCKED"
      NotificationListenerService.REASON_APP_CANCEL -> "CANCELLED_BY_APP"
      NotificationListenerService.REASON_APP_CANCEL_ALL -> "CANCELLED_ALL_BY_APP"
      NotificationListenerService.REASON_LISTENER_CANCEL -> "CANCELLED_BY_LISTENER"
      NotificationListenerService.REASON_LISTENER_CANCEL_ALL -> "CANCELLED_ALL_BY_LISTENER"
      NotificationListenerService.REASON_GROUP_SUMMARY_CANCELED -> "GROUP_SUMMARY_CANCELLED"
      NotificationListenerService.REASON_GROUP_OPTIMIZATION -> "GROUP_OPTIMIZED"
      NotificationListenerService.REASON_PACKAGE_SUSPENDED -> "PACKAGE_SUSPENDED"
      NotificationListenerService.REASON_PROFILE_TURNED_OFF -> "PROFILE_TURNED_OFF"
      NotificationListenerService.REASON_UNAUTOBUNDLED -> "UNAUTOBUNDLED"
      NotificationListenerService.REASON_CHANNEL_BANNED -> "CHANNEL_BLOCKED"
      NotificationListenerService.REASON_SNOOZED -> "SNOOZED"
      NotificationListenerService.REASON_TIMEOUT -> "TIMED_OUT"
      else -> {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
          reason == NotificationListenerService.REASON_CHANNEL_REMOVED
        ) {
          "CHANNEL_REMOVED"
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
          reason == NotificationListenerService.REASON_CLEAR_DATA
        ) {
          "APP_DATA_CLEARED"
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
          reason == NotificationListenerService.REASON_LOCKDOWN
        ) {
          "LOCKDOWN_MODE"
        } else {
          "OTHER_REASON_$reason"
        }
      }
    }
  }
}


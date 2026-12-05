package com.xnotisave.bridge

import android.content.ComponentName
import android.content.Context
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.atomic.AtomicBoolean

interface BridgeEventObserver {
  fun onDatabaseUpdated(recordId: String, packageName: String, eventType: String)
  fun onListenerConnectionChanged(isConnected: Boolean)
}

object ListenerStateManager {
  private val connected = AtomicBoolean(false)
  private val observers = CopyOnWriteArraySet<BridgeEventObserver>()

  fun isListenerConnected(): Boolean = connected.get()

  fun setListenerConnected(isConnected: Boolean) {
    connected.set(isConnected)
    observers.forEach { observer ->
      try {
        observer.onListenerConnectionChanged(isConnected)
      } catch (_: Throwable) {
      }
    }
  }

  fun isNotificationAccessGranted(context: Context): Boolean {
    return try {
      val componentName = ComponentName(context, XNotiSaveListenerService::class.java)
      val flatName = componentName.flattenToString()
      val enabledListeners = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      )
      if (!enabledListeners.isNullOrBlank()) {
        val entries = enabledListeners.split(":")
        if (entries.any { it.equals(flatName, ignoreCase = true) }) {
          return true
        }
      }
      NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    } catch (_: Throwable) {
      false
    }
  }

  fun addObserver(observer: BridgeEventObserver) {
    observers.add(observer)
  }

  fun removeObserver(observer: BridgeEventObserver) {
    observers.remove(observer)
  }

  fun notifyDatabaseUpdated(recordId: String, packageName: String, eventType: String) {
    observers.forEach { observer ->
      try {
        observer.onDatabaseUpdated(recordId, packageName, eventType)
      } catch (_: Throwable) {
      }
    }
  }
}


package com.xnotisave.bridge.db

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
  tableName = "monitored_apps",
  indices = [
    Index(value = ["appName"])
  ]
)
data class MonitoredAppEntity(
  @PrimaryKey val packageName: String,
  val appName: String,
  val isExcluded: Boolean = false,
  val firstSeenAt: Long,
  val lastNotificationAt: Long,
  val redactPreviews: Boolean = false
)

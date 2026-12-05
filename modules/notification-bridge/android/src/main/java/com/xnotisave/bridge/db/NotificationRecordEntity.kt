package com.xnotisave.bridge.db

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
  tableName = "notification_records",
  indices = [
    Index(value = ["packageName"]),
    Index(value = ["notificationKey"]),
    Index(value = ["postedAt"]),
    Index(value = ["firstCapturedAt"]),
    Index(value = ["lastUpdatedAt"]),
    Index(value = ["isActive"])
  ]
)
data class NotificationRecordEntity(
  @PrimaryKey val id: String,
  val notificationKey: String,
  val packageName: String,
  val appName: String,
  val notificationId: Int,
  val tag: String?,
  val title: String?,
  val text: String?,
  val bigText: String?,
  val textLines: String?,
  val subText: String?,
  val summaryText: String?,
  val conversationTitle: String?,
  val sender: String?,
  val category: String?,
  val channelId: String?,
  val groupKey: String?,
  val flags: Int,
  val postedAt: Long,
  val firstCapturedAt: Long,
  val lastUpdatedAt: Long,
  val isOngoing: Boolean,
  val isClearable: Boolean,
  val isSilent: Boolean,
  val isGroupSummary: Boolean,
  val isActive: Boolean,
  val contentHash: String,
  val isPermanentlyRedacted: Boolean = false
)

package com.xnotisave.bridge.db

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
  tableName = "notification_messages",
  foreignKeys = [
    ForeignKey(
      entity = NotificationRecordEntity::class,
      parentColumns = ["id"],
      childColumns = ["notificationRecordId"],
      onDelete = ForeignKey.CASCADE
    )
  ],
  indices = [
    Index(value = ["notificationRecordId"]),
    Index(value = ["messageTimestamp"])
  ]
)
data class NotificationMessageEntity(
  @PrimaryKey val id: String,
  val notificationRecordId: String,
  val sender: String?,
  val messageText: String,
  val messageTimestamp: Long
)


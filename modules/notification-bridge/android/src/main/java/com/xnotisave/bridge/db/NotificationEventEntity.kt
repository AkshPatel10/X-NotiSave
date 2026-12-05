package com.xnotisave.bridge.db

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
  tableName = "notification_events",
  foreignKeys = [
    ForeignKey(
      entity = NotificationRecordEntity::class,
      parentColumns = ["id"],
      childColumns = ["notificationRecordId"],
      onDelete = ForeignKey.CASCADE
    )
  ],
  indices = [
    Index(value = ["notificationKey"]),
    Index(value = ["notificationRecordId"]),
    Index(value = ["eventTimestamp"])
  ]
)
data class NotificationEventEntity(
  @PrimaryKey val id: String,
  val notificationKey: String,
  val notificationRecordId: String,
  val eventType: String,
  val eventTimestamp: Long,
  val removalReason: String?,
  val eventPayload: String?
)


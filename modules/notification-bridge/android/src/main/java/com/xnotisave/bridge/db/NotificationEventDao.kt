package com.xnotisave.bridge.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query

data class EventIdentityTuple(
  val id: String,
  val notificationRecordId: String,
  val eventType: String,
  val eventTimestamp: Long
)

@Dao
interface NotificationEventDao {
  @Insert(onConflict = OnConflictStrategy.REPLACE)
  fun insert(event: NotificationEventEntity)

  @Insert(onConflict = OnConflictStrategy.IGNORE)
  fun insertIgnore(event: NotificationEventEntity): Long

  @Query(
    """
    SELECT * FROM notification_events
    WHERE notificationRecordId IN (:recordIds)
    ORDER BY eventTimestamp ASC
    """
  )
  fun getEventsForRecordIds(recordIds: List<String>): List<NotificationEventEntity>

  @Query("SELECT id, notificationRecordId, eventType, eventTimestamp FROM notification_events")
  fun getAllIdentities(): List<EventIdentityTuple>

  @Query(
    """
    SELECT * FROM notification_events
    WHERE notificationKey = :notificationKey
    ORDER BY eventTimestamp DESC
    """
  )
  fun getEventsByNotificationKey(notificationKey: String): List<NotificationEventEntity>

  @Query(
    """
    SELECT * FROM notification_events
    WHERE notificationRecordId = :notificationRecordId
    ORDER BY eventTimestamp DESC
    """
  )
  fun getEventsByRecordId(notificationRecordId: String): List<NotificationEventEntity>

  @Query("SELECT COUNT(*) FROM notification_events")
  fun getTotalEventCount(): Int

  @Query(
    """
    SELECT COUNT(*) FROM notification_events ne
    INNER JOIN notification_records nr ON ne.notificationRecordId = nr.id
    WHERE (:fromTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) <= :toTimestamp)
    """
  )
  fun getAllEventCountForRecordsInRange(fromTimestamp: Long?, toTimestamp: Long?): Int

  @Query(
    """
    SELECT COUNT(*) FROM notification_events ne
    INNER JOIN notification_records nr ON ne.notificationRecordId = nr.id
    WHERE nr.packageName IN (:packageNames)
      AND (:fromTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) <= :toTimestamp)
    """
  )
  fun getFilteredEventCountForRecordsInRange(
    packageNames: List<String>,
    fromTimestamp: Long?,
    toTimestamp: Long?
  ): Int

  @Query("UPDATE notification_events SET eventPayload = NULL WHERE notificationRecordId = :recordId")
  fun clearPayloadsByRecordId(recordId: String): Int

  @Query("DELETE FROM notification_events")
  fun clearAll(): Int
}


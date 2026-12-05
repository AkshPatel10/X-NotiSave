package com.xnotisave.bridge.db

import androidx.room.Dao
import androidx.room.Embedded
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update

data class NotificationRecordWithLatestEvent(
  @Embedded val record: NotificationRecordEntity,
  val latestEventType: String?,
  val latestEventTimestamp: Long?,
  val latestRemovalReason: String?
)

data class RecordIdentityTuple(
  val id: String,
  val notificationKey: String,
  val postedAt: Long,
  val contentHash: String
)

data class AnalyticsRecordRow(
  val effectiveTimestamp: Long,
  val packageName: String,
  val appName: String,
  val isSilent: Boolean,
  val isOngoing: Boolean
)

@Dao
interface NotificationRecordDao {
  @Insert(onConflict = OnConflictStrategy.REPLACE)
  fun insert(record: NotificationRecordEntity)

  @Insert(onConflict = OnConflictStrategy.IGNORE)
  fun insertIgnore(record: NotificationRecordEntity): Long

  @Query(
    """
    SELECT * FROM notification_records
    WHERE (:fromTimestamp IS NULL OR lastUpdatedAt >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR lastUpdatedAt <= :toTimestamp)
    ORDER BY lastUpdatedAt DESC, firstCapturedAt DESC
    """
  )
  fun getAllForExport(fromTimestamp: Long?, toTimestamp: Long?): List<NotificationRecordEntity>

  @Query(
    """
    SELECT * FROM notification_records
    WHERE packageName IN (:packageNames)
      AND (:fromTimestamp IS NULL OR lastUpdatedAt >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR lastUpdatedAt <= :toTimestamp)
    ORDER BY lastUpdatedAt DESC, firstCapturedAt DESC
    """
  )
  fun getFilteredForExport(
    packageNames: List<String>,
    fromTimestamp: Long?,
    toTimestamp: Long?
  ): List<NotificationRecordEntity>

  @Query("SELECT id, notificationKey, postedAt, contentHash FROM notification_records")
  fun getAllIdentities(): List<RecordIdentityTuple>

  @Update
  fun update(record: NotificationRecordEntity)

  @Query(
    """
    SELECT * FROM notification_records
    WHERE notificationKey = :notificationKey AND isActive = 1
    ORDER BY lastUpdatedAt DESC
    LIMIT 1
    """
  )
  fun getActiveByKey(notificationKey: String): NotificationRecordEntity?

  @Query(
    """
    SELECT * FROM notification_records
    WHERE packageName = :packageName
      AND COALESCE(title, '') = COALESCE(:title, '')
      AND COALESCE(text, '') = COALESCE(:text, '')
      AND COALESCE(bigText, '') = COALESCE(:bigText, '')
      AND postedAt BETWEEN :fromMs AND :toMs
    ORDER BY isSilent ASC, lastUpdatedAt DESC
    LIMIT 1
    """
  )
  fun findRecentMatchingContent(
    packageName: String,
    title: String?,
    text: String?,
    bigText: String?,
    fromMs: Long,
    toMs: Long
  ): NotificationRecordEntity?

  @Query(
    """
    SELECT COUNT(*) FROM notification_records
    WHERE packageName = :packageName
      AND groupKey = :groupKey
      AND isGroupSummary = 0
      AND lastUpdatedAt >= :sinceMs
    """
  )
  fun countRecentNonSummaryInGroup(
    packageName: String,
    groupKey: String,
    sinceMs: Long
  ): Int

  @Query(
    """
    DELETE FROM notification_records
    WHERE packageName = :packageName
      AND groupKey = :groupKey
      AND isGroupSummary = 1
      AND lastUpdatedAt >= :sinceMs
    """
  )
  fun deleteRecentSummaryOnlyInGroup(
    packageName: String,
    groupKey: String,
    sinceMs: Long
  ): Int

  @Query(
    """
    SELECT nr.*,
      (SELECT ne.eventType FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventType,
      (SELECT ne.eventTimestamp FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventTimestamp,
      (SELECT ne.removalReason FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestRemovalReason
    FROM notification_records nr
    WHERE nr.id = :id
    LIMIT 1
    """
  )
  fun getByIdWithLatestEvent(id: String): NotificationRecordWithLatestEvent?

  @Query(
    """
    SELECT nr.*,
      (SELECT ne.eventType FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventType,
      (SELECT ne.eventTimestamp FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventTimestamp,
      (SELECT ne.removalReason FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestRemovalReason
    FROM notification_records nr
    WHERE (:packageName IS NULL OR nr.packageName = :packageName)
      AND (:fromTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) <= :toTimestamp)
      AND (
        :eventType IS NULL
        OR (SELECT ne.eventType FROM notification_events ne
            WHERE ne.notificationRecordId = nr.id
            ORDER BY ne.eventTimestamp DESC LIMIT 1) = :eventType
      )
      AND (
        :searchQuery IS NULL
        OR nr.title LIKE '%' || :searchQuery || '%'
        OR nr.text LIKE '%' || :searchQuery || '%'
        OR nr.bigText LIKE '%' || :searchQuery || '%'
        OR nr.textLines LIKE '%' || :searchQuery || '%'
        OR nr.sender LIKE '%' || :searchQuery || '%'
        OR nr.conversationTitle LIKE '%' || :searchQuery || '%'
        OR nr.appName LIKE '%' || :searchQuery || '%'
        OR nr.packageName LIKE '%' || :searchQuery || '%'
      )
    ORDER BY nr.lastUpdatedAt DESC, nr.firstCapturedAt DESC
    LIMIT :limit OFFSET :offset
    """
  )
  fun queryNotificationsDesc(
    limit: Int,
    offset: Int,
    searchQuery: String?,
    packageName: String?,
    fromTimestamp: Long?,
    toTimestamp: Long?,
    eventType: String?
  ): List<NotificationRecordWithLatestEvent>

  @Query(
    """
    SELECT nr.*,
      (SELECT ne.eventType FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventType,
      (SELECT ne.eventTimestamp FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventTimestamp,
      (SELECT ne.removalReason FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestRemovalReason
    FROM notification_records nr
    WHERE (:packageName IS NULL OR nr.packageName = :packageName)
      AND (:fromTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) <= :toTimestamp)
      AND (
        :eventType IS NULL
        OR (SELECT ne.eventType FROM notification_events ne
            WHERE ne.notificationRecordId = nr.id
            ORDER BY ne.eventTimestamp DESC LIMIT 1) = :eventType
      )
      AND (
        :searchQuery IS NULL
        OR nr.title LIKE '%' || :searchQuery || '%'
        OR nr.text LIKE '%' || :searchQuery || '%'
        OR nr.bigText LIKE '%' || :searchQuery || '%'
        OR nr.textLines LIKE '%' || :searchQuery || '%'
        OR nr.sender LIKE '%' || :searchQuery || '%'
        OR nr.conversationTitle LIKE '%' || :searchQuery || '%'
        OR nr.appName LIKE '%' || :searchQuery || '%'
        OR nr.packageName LIKE '%' || :searchQuery || '%'
      )
    ORDER BY nr.lastUpdatedAt ASC, nr.firstCapturedAt ASC
    LIMIT :limit OFFSET :offset
    """
  )
  fun queryNotificationsAsc(
    limit: Int,
    offset: Int,
    searchQuery: String?,
    packageName: String?,
    fromTimestamp: Long?,
    toTimestamp: Long?,
    eventType: String?
  ): List<NotificationRecordWithLatestEvent>

  @Query(
    """
    SELECT nr.*,
      (SELECT ne.eventType FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventType,
      (SELECT ne.eventTimestamp FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventTimestamp,
      (SELECT ne.removalReason FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestRemovalReason
    FROM notification_records nr
    WHERE nr.packageName IN (:packageNames)
      AND (:fromTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) <= :toTimestamp)
      AND (
        :eventType IS NULL
        OR (SELECT ne.eventType FROM notification_events ne
            WHERE ne.notificationRecordId = nr.id
            ORDER BY ne.eventTimestamp DESC LIMIT 1) = :eventType
      )
      AND (
        :searchQuery IS NULL
        OR nr.title LIKE '%' || :searchQuery || '%'
        OR nr.text LIKE '%' || :searchQuery || '%'
        OR nr.bigText LIKE '%' || :searchQuery || '%'
        OR nr.textLines LIKE '%' || :searchQuery || '%'
        OR nr.sender LIKE '%' || :searchQuery || '%'
        OR nr.conversationTitle LIKE '%' || :searchQuery || '%'
        OR nr.appName LIKE '%' || :searchQuery || '%'
        OR nr.packageName LIKE '%' || :searchQuery || '%'
      )
    ORDER BY nr.lastUpdatedAt DESC, nr.firstCapturedAt DESC
    LIMIT :limit OFFSET :offset
    """
  )
  fun queryNotificationsByPackagesDesc(
    limit: Int,
    offset: Int,
    searchQuery: String?,
    packageNames: List<String>,
    fromTimestamp: Long?,
    toTimestamp: Long?,
    eventType: String?
  ): List<NotificationRecordWithLatestEvent>

  @Query(
    """
    SELECT nr.*,
      (SELECT ne.eventType FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventType,
      (SELECT ne.eventTimestamp FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestEventTimestamp,
      (SELECT ne.removalReason FROM notification_events ne
       WHERE ne.notificationRecordId = nr.id
       ORDER BY ne.eventTimestamp DESC LIMIT 1) AS latestRemovalReason
    FROM notification_records nr
    WHERE nr.packageName IN (:packageNames)
      AND (:fromTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN nr.postedAt > 0 THEN nr.postedAt ELSE nr.firstCapturedAt END) <= :toTimestamp)
      AND (
        :eventType IS NULL
        OR (SELECT ne.eventType FROM notification_events ne
            WHERE ne.notificationRecordId = nr.id
            ORDER BY ne.eventTimestamp DESC LIMIT 1) = :eventType
      )
      AND (
        :searchQuery IS NULL
        OR nr.title LIKE '%' || :searchQuery || '%'
        OR nr.text LIKE '%' || :searchQuery || '%'
        OR nr.bigText LIKE '%' || :searchQuery || '%'
        OR nr.textLines LIKE '%' || :searchQuery || '%'
        OR nr.sender LIKE '%' || :searchQuery || '%'
        OR nr.conversationTitle LIKE '%' || :searchQuery || '%'
        OR nr.appName LIKE '%' || :searchQuery || '%'
        OR nr.packageName LIKE '%' || :searchQuery || '%'
      )
    ORDER BY nr.lastUpdatedAt ASC, nr.firstCapturedAt ASC
    LIMIT :limit OFFSET :offset
    """
  )
  fun queryNotificationsByPackagesAsc(
    limit: Int,
    offset: Int,
    searchQuery: String?,
    packageNames: List<String>,
    fromTimestamp: Long?,
    toTimestamp: Long?,
    eventType: String?
  ): List<NotificationRecordWithLatestEvent>

  @Query("SELECT COUNT(*) FROM notification_records")
  fun getTotalCount(): Int

  @Query("SELECT COUNT(*) FROM notification_records WHERE (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) >= :startOfDayMs")
  fun getCountSince(startOfDayMs: Long): Int

  @Query("SELECT COUNT(DISTINCT packageName) FROM notification_records")
  fun getUniqueAppCount(): Int

  @Query("SELECT MIN(firstCapturedAt) FROM notification_records")
  fun getOldestTimestamp(): Long?

  @Query(
    """
    SELECT MIN(CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END)
    FROM notification_records
    """
  )
  fun getEarliestEffectiveTimestamp(): Long?

  @Query(
    """
    SELECT
      (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) AS effectiveTimestamp,
      packageName,
      appName,
      isSilent,
      isOngoing
    FROM notification_records
    WHERE (:fromTimestamp IS NULL OR (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) <= :toTimestamp)
    """
  )
  fun getAllAnalyticsRowsInRange(
    fromTimestamp: Long?,
    toTimestamp: Long?
  ): List<AnalyticsRecordRow>

  @Query(
    """
    SELECT
      (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) AS effectiveTimestamp,
      packageName,
      appName,
      isSilent,
      isOngoing
    FROM notification_records
    WHERE packageName IN (:packageNames)
      AND (:fromTimestamp IS NULL OR (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) <= :toTimestamp)
    """
  )
  fun getFilteredAnalyticsRowsInRange(
    packageNames: List<String>,
    fromTimestamp: Long?,
    toTimestamp: Long?
  ): List<AnalyticsRecordRow>

  @Query(
    """
    SELECT COUNT(*) FROM notification_records
    WHERE (:fromTimestamp IS NULL OR (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) <= :toTimestamp)
    """
  )
  fun getCountInRange(fromTimestamp: Long?, toTimestamp: Long?): Int

  @Query(
    """
    SELECT COUNT(*) FROM notification_records
    WHERE packageName IN (:packageNames)
      AND (:fromTimestamp IS NULL OR (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) >= :fromTimestamp)
      AND (:toTimestamp IS NULL OR (CASE WHEN postedAt > 0 THEN postedAt ELSE firstCapturedAt END) <= :toTimestamp)
    """
  )
  fun getFilteredCountInRange(
    packageNames: List<String>,
    fromTimestamp: Long?,
    toTimestamp: Long?
  ): Int

  @Query(
    """
    UPDATE notification_records
    SET title = '[Permanently redacted]',
        text = '[Permanently redacted by user]',
        bigText = NULL,
        textLines = NULL,
        subText = NULL,
        summaryText = NULL,
        sender = NULL,
        isPermanentlyRedacted = 1
    WHERE id = :id
    """
  )
  fun permanentlyRedactById(id: String): Int

  @Query("DELETE FROM notification_records WHERE id = :id")
  fun deleteById(id: String): Int

  @Query("DELETE FROM notification_records WHERE packageName = :packageName")
  fun deleteByPackageName(packageName: String): Int

  @Query(
    """
    DELETE FROM notification_records
    WHERE isActive = 0 AND isOngoing = 0 AND lastUpdatedAt < :cutoffMs
    """
  )
  fun deleteInactiveOlderThan(cutoffMs: Long): Int

  @Query("DELETE FROM notification_records WHERE lastUpdatedAt < :cutoffMs")
  fun deleteAllOlderThan(cutoffMs: Long): Int

  @Query("DELETE FROM notification_records")
  fun clearAll(): Int
}

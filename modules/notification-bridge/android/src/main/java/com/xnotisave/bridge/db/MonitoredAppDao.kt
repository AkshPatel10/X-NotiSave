package com.xnotisave.bridge.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query

data class MonitoredAppWithStats(
  val packageName: String,
  val appName: String,
  val isExcluded: Boolean,
  val firstSeenAt: Long,
  val lastNotificationAt: Long,
  val redactPreviews: Boolean,
  val notificationCount: Int
)

@Dao
interface MonitoredAppDao {
  @Query("SELECT * FROM monitored_apps ORDER BY appName ASC")
  fun getAllRaw(): List<MonitoredAppEntity>

  @Query("SELECT * FROM monitored_apps WHERE packageName = :packageName LIMIT 1")
  fun getByPackageName(packageName: String): MonitoredAppEntity?

  @Insert(onConflict = OnConflictStrategy.IGNORE)
  fun insertIfAbsent(app: MonitoredAppEntity): Long

  @Insert(onConflict = OnConflictStrategy.REPLACE)
  fun upsert(app: MonitoredAppEntity)

  @Query("DELETE FROM monitored_apps")
  fun clearAll(): Int

  @Query(
    """
    UPDATE monitored_apps
    SET appName = :appName, lastNotificationAt = :lastNotificationAt
    WHERE packageName = :packageName
    """
  )
  fun updateMetadata(packageName: String, appName: String, lastNotificationAt: Long)

  @Query("UPDATE monitored_apps SET isExcluded = :isExcluded WHERE packageName = :packageName")
  fun setExcluded(packageName: String, isExcluded: Boolean): Int

  @Query("UPDATE monitored_apps SET redactPreviews = :redactPreviews WHERE packageName = :packageName")
  fun setRedactPreviews(packageName: String, redactPreviews: Boolean): Int

  @Query(
    """
    SELECT ma.*,
      (SELECT COUNT(*) FROM notification_records nr WHERE nr.packageName = ma.packageName) AS notificationCount
    FROM monitored_apps ma
    ORDER BY ma.lastNotificationAt DESC, ma.appName ASC
    """
  )
  fun getAllAppsWithStats(): List<MonitoredAppWithStats>

  @Query("SELECT COUNT(*) FROM monitored_apps WHERE isExcluded = 0")
  fun getIncludedAppCount(): Int

  @Query("SELECT COUNT(*) FROM monitored_apps")
  fun getTotalAppCount(): Int
}

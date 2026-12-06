package com.xnotisave.bridge.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update

@Dao
interface NotificationMessageDao {
  @Insert(onConflict = OnConflictStrategy.REPLACE)
  fun insertAll(messages: List<NotificationMessageEntity>)

  @Update
  fun updateAll(messages: List<NotificationMessageEntity>)

  @Insert(onConflict = OnConflictStrategy.IGNORE)
  fun insertIgnore(message: NotificationMessageEntity): Long

  @Query(
    """
    SELECT * FROM notification_messages
    WHERE notificationRecordId IN (:recordIds)
    ORDER BY messageTimestamp ASC
    """
  )
  fun getMessagesForRecordIds(recordIds: List<String>): List<NotificationMessageEntity>

  @Query("DELETE FROM notification_messages WHERE notificationRecordId = :recordId")
  fun deleteByRecordId(recordId: String)

  @Query(
    """
    UPDATE notification_messages
    SET sender = NULL,
        messageText = '[Permanently redacted by user]'
    WHERE notificationRecordId = :recordId
    """
  )
  fun permanentlyRedactByRecordId(recordId: String)

  @Query(
    """
    SELECT * FROM notification_messages
    WHERE notificationRecordId = :recordId
    ORDER BY messageTimestamp ASC
    """
  )
  fun getMessagesByRecordId(recordId: String): List<NotificationMessageEntity>

  @Query("SELECT COUNT(*) FROM notification_messages")
  fun getTotalMessageCount(): Int

  @Query("DELETE FROM notification_messages")
  fun clearAll(): Int
}

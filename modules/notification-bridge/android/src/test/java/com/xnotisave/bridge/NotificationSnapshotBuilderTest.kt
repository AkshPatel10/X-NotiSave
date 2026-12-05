package com.xnotisave.bridge

import com.xnotisave.bridge.db.NotificationMessageEntity
import com.xnotisave.bridge.db.NotificationRecordEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NotificationSnapshotBuilderTest {
  @Test
  fun singleMatchingMessageOmitsRedundantMessagesText() {
    val record = baseRecord(title = "Alice", text = "Meet at 5pm")
    val messages = listOf(
      NotificationMessageEntity(
        id = "m1",
        notificationRecordId = record.id,
        sender = "Alice",
        messageText = "Meet at 5pm",
        messageTimestamp = 1_000L
      )
    )

    val snapshot = NotificationSnapshotBuilder.fromRecord(record, messages)
    assertEquals("Alice", snapshot.title)
    assertEquals("Meet at 5pm", snapshot.body)
    assertNull(snapshot.messagesText)
  }

  @Test
  fun detectsMessageEditsAndPreservesChangedSnapshot() {
    val original = NotificationSnapshotBuilder.fromRecord(
      baseRecord(title = "Alice", text = "Meet at 5pm"),
      emptyList()
    )
    val edited = NotificationSnapshotBuilder.fromExtracted(
      ExtractedNotificationData(
        notificationKey = "0|com.whatsapp|1|null|1000",
        packageName = "com.whatsapp",
        appName = "WhatsApp",
        notificationId = 1,
        tag = null,
        title = "Alice",
        text = "Meet at 6pm",
        bigText = null,
        textLines = null,
        subText = null,
        summaryText = null,
        conversationTitle = null,
        sender = "Alice",
        category = "msg",
        channelId = "chats",
        groupKey = null,
        flags = 0,
        postedAt = 2_000L,
        captureTimestamp = 2_000L,
        isOngoing = false,
        isClearable = true,
        isSilent = false,
        isGroupSummary = false,
        messages = emptyList(),
        contentHash = "hash-2"
      )
    )

    assertNotEquals(original, edited)
    assertEquals("Meet at 5pm", original.body)
    assertEquals("Meet at 6pm", edited.body)
  }

  @Test
  fun multiMessageThreadFormatsAllMessages() {
    val record = baseRecord(title = "Family", text = "2 new messages")
    val messages = listOf(
      NotificationMessageEntity("m1", record.id, "Bob", "Hey", 1_000L),
      NotificationMessageEntity("m2", record.id, "Alice", "On my way", 2_000L)
    )

    val snapshot = NotificationSnapshotBuilder.fromRecord(record, messages)
    assertEquals("Bob: Hey\nAlice: On my way", snapshot.messagesText)
  }

  private fun baseRecord(title: String, text: String): NotificationRecordEntity {
    return NotificationRecordEntity(
      id = "rec-1",
      notificationKey = "0|com.whatsapp|1|null|1000",
      packageName = "com.whatsapp",
      appName = "WhatsApp",
      notificationId = 1,
      tag = null,
      title = title,
      text = text,
      bigText = null,
      textLines = null,
      subText = null,
      summaryText = null,
      conversationTitle = null,
      sender = title,
      category = "msg",
      channelId = "chats",
      groupKey = null,
      flags = 0,
      postedAt = 1_000L,
      firstCapturedAt = 1_000L,
      lastUpdatedAt = 1_000L,
      isOngoing = false,
      isClearable = true,
      isSilent = false,
      isGroupSummary = false,
      isActive = true,
      contentHash = "hash-1"
    )
  }
}


package com.xnotisave.bridge

import com.xnotisave.bridge.db.NotificationMessageEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MessageThreadDiffTest {
  @Test
  fun appendingNewMessagesInGroupChatDoesNotCountAsEdit() {
    val existing = listOf(
      NotificationMessageEntity("m1", "rec-1", "Alice", "Hi", 1_000L)
    )
    val incoming = listOf(
      ExtractedMessage("Alice", "Hi", 1_000L),
      ExtractedMessage("Bob", "On my way", 2_000L)
    )

    val result = MessageThreadDiff.diff(
      existing = existing,
      incoming = incoming,
      previousRecordSnapshot = NotificationSnapshot("Family", "Hi", "Alice: Hi"),
      nextRecordSnapshot = NotificationSnapshot("Family", "2 new messages", "Alice: Hi\nBob: On my way")
    )

    assertEquals("NEW_MESSAGE", result.updateKind)
    assertFalse(result.contentChanged)
    assertTrue(result.editedMessages.isEmpty())
    assertEquals(1, result.newMessages.size)
    assertEquals("Bob: On my way", result.newMessagesText)
  }

  @Test
  fun editingExistingMessageInThreadReportsOriginalAndEditedOnly() {
    val existing = listOf(
      NotificationMessageEntity("m1", "rec-1", "Alice", "Meet at 5", 1_000L),
      NotificationMessageEntity("m2", "rec-1", "Bob", "Ok", 2_000L)
    )
    val incoming = listOf(
      ExtractedMessage("Alice", "Meet at 6", 1_000L),
      ExtractedMessage("Bob", "Ok", 2_000L)
    )

    val result = MessageThreadDiff.diff(
      existing = existing,
      incoming = incoming,
      previousRecordSnapshot = NotificationSnapshot("Family", "Ok", "Alice: Meet at 5\nBob: Ok"),
      nextRecordSnapshot = NotificationSnapshot("Family", "Ok", "Alice: Meet at 6\nBob: Ok")
    )

    assertEquals("EDITED", result.updateKind)
    assertTrue(result.contentChanged)
    assertEquals(1, result.editedMessages.size)
    assertTrue(result.newMessages.isEmpty())
    assertEquals("Alice: Meet at 5", result.diffPreviousSnapshot.body)
    assertEquals("Alice: Meet at 6", result.diffCurrentSnapshot.body)
  }

  @Test
  fun singleDmDeleteWithRefreshedTimestampStillDetectsEdit() {
    val existing = listOf(
      NotificationMessageEntity("m1", "rec-1", "Mummy", "Secret msg", 1_000L)
    )
    val incoming = listOf(
      ExtractedMessage("Mummy", "This message was deleted", 4_000L)
    )

    val result = MessageThreadDiff.diff(
      existing = existing,
      incoming = incoming,
      previousRecordSnapshot = NotificationSnapshot("Mummy", "Secret msg", null),
      nextRecordSnapshot = NotificationSnapshot("Mummy", "This message was deleted", null)
    )

    assertEquals("EDITED", result.updateKind)
    assertTrue(result.contentChanged)
    assertEquals("Mummy: Secret msg", result.diffPreviousSnapshot.body)
    assertEquals("Mummy: This message was deleted", result.diffCurrentSnapshot.body)
  }
}

package com.xnotisave.bridge

import android.service.notification.NotificationListenerService
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class RemovalReasonMapperTest {
  @Test
  fun mapsStandardAndroidRemovalReasons() {
    assertEquals("USER_DISMISSED", RemovalReasonMapper.map(NotificationListenerService.REASON_CANCEL))
    assertEquals("USER_CLICKED", RemovalReasonMapper.map(NotificationListenerService.REASON_CLICK))
    assertEquals("USER_CLEARED_ALL", RemovalReasonMapper.map(NotificationListenerService.REASON_CANCEL_ALL))
    assertEquals("CANCELLED_BY_APP", RemovalReasonMapper.map(NotificationListenerService.REASON_APP_CANCEL))
    assertEquals("CANCELLED_ALL_BY_APP", RemovalReasonMapper.map(NotificationListenerService.REASON_APP_CANCEL_ALL))
    assertEquals("TIMED_OUT", RemovalReasonMapper.map(NotificationListenerService.REASON_TIMEOUT))
    assertEquals(
      "GROUP_SUMMARY_CANCELLED",
      RemovalReasonMapper.map(NotificationListenerService.REASON_GROUP_SUMMARY_CANCELED)
    )
  }

  @Test
  fun handlesNullAndUnknownReasonsWithoutClaimingSenderDeletion() {
    assertEquals("UNSPECIFIED", RemovalReasonMapper.map(null))
    val unknown = RemovalReasonMapper.map(9999)
    assertEquals("OTHER_REASON_9999", unknown)
    assertFalse(unknown.contains("DELETED", ignoreCase = true))
  }
}


package com.xnotisave.bridge.analytics

import com.xnotisave.bridge.db.AnalyticsRecordRow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

class AnalyticsAggregatorTest {
  private val ist = TimeZone.getTimeZone("Asia/Kolkata")

  private fun localMs(year: Int, monthZeroBased: Int, day: Int, hour: Int, minute: Int = 0): Long {
    return Calendar.getInstance(ist).apply {
      set(year, monthZeroBased, day, hour, minute, 0)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis
  }

  private fun dayEndMs(year: Int, monthZeroBased: Int, day: Int): Long {
    return Calendar.getInstance(ist).apply {
      set(year, monthZeroBased, day, 23, 59, 59)
      set(Calendar.MILLISECOND, 999)
    }.timeInMillis
  }

  @Test
  fun aggregatesSeriesAppsHeatmapAndTypesDeterministically() {
    // Range: 2026-11-30 (Mon) to 2026-12-06 (Sun) = 7 days (5 weekdays, 2 weekend days)
    val fromMs = localMs(2026, Calendar.NOVEMBER, 30, 0)
    val toMs = dayEndMs(2026, Calendar.DECEMBER, 6)
    val (prevFrom, prevTo) = AnalyticsAggregator.computePreviousPeriodBounds(fromMs, toMs, ist)

    val rows = listOf(
      // Monday Dec 30 09:00 - WhatsApp regular
      AnalyticsRecordRow(localMs(2026, Calendar.NOVEMBER, 30, 9), "com.whatsapp", "WhatsApp", false, false),
      // Monday Dec 30 09:30 - WhatsApp silent
      AnalyticsRecordRow(localMs(2026, Calendar.NOVEMBER, 30, 9, 30), "com.whatsapp", "WhatsApp", true, false),
      // Tuesday Dec 1 14:00 - Instagram regular
      AnalyticsRecordRow(localMs(2026, Calendar.DECEMBER, 1, 14), "com.instagram.android", "Instagram", false, false),
      // Saturday Dec 5 18:00 - Music ongoing + silent (weekend)
      AnalyticsRecordRow(localMs(2026, Calendar.DECEMBER, 5, 18), "com.spotify", "Spotify", true, true),
      // Invalid zero timestamp must be ignored safely
      AnalyticsRecordRow(0L, "com.broken", "Broken", false, false)
    )

    val result = AnalyticsAggregator.compute(
      rows = rows,
      fromMs = fromMs,
      toMs = toMs,
      previousTotal = 2,
      previousFromMs = prevFrom,
      previousToMs = prevTo,
      oldestRecordTimestamp = localMs(2026, Calendar.NOVEMBER, 20, 8),
      lifecycleEventCount = 9,
      installedLookup = { pkg -> pkg != "com.spotify" },
      timeZone = ist,
      locale = Locale.US
    )

    assertEquals(4, result["totalNotifications"])
    assertEquals(9, result["lifecycleEventCount"])
    assertEquals(7, result["calendarDaysInRange"])
    assertEquals("day", result["granularity"])

    @Suppress("UNCHECKED_CAST")
    val series = result["series"] as List<Map<String, Any?>>
    assertEquals(7, series.size)
    assertEquals(4, series.sumOf { it["count"] as Int })

    @Suppress("UNCHECKED_CAST")
    val apps = result["appBreakdown"] as List<Map<String, Any?>>
    assertEquals(3, apps.size)
    assertEquals("com.whatsapp", apps[0]["packageName"])
    assertEquals(2, apps[0]["count"])
    assertEquals(50.0, apps[0]["sharePercent"])
    assertFalse(apps.first { it["packageName"] == "com.spotify" }["isInstalled"] as Boolean)

    @Suppress("UNCHECKED_CAST")
    val weekdayVsWeekend = result["weekdayVsWeekend"] as Map<String, Any?>
    assertEquals(3, weekdayVsWeekend["weekdayCount"])
    assertEquals(1, weekdayVsWeekend["weekendCount"])

    @Suppress("UNCHECKED_CAST")
    val prev = result["previousPeriod"] as Map<String, Any?>
    assertTrue(prev["hasSufficientHistory"] as Boolean)
    assertEquals(100.0, prev["percentChange"])

    @Suppress("UNCHECKED_CAST")
    val types = result["typeBreakdown"] as Map<String, Any?>
    assertEquals(2, types["regularCount"])
    assertEquals(2, types["silentCount"])
    assertEquals(1, types["ongoingCount"])
    assertEquals(1, types["silentAndOngoingOverlapCount"])

    @Suppress("UNCHECKED_CAST")
    val quietest = result["quietestDay"] as Map<String, Any?>?
    assertNotNull(quietest)
    assertEquals(0, quietest?.get("count"))
  }

  @Test
  fun guardsInsufficientHistoryAndUsesHourlyForSingleDay() {
    val fromMs = localMs(2026, Calendar.DECEMBER, 5, 0)
    val toMs = dayEndMs(2026, Calendar.DECEMBER, 5)
    val (prevFrom, prevTo) = AnalyticsAggregator.computePreviousPeriodBounds(fromMs, toMs, ist)

    val rows = listOf(
      AnalyticsRecordRow(localMs(2026, Calendar.DECEMBER, 5, 11), "com.whatsapp", "WhatsApp", false, false)
    )

    val result = AnalyticsAggregator.compute(
      rows = rows,
      fromMs = fromMs,
      toMs = toMs,
      previousTotal = 0,
      previousFromMs = prevFrom,
      previousToMs = prevTo,
      oldestRecordTimestamp = localMs(2026, Calendar.DECEMBER, 5, 10),
      lifecycleEventCount = 1,
      installedLookup = { true },
      timeZone = ist,
      locale = Locale.US
    )

    assertEquals("hour", result["granularity"])

    @Suppress("UNCHECKED_CAST")
    val series = result["series"] as List<Map<String, Any?>>
    assertEquals(24, series.size)
    assertEquals(1, series[11]["count"])

    @Suppress("UNCHECKED_CAST")
    val prev = result["previousPeriod"] as Map<String, Any?>
    assertFalse(prev["hasSufficientHistory"] as Boolean)
    assertNull(prev["percentChange"])

    // Single tracked day cannot report a Quietest Day
    assertNull(result["quietestDay"])
    assertNotNull(result["quietestDayReason"])
  }

  @Test
  fun handlesEmptyArchiveCleanly() {
    val fromMs = localMs(2026, Calendar.DECEMBER, 1, 0)
    val toMs = dayEndMs(2026, Calendar.DECEMBER, 7)
    val (prevFrom, prevTo) = AnalyticsAggregator.computePreviousPeriodBounds(fromMs, toMs, ist)

    val result = AnalyticsAggregator.compute(
      rows = emptyList(),
      fromMs = fromMs,
      toMs = toMs,
      previousTotal = 0,
      previousFromMs = prevFrom,
      previousToMs = prevTo,
      oldestRecordTimestamp = null,
      lifecycleEventCount = 0,
      installedLookup = { true },
      timeZone = ist,
      locale = Locale.US
    )

    assertEquals(0, result["totalNotifications"])
    assertEquals(0.0, result["dailyAverage"])
    assertNull(result["quietestDay"])
  }
}


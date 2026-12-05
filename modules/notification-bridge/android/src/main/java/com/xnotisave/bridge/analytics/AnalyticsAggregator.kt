package com.xnotisave.bridge.analytics

import com.xnotisave.bridge.db.AnalyticsRecordRow
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round

internal data class AnalyticsAppMeta(
  val packageName: String,
  val appName: String,
  val isInstalled: Boolean
)

internal object AnalyticsAggregator {
  private val WEEKDAY_LABELS = arrayOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
  private val WEEKDAY_FULL_LABELS = arrayOf(
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday"
  )

  fun toMonFirstWeekdayIndex(calendarDayOfWeek: Int): Int {
    return when (calendarDayOfWeek) {
      Calendar.MONDAY -> 0
      Calendar.TUESDAY -> 1
      Calendar.WEDNESDAY -> 2
      Calendar.THURSDAY -> 3
      Calendar.FRIDAY -> 4
      Calendar.SATURDAY -> 5
      else -> 6
    }
  }

  fun computePreviousPeriodBounds(
    fromMs: Long,
    toMs: Long,
    timeZone: TimeZone = TimeZone.getDefault()
  ): Pair<Long, Long> {
    val startCal = Calendar.getInstance(timeZone).apply {
      timeInMillis = fromMs
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
    val endCal = Calendar.getInstance(timeZone).apply {
      timeInMillis = max(fromMs, toMs)
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }

    var daySpan = 1
    val cursor = startCal.clone() as Calendar
    while (cursor.timeInMillis < endCal.timeInMillis && daySpan < 3660) {
      cursor.add(Calendar.DAY_OF_YEAR, 1)
      daySpan += 1
    }

    val prevEndMs = startCal.timeInMillis - 1L
    val prevStartCal = (startCal.clone() as Calendar).apply {
      add(Calendar.DAY_OF_YEAR, -daySpan)
    }
    return prevStartCal.timeInMillis to prevEndMs
  }

  fun compute(
    rows: List<AnalyticsRecordRow>,
    fromMs: Long,
    toMs: Long,
    previousTotal: Int,
    previousFromMs: Long,
    previousToMs: Long,
    oldestRecordTimestamp: Long?,
    lifecycleEventCount: Int,
    installedLookup: (String) -> Boolean,
    timeZone: TimeZone = TimeZone.getDefault(),
    locale: Locale = Locale.getDefault()
  ): Map<String, Any?> {
    val safeToMs = max(fromMs, toMs)
    val startDayCal = startOfDayCalendar(fromMs, timeZone)
    val endDayCal = startOfDayCalendar(safeToMs, timeZone)

    val dayBuckets = mutableListOf<DayBucket>()
    val dayIndexByKey = HashMap<Long, Int>()
    var weekdayDays = 0
    var weekendDays = 0

    val cursorDay = startDayCal.clone() as Calendar
    var guard = 0
    while (cursorDay.timeInMillis <= endDayCal.timeInMillis && guard < 3660) {
      val dayStart = cursorDay.timeInMillis
      val nextDayCal = (cursorDay.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, 1) }
      val dayEnd = nextDayCal.timeInMillis - 1L
      val dow = cursorDay.get(Calendar.DAY_OF_WEEK)
      if (dow == Calendar.SATURDAY || dow == Calendar.SUNDAY) {
        weekendDays += 1
      } else {
        weekdayDays += 1
      }
      dayIndexByKey[dayStart] = dayBuckets.size
      dayBuckets.add(DayBucket(dayStart = dayStart, dayEnd = dayEnd))
      cursorDay.timeInMillis = nextDayCal.timeInMillis
      guard += 1
    }

    val calendarDaysInRange = max(1, dayBuckets.size)
    val useHourlySeries = calendarDaysInRange <= 2

    val hourBuckets = if (useHourlySeries) {
      buildHourBuckets(startDayCal.timeInMillis, endDayCal, timeZone)
    } else {
      emptyList()
    }
    val hourIndexByKey = HashMap<Long, Int>(hourBuckets.size)
    hourBuckets.forEachIndexed { idx, bucket -> hourIndexByKey[bucket.hourStart] = idx }

    val heatmap = Array(7) { IntArray(24) }
    val hourlyTotals = IntArray(24)
    val appCounts = HashMap<String, MutableAppCount>()

    var validCount = 0
    var silentCount = 0
    var ongoingCount = 0
    var regularCount = 0
    var silentOngoingOverlapCount = 0
    var weekdayCount = 0
    var weekendCount = 0

    val reusableCal = Calendar.getInstance(timeZone)
    for (row in rows) {
      val ts = row.effectiveTimestamp
      if (ts <= 0L) continue

      validCount += 1
      if (row.isSilent) silentCount += 1
      if (row.isOngoing) ongoingCount += 1
      if (row.isSilent && row.isOngoing) silentOngoingOverlapCount += 1
      if (!row.isSilent && !row.isOngoing) regularCount += 1

      reusableCal.timeInMillis = ts
      val hourOfDay = reusableCal.get(Calendar.HOUR_OF_DAY).coerceIn(0, 23)
      val dow = reusableCal.get(Calendar.DAY_OF_WEEK)
      val weekdayIdx = toMonFirstWeekdayIndex(dow)

      heatmap[weekdayIdx][hourOfDay] += 1
      hourlyTotals[hourOfDay] += 1
      if (dow == Calendar.SATURDAY || dow == Calendar.SUNDAY) {
        weekendCount += 1
      } else {
        weekdayCount += 1
      }

      // Bucket into day & hour series in local timezone
      val bucketDayCal = (reusableCal.clone() as Calendar).apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      dayIndexByKey[bucketDayCal.timeInMillis]?.let { idx ->
        dayBuckets[idx].count += 1
      }

      if (useHourlySeries) {
        val bucketHourCal = (reusableCal.clone() as Calendar).apply {
          set(Calendar.MINUTE, 0)
          set(Calendar.SECOND, 0)
          set(Calendar.MILLISECOND, 0)
        }
        hourIndexByKey[bucketHourCal.timeInMillis]?.let { idx ->
          hourBuckets[idx].count += 1
        }
      }

      val existingApp = appCounts[row.packageName]
      if (existingApp == null) {
        appCounts[row.packageName] = MutableAppCount(
          packageName = row.packageName,
          appName = row.appName.ifBlank { row.packageName },
          count = 1
        )
      } else {
        existingApp.count += 1
      }
    }

    val dayFormat = SimpleDateFormat("MMM d", locale).apply { this.timeZone = timeZone }
    val shortDayFormat = SimpleDateFormat("M/d", locale).apply { this.timeZone = timeZone }
    val fullDateFormat = SimpleDateFormat("EEE, MMM d", locale).apply { this.timeZone = timeZone }
    val hourFormat = SimpleDateFormat(
      if (calendarDaysInRange > 1) "EEE ha" else "ha",
      locale
    ).apply { this.timeZone = timeZone }
    val hourFullFormat = SimpleDateFormat("EEE, MMM d • h:00 a", locale).apply {
      this.timeZone = timeZone
    }

    val series = if (useHourlySeries) {
      hourBuckets.map { bucket ->
        mapOf(
          "label" to hourFullFormat.format(Date(bucket.hourStart)),
          "shortLabel" to hourFormat.format(Date(bucket.hourStart)).lowercase(locale),
          "count" to bucket.count,
          "fromTimestamp" to bucket.hourStart.toDouble(),
          "toTimestamp" to bucket.hourEnd.toDouble()
        )
      }
    } else {
      dayBuckets.map { bucket ->
        mapOf(
          "label" to fullDateFormat.format(Date(bucket.dayStart)),
          "shortLabel" to if (dayBuckets.size <= 10) {
            dayFormat.format(Date(bucket.dayStart))
          } else {
            shortDayFormat.format(Date(bucket.dayStart))
          },
          "count" to bucket.count,
          "fromTimestamp" to bucket.dayStart.toDouble(),
          "toTimestamp" to bucket.dayEnd.toDouble()
        )
      }
    }

    val sortedApps = appCounts.values.sortedWith(
      compareByDescending<MutableAppCount> { it.count }
        .thenBy { it.appName.lowercase(locale) }
    )
    val appBreakdown = sortedApps.map { entry ->
      mapOf(
        "packageName" to entry.packageName,
        "appName" to entry.appName,
        "count" to entry.count,
        "sharePercent" to percent(entry.count, validCount),
        "isInstalled" to installedLookup(entry.packageName)
      )
    }

    var maxHeatmapCell = 0
    val heatmapRows = (0 until 7).map { rowIdx ->
      val rowHours = heatmap[rowIdx].toList()
      for (value in rowHours) {
        if (value > maxHeatmapCell) maxHeatmapCell = value
      }
      mapOf(
        "weekdayIndex" to rowIdx,
        "weekdayLabel" to WEEKDAY_LABELS[rowIdx],
        "weekdayFullLabel" to WEEKDAY_FULL_LABELS[rowIdx],
        "hours" to rowHours
      )
    }

    val peakHours = (0 until 24)
      .filter { hourlyTotals[it] > 0 }
      .sortedWith(compareByDescending<Int> { hourlyTotals[it] }.thenBy { it })
      .map { hour ->
        mapOf(
          "hour" to hour,
          "label" to formatHourRange(hour),
          "shortLabel" to formatCompactHour(hour),
          "count" to hourlyTotals[hour],
          "sharePercent" to percent(hourlyTotals[hour], validCount)
        )
      }

    val top3List = sortedApps.take(3)
    val top3Count = top3List.sumOf { it.count }

    // Quietest Day: require at least 2 tracked calendar days inside range so days prior
    // to app installation / tracking are never falsely reported as 0.
    val trackedFloorMs = oldestRecordTimestamp?.let { startOfDayCalendar(it, timeZone).timeInMillis }
    val eligibleDays = if (trackedFloorMs == null || validCount == 0) {
      emptyList()
    } else {
      dayBuckets.filter { it.dayStart >= trackedFloorMs }
    }

    val quietestDayMap: Map<String, Any?>?
    val quietestDayReason: String?
    if (validCount == 0) {
      quietestDayMap = null
      quietestDayReason = "No notifications in selected period."
    } else if (eligibleDays.size < 2) {
      quietestDayMap = null
      quietestDayReason = "Need at least 2 tracked days in this range."
    } else {
      val minDay = eligibleDays.minWithOrNull(
        compareBy<DayBucket> { it.count }.thenBy { it.dayStart }
      )
      quietestDayMap = minDay?.let {
        mapOf(
          "dateLabel" to fullDateFormat.format(Date(it.dayStart)),
          "fromTimestamp" to it.dayStart.toDouble(),
          "toTimestamp" to it.dayEnd.toDouble(),
          "count" to it.count
        )
      }
      quietestDayReason = null
    }

    // Previous Period Comparison: only show % change if tracking covered Day 1 of previous period.
    val prevFirstDayEndMs = startOfDayCalendar(previousFromMs, timeZone).apply {
      add(Calendar.DAY_OF_YEAR, 1)
    }.timeInMillis - 1L
    val hasSufficientPreviousHistory =
      oldestRecordTimestamp != null && oldestRecordTimestamp <= prevFirstDayEndMs
    val previousReason = when {
      oldestRecordTimestamp == null -> "No historical archive yet."
      !hasSufficientPreviousHistory -> {
        val sinceLabel = dayFormat.format(Date(oldestRecordTimestamp))
        "Archive starts on $sinceLabel; previous period is incomplete."
      }
      else -> null
    }
    val deltaCount = if (hasSufficientPreviousHistory) validCount - previousTotal else null
    val percentChange = if (hasSufficientPreviousHistory && previousTotal > 0) {
      round1(((validCount - previousTotal).toDouble() / previousTotal.toDouble()) * 100.0)
    } else {
      null
    }

    val dailyAverage = round1(validCount.toDouble() / calendarDaysInRange.toDouble())
    val previousDailyAverage = if (hasSufficientPreviousHistory) {
      round1(previousTotal.toDouble() / calendarDaysInRange.toDouble())
    } else {
      null
    }

    return mapOf(
      "totalNotifications" to validCount,
      "lifecycleEventCount" to lifecycleEventCount,
      "calendarDaysInRange" to calendarDaysInRange,
      "dailyAverage" to dailyAverage,
      "granularity" to if (useHourlySeries) "hour" else "day",
      "fromTimestamp" to startDayCal.timeInMillis.toDouble(),
      "toTimestamp" to safeToMs.toDouble(),
      "series" to series,
      "appBreakdown" to appBreakdown,
      "heatmap" to mapOf(
        "rows" to heatmapRows,
        "maxCellCount" to maxHeatmapCell
      ),
      "weekdayVsWeekend" to mapOf(
        "weekdayCount" to weekdayCount,
        "weekendCount" to weekendCount,
        "weekdayDays" to weekdayDays,
        "weekendDays" to weekendDays,
        "weekdayDailyAverage" to if (weekdayDays > 0) round1(weekdayCount.toDouble() / weekdayDays) else 0.0,
        "weekendDailyAverage" to if (weekendDays > 0) round1(weekendCount.toDouble() / weekendDays) else 0.0,
        "weekdaySharePercent" to percent(weekdayCount, validCount),
        "weekendSharePercent" to percent(weekendCount, validCount)
      ),
      "peakHours" to peakHours,
      "topAppsConcentration" to mapOf(
        "top3Count" to top3Count,
        "totalCount" to validCount,
        "sharePercent" to percent(top3Count, validCount),
        "uniqueAppCount" to sortedApps.size
      ),
      "quietestDay" to quietestDayMap,
      "quietestDayReason" to quietestDayReason,
      "previousPeriod" to mapOf(
        "hasSufficientHistory" to hasSufficientPreviousHistory,
        "reason" to previousReason,
        "previousTotal" to if (hasSufficientPreviousHistory) previousTotal else null,
        "previousDailyAverage" to previousDailyAverage,
        "deltaCount" to deltaCount,
        "percentChange" to percentChange,
        "fromTimestamp" to previousFromMs.toDouble(),
        "toTimestamp" to previousToMs.toDouble()
      ),
      "typeBreakdown" to mapOf(
        "regularCount" to regularCount,
        "silentCount" to silentCount,
        "ongoingCount" to ongoingCount,
        "silentAndOngoingOverlapCount" to silentOngoingOverlapCount,
        "totalCount" to validCount
      )
    )
  }

  private fun buildHourBuckets(
    startMs: Long,
    endDayCal: Calendar,
    timeZone: TimeZone
  ): List<HourBucket> {
    val endLimitCal = (endDayCal.clone() as Calendar).apply {
      set(Calendar.HOUR_OF_DAY, 23)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
    val cursor = Calendar.getInstance(timeZone).apply {
      timeInMillis = startMs
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
    val buckets = mutableListOf<HourBucket>()
    var guard = 0
    while (cursor.timeInMillis <= endLimitCal.timeInMillis && guard < 72) {
      val hourStart = cursor.timeInMillis
      val next = (cursor.clone() as Calendar).apply { add(Calendar.HOUR_OF_DAY, 1) }
      buckets.add(HourBucket(hourStart = hourStart, hourEnd = next.timeInMillis - 1L))
      cursor.timeInMillis = next.timeInMillis
      guard += 1
    }
    return buckets
  }

  private fun startOfDayCalendar(timestampMs: Long, timeZone: TimeZone): Calendar {
    return Calendar.getInstance(timeZone).apply {
      timeInMillis = timestampMs
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
  }

  private fun formatHourRange(hour: Int): String {
    return "${formatCompactHour(hour)} – ${formatCompactHour((hour + 1) % 24)}"
  }

  private fun formatCompactHour(hour: Int): String {
    val h = ((hour % 24) + 24) % 24
    return when {
      h == 0 -> "12 AM"
      h < 12 -> "$h AM"
      h == 12 -> "12 PM"
      else -> "${h - 12} PM"
    }
  }

  private fun percent(part: Int, total: Int): Double {
    if (total <= 0) return 0.0
    return round1((part.toDouble() / total.toDouble()) * 100.0)
  }

  private fun round1(value: Double): Double {
    return round(value * 10.0) / 10.0
  }

  private data class DayBucket(
    val dayStart: Long,
    val dayEnd: Long,
    var count: Int = 0
  )

  private data class HourBucket(
    val hourStart: Long,
    val hourEnd: Long,
    var count: Int = 0
  )

  private data class MutableAppCount(
    val packageName: String,
    val appName: String,
    var count: Int
  )
}


import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppIconBadge } from '@/components/AppIconBadge';
import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import {
  AnalyticsAppEntry,
  AnalyticsHeatmapRow,
  AnalyticsSeriesPoint,
} from '@/types/notification';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(29, 78, 216, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* ============================================================================
 * 1. Notification Volume Over Time (Interactive Area + Line Chart)
 * ============================================================================ */

interface NotificationVolumeChartProps {
  series: AnalyticsSeriesPoint[];
  granularity: 'hour' | 'day';
  onInspectBucket: (point: AnalyticsSeriesPoint) => void;
}

export function NotificationVolumeChart({
  series,
  granularity,
  onInspectBucket,
}: NotificationVolumeChartProps) {
  const { colors } = useAppTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const safeSelectedIdx =
    selectedIndex !== null && selectedIndex < series.length ? selectedIndex : null;
  const selectedPoint = safeSelectedIdx !== null ? series[safeSelectedIdx] : null;

  const totalInSeries = useMemo(
    () => series.reduce((sum, item) => sum + item.count, 0),
    [series],
  );
  const maxCount = useMemo(
    () => series.reduce((mx, item) => Math.max(mx, item.count), 0),
    [series],
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    setContainerWidth(event.nativeEvent.layout.width);
  };

  if (series.length === 0 || totalInSeries === 0) {
    return (
      <View
        style={[
          styles.emptyChartBox,
          { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        ]}>
        <Ionicons name="analytics-outline" size={24} color={colors.textMuted} />
        <Text style={[Typography.bodyMedium, { color: colors.textPrimary, marginTop: 6 }]}>
          No notification activity in this period
        </Text>
        <Text
          style={[
            Typography.caption,
            { color: colors.textMuted, textAlign: 'center', marginTop: 2 },
          ]}>
          Try widening your date range or clearing active app filters.
        </Text>
      </View>
    );
  }

  const plotHeight = 148;
  const topPad = 14;
  const usableHeight = plotHeight - topPad;
  const minStepWidth = series.length > 32 ? 18 : 12;
  const yAxisWidth = 34;
  const availablePlotW = Math.max(220, containerWidth - yAxisWidth);
  const plotWidth = Math.max(availablePlotW, series.length * minStepWidth);
  const stepX = series.length > 1 ? plotWidth / series.length : plotWidth;
  const safeMax = Math.max(1, maxCount);

  const points = series.map((item, idx) => {
    const x = series.length === 1 ? plotWidth / 2 : idx * stepX + stepX / 2;
    const ratio = item.count / safeMax;
    const y = topPad + usableHeight * (1 - ratio);
    return { x, y, item, idx };
  });

  const labelStep = Math.max(1, Math.ceil(series.length / (plotWidth > availablePlotW ? 12 : 6)));

  return (
    <View onLayout={handleLayout}>
      {selectedPoint ? (
        <View
          style={[
            styles.tooltipCard,
            { backgroundColor: colors.accentSoft, borderColor: colors.border },
          ]}>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {selectedPoint.label}
            </Text>
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
              {selectedPoint.count.toLocaleString()}{' '}
              {selectedPoint.count === 1 ? 'notification' : 'notifications'}
            </Text>
          </View>
          <Pressable
            onPress={() => onInspectBucket(selectedPoint)}
            style={[styles.tooltipBtn, { backgroundColor: colors.accent }]}>
            <Text style={[Typography.caption, { color: colors.accentText, fontWeight: '600' }]}>
              View History
            </Text>
          </Pressable>
        </View>
      ) : (
        <Text style={[Typography.caption, { color: colors.textMuted, marginBottom: Spacing.xs }]}>
          Tap any point ({granularity === 'hour' ? 'hourly' : 'daily'}) to inspect count & open history
        </Text>
      )}

      <View style={styles.chartOuterRow}>
        {/* Fixed Y-axis ticks */}
        <View style={[styles.yAxisColumn, { width: yAxisWidth, height: plotHeight }]}>
          <Text style={[styles.axisTick, { color: colors.textMuted }]}>{safeMax}</Text>
          <Text style={[styles.axisTick, { color: colors.textMuted }]}>
            {Math.round(safeMax / 2)}
          </Text>
          <Text style={[styles.axisTick, { color: colors.textMuted }]}>0</Text>
        </View>

        <ScrollView
          horizontal={plotWidth > availablePlotW + 4}
          showsHorizontalScrollIndicator={false}
          style={{ flex: 1 }}>
          <View style={{ width: plotWidth }}>
            <View style={{ width: plotWidth, height: plotHeight, position: 'relative' }}>
              {/* Horizontal gridlines */}
              <View
                style={[
                  styles.gridLine,
                  { top: topPad, borderColor: colors.border },
                ]}
              />
              <View
                style={[
                  styles.gridLine,
                  { top: topPad + usableHeight / 2, borderColor: colors.border },
                ]}
              />
              <View
                style={[
                  styles.gridLine,
                  { top: plotHeight - 1, borderColor: colors.borderStrong },
                ]}
              />

              {/* Area fill bars */}
              {points.map((pt) => {
                const barHeight = Math.max(0, plotHeight - pt.y);
                const colWidth = Math.max(4, stepX - 4);
                const isSelected = safeSelectedIdx === pt.idx;
                return (
                  <View
                    key={`area-${pt.idx}`}
                    style={{
                      position: 'absolute',
                      left: pt.x - colWidth / 2,
                      top: pt.y,
                      width: colWidth,
                      height: barHeight,
                      backgroundColor: isSelected
                        ? hexToRgba(colors.accent, 0.34)
                        : hexToRgba(colors.accent, 0.16),
                      borderTopLeftRadius: 3,
                      borderTopRightRadius: 3,
                    }}
                  />
                );
              })}

              {/* Line segments connecting adjacent points */}
              {points.slice(0, -1).map((pt, idx) => {
                const next = points[idx + 1];
                const dx = next.x - pt.x;
                const dy = next.y - pt.y;
                const length = Math.hypot(dx, dy);
                const angle = Math.atan2(dy, dx);
                const midX = (pt.x + next.x) / 2;
                const midY = (pt.y + next.y) / 2;
                return (
                  <View
                    key={`seg-${idx}`}
                    style={{
                      position: 'absolute',
                      left: midX - length / 2,
                      top: midY - 1.25,
                      width: length,
                      height: 2.5,
                      backgroundColor: colors.accent,
                      transform: [{ rotate: `${angle}rad` }],
                    }}
                  />
                );
              })}

              {/* Interactive touch columns & dots */}
              {points.map((pt) => {
                const isSelected = safeSelectedIdx === pt.idx;
                const showDot = isSelected || pt.item.count > 0 || series.length <= 16;
                return (
                  <Pressable
                    key={`touch-${pt.idx}`}
                    onPress={() =>
                      setSelectedIndex((prev) => (prev === pt.idx ? null : pt.idx))
                    }
                    style={{
                      position: 'absolute',
                      left: pt.idx * stepX,
                      top: 0,
                      width: stepX,
                      height: plotHeight,
                      alignItems: 'center',
                    }}>
                    {isSelected ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 0,
                          bottom: 0,
                          width: 1,
                          backgroundColor: colors.accent,
                          opacity: 0.45,
                        }}
                      />
                    ) : null}
                    {showDot ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: pt.y - (isSelected ? 5 : 3),
                          width: isSelected ? 10 : 6,
                          height: isSelected ? 10 : 6,
                          borderRadius: 99,
                          backgroundColor: isSelected ? colors.surface : colors.accent,
                          borderWidth: isSelected ? 2.5 : 0,
                          borderColor: colors.accent,
                        }}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            {/* X-Axis Labels */}
            <View style={{ width: plotWidth, height: 22, position: 'relative', marginTop: 4 }}>
              {points.map((pt) => {
                const showLabel =
                  pt.idx === 0 ||
                  pt.idx === points.length - 1 ||
                  pt.idx % labelStep === 0;
                if (!showLabel) return null;
                return (
                  <Text
                    key={`xl-${pt.idx}`}
                    numberOfLines={1}
                    style={[
                      styles.xAxisLabel,
                      {
                        color:
                          safeSelectedIdx === pt.idx
                            ? colors.accent
                            : colors.textMuted,
                        left: Math.max(0, Math.min(plotWidth - 42, pt.x - 21)),
                      },
                    ]}>
                    {pt.item.shortLabel}
                  </Text>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

/* ============================================================================
 * 2. App-Wise Breakdown (Interactive Horizontal Bar Chart + "Others" rollup)
 * ============================================================================ */

interface AppBreakdownChartProps {
  apps: AnalyticsAppEntry[];
  selectedPackages: string[];
  iconsByPackage: Record<string, string | null>;
  onSelectApp: (packageName: string) => void;
}

const MAX_DEFAULT_APP_BARS = 6;

export function AppBreakdownChart({
  apps,
  selectedPackages,
  iconsByPackage,
  onSelectApp,
}: AppBreakdownChartProps) {
  const { colors } = useAppTheme();
  const [showAll, setShowAll] = useState(false);

  if (apps.length === 0) {
    return (
      <View
        style={[
          styles.emptyChartBox,
          { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        ]}>
        <Text style={[Typography.caption, { color: colors.textMuted }]}>
          No application activity recorded for the selected filters.
        </Text>
      </View>
    );
  }

  const maxCount = Math.max(1, apps[0]?.count ?? 1);
  const topApps = showAll ? apps : apps.slice(0, MAX_DEFAULT_APP_BARS);
  const remainingApps = showAll ? [] : apps.slice(MAX_DEFAULT_APP_BARS);
  const othersCount = remainingApps.reduce((sum, app) => sum + app.count, 0);
  const othersShare = remainingApps.reduce((sum, app) => sum + app.sharePercent, 0);
  const selectedSet = new Set(selectedPackages);

  return (
    <View style={{ gap: Spacing.xs }}>
      {topApps.map((item) => {
        const ratio = Math.max(0.04, item.count / maxCount);
        const isSelected = selectedSet.has(item.packageName);
        return (
          <Pressable
            key={item.packageName}
            onPress={() => onSelectApp(item.packageName)}
            style={({ pressed }) => [
              styles.appBarRow,
              {
                backgroundColor: isSelected ? colors.accentSoft : colors.surface,
                borderColor: isSelected ? colors.accent : colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <View style={styles.appBarTopRow}>
              <AppIconBadge
                packageName={item.packageName}
                appName={item.appName}
                iconUri={iconsByPackage[item.packageName]}
                size={26}
              />
              <Text
                numberOfLines={1}
                style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]}>
                {item.appName}
                {!item.isInstalled ? ' (Removed)' : ''}
              </Text>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>
                {item.sharePercent.toFixed(1)}%
              </Text>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary, minWidth: 34, textAlign: 'right' }]}>
                {item.count.toLocaleString()}
              </Text>
            </View>
            <View style={[styles.barTrack, { backgroundColor: colors.surfaceMuted }]}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${Math.round(ratio * 100)}%`,
                    backgroundColor: colors.accent,
                  },
                ]}
              />
            </View>
          </Pressable>
        );
      })}

      {remainingApps.length > 0 ? (
        <Pressable
          onPress={() => setShowAll(true)}
          style={[
            styles.appBarRow,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}>
          <View style={styles.appBarTopRow}>
            <View style={[styles.othersBadge, { backgroundColor: colors.surface }]}>
              <Ionicons name="apps-outline" size={14} color={colors.textSecondary} />
            </View>
            <Text style={[Typography.bodyMedium, { color: colors.textSecondary, flex: 1 }]}>
              Others ({remainingApps.length} {remainingApps.length === 1 ? 'app' : 'apps'})
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              {othersShare.toFixed(1)}%
            </Text>
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary, minWidth: 34, textAlign: 'right' }]}>
              {othersCount.toLocaleString()}
            </Text>
          </View>
          <View style={[styles.barTrack, { backgroundColor: colors.surface }]}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${Math.max(4, Math.round((othersCount / maxCount) * 100))}%`,
                  backgroundColor: colors.textMuted,
                },
              ]}
            />
          </View>
        </Pressable>
      ) : null}

      {apps.length > MAX_DEFAULT_APP_BARS ? (
        <Pressable onPress={() => setShowAll((prev) => !prev)} style={styles.expandToggle}>
          <Text style={[Typography.caption, { color: colors.accent, fontWeight: '600' }]}>
            {showAll
              ? 'Collapse into Top 6 + Others'
              : `Show all ${apps.length} individual apps`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ============================================================================
 * 3. Weekday x Hour Activity Heatmap (7 x 24 Interactive Matrix)
 * ============================================================================ */

interface ActivityHeatmapChartProps {
  rows: AnalyticsHeatmapRow[];
  maxCellCount: number;
  onInspectCell: (weekdayIndex: number, weekdayFullLabel: string, hour: number) => void;
}

const HOUR_HEADER_TICKS = [0, 6, 12, 18, 23];

function formatHourSlot(hour: number): string {
  const formatSingle = (h: number) => {
    const normalized = ((h % 24) + 24) % 24;
    if (normalized === 0) return '12 AM';
    if (normalized < 12) return `${normalized} AM`;
    if (normalized === 12) return '12 PM';
    return `${normalized - 12} PM`;
  };
  return `${formatSingle(hour)} – ${formatSingle(hour + 1)}`;
}

export function ActivityHeatmapChart({
  rows,
  maxCellCount,
  onInspectCell,
}: ActivityHeatmapChartProps) {
  const { colors } = useAppTheme();
  const [selectedCell, setSelectedCell] = useState<{
    weekdayIndex: number;
    weekdayFullLabel: string;
    hour: number;
    count: number;
  } | null>(null);

  const cellColor = (value: number): string => {
    if (value <= 0 || maxCellCount <= 0) return colors.surfaceMuted;
    const ratio = value / maxCellCount;
    if (ratio <= 0.25) return hexToRgba(colors.accent, 0.24);
    if (ratio <= 0.5) return hexToRgba(colors.accent, 0.48);
    if (ratio <= 0.75) return hexToRgba(colors.accent, 0.72);
    return hexToRgba(colors.accent, 0.96);
  };

  if (rows.length === 0 || maxCellCount === 0) {
    return (
      <View
        style={[
          styles.emptyChartBox,
          { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        ]}>
        <Text style={[Typography.caption, { color: colors.textMuted }]}>
          No timestamped activity to render the weekly heatmap.
        </Text>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.heatmapHourRow}>
        <View style={{ width: 32 }} />
        <View style={styles.heatmapHourTicks}>
          {HOUR_HEADER_TICKS.map((h) => (
            <Text key={h} style={[styles.heatmapAxisText, { color: colors.textMuted }]}>
              {h === 0 ? '12a' : h === 6 ? '6a' : h === 12 ? '12p' : h === 18 ? '6p' : '11p'}
            </Text>
          ))}
        </View>
      </View>

      <View style={{ gap: 4 }}>
        {rows.map((row) => (
          <View key={row.weekdayIndex} style={styles.heatmapRow}>
            <Text style={[styles.heatmapDayLabel, { color: colors.textSecondary }]}>
              {row.weekdayLabel}
            </Text>
            <View style={styles.heatmapCells}>
              {row.hours.map((count, hour) => {
                const isSelected =
                  selectedCell?.weekdayIndex === row.weekdayIndex &&
                  selectedCell?.hour === hour;
                return (
                  <Pressable
                    key={`${row.weekdayIndex}-${hour}`}
                    onPress={() =>
                      setSelectedCell({
                        weekdayIndex: row.weekdayIndex,
                        weekdayFullLabel: row.weekdayFullLabel,
                        hour,
                        count,
                      })
                    }
                    accessibilityLabel={`${row.weekdayFullLabel} ${formatHourSlot(hour)}: ${count}`}
                    style={[
                      styles.heatmapCell,
                      {
                        backgroundColor: cellColor(count),
                        borderWidth: isSelected ? 1.5 : 0,
                        borderColor: isSelected ? colors.textPrimary : 'transparent',
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>
        ))}
      </View>

      <View style={styles.heatmapLegendRow}>
        <Text style={[Typography.caption, { color: colors.textMuted, fontSize: 11 }]}>
          Low
        </Text>
        <View style={styles.legendSwatches}>
          {[0, 0.24, 0.48, 0.72, 0.96].map((alpha, idx) => (
            <View
              key={idx}
              style={[
                styles.legendBox,
                {
                  backgroundColor:
                    alpha === 0 ? colors.surfaceMuted : hexToRgba(colors.accent, alpha),
                },
              ]}
            />
          ))}
        </View>
        <Text style={[Typography.caption, { color: colors.textMuted, fontSize: 11 }]}>
          High
        </Text>
      </View>

      {selectedCell ? (
        <View
          style={[
            styles.tooltipCard,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.border,
              marginTop: Spacing.sm,
              marginBottom: 0,
            },
          ]}>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {selectedCell.weekdayFullLabel} • {formatHourSlot(selectedCell.hour)}
            </Text>
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
              {selectedCell.count.toLocaleString()}{' '}
              {selectedCell.count === 1 ? 'notification' : 'notifications'}
            </Text>
          </View>
          {selectedCell.count > 0 ? (
            <Pressable
              onPress={() =>
                onInspectCell(
                  selectedCell.weekdayIndex,
                  selectedCell.weekdayFullLabel,
                  selectedCell.hour,
                )
              }
              style={[styles.tooltipBtn, { backgroundColor: colors.accent }]}>
              <Text style={[Typography.caption, { color: colors.accentText, fontWeight: '600' }]}>
                Open History
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyChartBox: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipCard: {
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  tooltipBtn: {
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
  },
  chartOuterRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  yAxisColumn: {
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 0,
    paddingRight: 6,
    alignItems: 'flex-end',
  },
  axisTick: {
    fontSize: 10,
    fontWeight: '500',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  xAxisLabel: {
    position: 'absolute',
    width: 42,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '500',
  },
  appBarRow: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    gap: 8,
  },
  appBarTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  othersBadge: {
    width: 26,
    height: 26,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barTrack: {
    height: 6,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  expandToggle: {
    alignSelf: 'center',
    paddingVertical: 4,
  },
  heatmapHourRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  heatmapHourTicks: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heatmapAxisText: {
    fontSize: 10,
    fontWeight: '500',
  },
  heatmapRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heatmapDayLabel: {
    width: 32,
    fontSize: 11,
    fontWeight: '600',
  },
  heatmapCells: {
    flex: 1,
    flexDirection: 'row',
    gap: 2,
  },
  heatmapCell: {
    flex: 1,
    height: 18,
    borderRadius: 3,
  },
  heatmapLegendRow: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  legendSwatches: {
    flexDirection: 'row',
    gap: 3,
  },
  legendBox: {
    width: 12,
    height: 12,
    borderRadius: 2,
  },
});


import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { endOfDayMs, startOfDayMs } from '@/utils/date';

interface CustomDateRangeModalProps {
  visible: boolean;
  initialFromMs: number | null;
  initialToMs: number | null;
  onApply: (fromMs: number | null, toMs: number | null) => void;
  onClose: () => void;
}

const WEEKDAY_HEADERS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function toCalendarGrid(year: number, month: number): (Date | null)[] {
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(new Date(year, month, d));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

function formatDayChip(ms: number | null): string {
  if (!ms) return 'Not set';
  return new Date(ms).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function CustomDateRangeModal({
  visible,
  initialFromMs,
  initialToMs,
  onApply,
  onClose,
}: CustomDateRangeModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible ? (
        <CustomDateRangeSheet
          initialFromMs={initialFromMs}
          initialToMs={initialToMs}
          onApply={onApply}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function CustomDateRangeSheet({
  initialFromMs,
  initialToMs,
  onApply,
  onClose,
}: Omit<CustomDateRangeModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const [mountNowMs] = useState(() => Date.now());
  const [draftFromMs, setDraftFromMs] = useState<number | null>(() =>
    initialFromMs != null ? startOfDayMs(initialFromMs) : null,
  );
  const [draftToMs, setDraftToMs] = useState<number | null>(() =>
    initialToMs != null ? endOfDayMs(initialToMs) : null,
  );
  const [displayMonth, setDisplayMonth] = useState(() => {
    const anchor = initialToMs ?? initialFromMs ?? mountNowMs;
    const d = new Date(anchor);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const todayEnd = endOfDayMs(mountNowMs);
  const todayStart = startOfDayMs(mountNowMs);

  const calendarCells = useMemo(
    () => toCalendarGrid(displayMonth.year, displayMonth.month),
    [displayMonth.year, displayMonth.month],
  );

  const monthTitle = useMemo(() => {
    return new Date(displayMonth.year, displayMonth.month, 1).toLocaleDateString([], {
      month: 'long',
      year: 'numeric',
    });
  }, [displayMonth.year, displayMonth.month]);

  const handleSelectDay = (date: Date) => {
    const dayStart = startOfDayMs(date.getTime());
    if (dayStart > todayEnd) return;

    if (draftFromMs == null || (draftFromMs != null && draftToMs != null)) {
      setDraftFromMs(dayStart);
      setDraftToMs(null);
      return;
    }

    if (dayStart < draftFromMs) {
      setDraftFromMs(dayStart);
      setDraftToMs(endOfDayMs(draftFromMs));
    } else {
      setDraftToMs(endOfDayMs(dayStart));
    }
  };

  const shiftMonth = (delta: number) => {
    setDisplayMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const canGoNextMonth = useMemo(() => {
    const now = new Date(mountNowMs);
    return (
      displayMonth.year < now.getFullYear() ||
      (displayMonth.year === now.getFullYear() && displayMonth.month < now.getMonth())
    );
  }, [displayMonth.year, displayMonth.month, mountNowMs]);

  const handleApply = () => {
    if (draftFromMs != null && draftToMs == null) {
      onApply(draftFromMs, endOfDayMs(draftFromMs));
    } else {
      onApply(draftFromMs, draftToMs);
    }
    onClose();
  };

  const effectiveToMs = draftToMs ?? (draftFromMs != null ? endOfDayMs(draftFromMs) : null);

  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
        ]}>
        <View style={styles.header}>
          <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
            Select Date Range
          </Text>
          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="close" size={18} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.selectedSummaryRow}>
          <View
            style={[
              styles.datePill,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}>
            <Text style={[Typography.label, { color: colors.textMuted, fontSize: 10 }]}>
              START
            </Text>
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
              {formatDayChip(draftFromMs)}
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={14} color={colors.textMuted} />
          <View
            style={[
              styles.datePill,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}>
            <Text style={[Typography.label, { color: colors.textMuted, fontSize: 10 }]}>
              END
            </Text>
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
              {formatDayChip(draftToMs ?? (draftFromMs != null ? draftFromMs : null))}
            </Text>
          </View>
        </View>

        <View style={styles.monthHeader}>
          <Pressable
            onPress={() => shiftMonth(-1)}
            hitSlop={8}
            style={[styles.navBtn, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="chevron-back" size={16} color={colors.textPrimary} />
          </Pressable>
          <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
            {monthTitle}
          </Text>
          <Pressable
            onPress={() => (canGoNextMonth ? shiftMonth(1) : undefined)}
            hitSlop={8}
            disabled={!canGoNextMonth}
            style={[
              styles.navBtn,
              {
                backgroundColor: colors.surfaceMuted,
                opacity: canGoNextMonth ? 1 : 0.35,
              },
            ]}>
            <Ionicons name="chevron-forward" size={16} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.weekdayRow}>
          {WEEKDAY_HEADERS.map((label) => (
            <Text
              key={label}
              style={[styles.weekdayCell, Typography.caption, { color: colors.textMuted }]}>
              {label}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {calendarCells.map((cell, index) => {
            if (!cell) {
              return <View key={`empty-${index}`} style={styles.dayCell} />;
            }

            const dayStart = startOfDayMs(cell.getTime());
            const dayEnd = endOfDayMs(cell.getTime());
            const isFuture = dayStart > todayEnd;
            const isToday = dayStart === todayStart;
            const isStart = draftFromMs != null && dayStart === draftFromMs;
            const isEnd =
              effectiveToMs != null && dayEnd === effectiveToMs && draftFromMs != null;
            const isEndpoint = isStart || isEnd;
            const isInRange =
              draftFromMs != null &&
              effectiveToMs != null &&
              dayStart >= draftFromMs &&
              dayEnd <= effectiveToMs;

            return (
              <Pressable
                key={dayStart}
                disabled={isFuture}
                onPress={() => handleSelectDay(cell)}
                style={[
                  styles.dayCell,
                  isInRange && !isEndpoint
                    ? { backgroundColor: colors.accentSoft }
                    : null,
                  isEndpoint
                    ? { backgroundColor: colors.accent }
                    : null,
                  isToday && !isEndpoint
                    ? { borderWidth: 1, borderColor: colors.accent }
                    : null,
                ]}>
                <Text
                  style={[
                    Typography.caption,
                    {
                      fontWeight: isEndpoint || isToday ? '700' : '500',
                      color: isEndpoint
                        ? colors.accentText
                        : isFuture
                          ? colors.textMuted
                          : colors.textPrimary,
                      opacity: isFuture ? 0.38 : 1,
                    },
                  ]}>
                  {cell.getDate()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={() => {
              setDraftFromMs(null);
              setDraftToMs(null);
            }}
            style={[
              styles.secondaryBtn,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>Clear</Text>
          </Pressable>
          <Pressable
            onPress={handleApply}
            style={[styles.primaryBtn, { backgroundColor: colors.accent }]}>
            <Text style={[Typography.bodyMedium, { color: colors.accentText }]}>
              Apply Range
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedSummaryRow: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  datePill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    gap: 2,
  },
  monthHeader: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayRow: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
  },
  weekdayCell: {
    width: '14.285%',
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 11,
  },
  grid: {
    marginTop: 6,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    height: 36,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 1,
  },
  actions: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  primaryBtn: {
    flex: 1,
    borderRadius: Radii.sm,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
});

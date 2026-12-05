import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { parseIsoDateInput } from '@/utils/date';

interface CustomDateRangeModalProps {
  visible: boolean;
  initialFromMs: number | null;
  initialToMs: number | null;
  onApply: (fromMs: number | null, toMs: number | null) => void;
  onClose: () => void;
}

function toIsoDateString(ms: number | null): string {
  if (!ms) return '';
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function CustomDateRangeModal({
  visible,
  initialFromMs,
  initialToMs,
  onApply,
  onClose,
}: CustomDateRangeModalProps) {
  const { colors } = useAppTheme();
  const [fromText, setFromText] = useState(() => toIsoDateString(initialFromMs));
  const [toText, setToText] = useState(() => toIsoDateString(initialToMs));
  const [error, setError] = useState<string | null>(null);

  const handleApply = () => {
    const parsedFrom = fromText.trim() ? parseIsoDateInput(fromText, false) : null;
    const parsedTo = toText.trim() ? parseIsoDateInput(toText, true) : null;

    if (fromText.trim() && parsedFrom === null) {
      setError('Start date must use YYYY-MM-DD format.');
      return;
    }
    if (toText.trim() && parsedTo === null) {
      setError('End date must use YYYY-MM-DD format.');
      return;
    }
    if (parsedFrom !== null && parsedTo !== null && parsedFrom > parsedTo) {
      setError('Start date cannot be after end date.');
      return;
    }

    setError(null);
    onApply(parsedFrom, parsedTo);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}>
          <View style={styles.header}>
            <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
              Custom Date Range
            </Text>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}>
              <Ionicons name="close" size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 4 }]}>
            Enter optional start and/or end dates in YYYY-MM-DD format.
          </Text>

          <View style={styles.field}>
            <Text style={[Typography.label, { color: colors.textSecondary }]}>
              FROM DATE
            </Text>
            <TextInput
              value={fromText}
              onChangeText={setFromText}
              placeholder="e.g. 2026-11-28"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={[
                Typography.body,
                styles.input,
                {
                  color: colors.textPrimary,
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[Typography.label, { color: colors.textSecondary }]}>
              TO DATE
            </Text>
            <TextInput
              value={toText}
              onChangeText={setToText}
              placeholder="e.g. 2026-12-05"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={[
                Typography.body,
                styles.input,
                {
                  color: colors.textPrimary,
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            />
          </View>

          {error ? (
            <Text style={[Typography.caption, { color: colors.danger, marginTop: Spacing.xs }]}>
              {error}
            </Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              onPress={() => {
                setFromText('');
                setToText('');
                setError(null);
              }}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
                Clear
              </Text>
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
    </Modal>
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
  field: {
    marginTop: Spacing.md,
    gap: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    height: 42,
  },
  actions: {
    marginTop: Spacing.lg,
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


import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';

interface MetricTileProps {
  label: string;
  value: number | null;
  caption?: string;
}

export function MetricTile({ label, value, caption }: MetricTileProps) {
  const { colors } = useAppTheme();
  const isEmpty = value === null;

  return (
    <View
      style={[
        styles.tile,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}>
      <Text
        numberOfLines={1}
        style={[Typography.caption, { color: colors.textSecondary, fontWeight: '500' }]}>
        {label}
      </Text>
      <Text
        style={[
          Typography.metricValue,
          {
            color: isEmpty ? colors.textMuted : colors.textPrimary,
            marginTop: Spacing.xxs,
          },
        ]}>
        {isEmpty ? '—' : value.toLocaleString()}
      </Text>
      {caption ? (
        <Text
          numberOfLines={1}
          style={[Typography.caption, { color: colors.textMuted, marginTop: 2, fontSize: 11 }]}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    minWidth: 96,
  },
});

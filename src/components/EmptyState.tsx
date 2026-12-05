import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}>
      <Ionicons name="archive-outline" size={28} color={colors.textMuted} />
      <Text style={[Typography.cardTitle, { color: colors.textPrimary, marginTop: Spacing.sm }]}>
        {title}
      </Text>
      <Text
        style={[
          Typography.body,
          { color: colors.textSecondary, textAlign: 'center', marginTop: Spacing.xxs },
        ]}>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={[
            styles.button,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}>
          <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  button: {
    marginTop: Spacing.md,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
});


import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { FeatureAvailability } from '@/types/notification';

interface SettingRowProps {
  iconName: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  availability?: FeatureAvailability;
  availabilityLabel?: string;
  onPress?: () => void;
  showDivider?: boolean;
  tone?: 'default' | 'danger';
}

export function SettingRow({
  iconName,
  title,
  subtitle,
  availabilityLabel,
  onPress,
  showDivider = false,
  tone = 'default',
}: SettingRowProps) {
  const { colors } = useAppTheme();
  const isDanger = tone === 'danger';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.row,
        showDivider && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.border,
        },
        { opacity: pressed && onPress ? 0.75 : 1 },
      ]}>
      <View
        style={[
          styles.iconBox,
          { backgroundColor: isDanger ? colors.dangerSoft : colors.surfaceMuted },
        ]}>
        <Ionicons
          name={iconName}
          size={18}
          color={isDanger ? colors.danger : colors.textPrimary}
        />
      </View>

      <View style={styles.textWrap}>
        <View style={styles.topLine}>
          <Text
            style={[
              Typography.cardTitle,
              { color: isDanger ? colors.danger : colors.textPrimary, flex: 1 },
            ]}>
            {title}
          </Text>
          {availabilityLabel ? (
            <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
              <Text
                style={[
                  Typography.caption,
                  { color: colors.accent, fontSize: 11, fontWeight: '600' },
                ]}>
                {availabilityLabel}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 3 }]}>
          {subtitle}
        </Text>
      </View>

      {onPress ? (
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  badge: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: Radii.sm,
  },
});

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { NotificationListenerStatus } from '@/types/notification';

interface PermissionStatusCardProps {
  status: NotificationListenerStatus;
  onPressAction?: () => void;
  compact?: boolean;
}

export function PermissionStatusCard({
  status,
  onPressAction,
  compact = false,
}: PermissionStatusCardProps) {
  const { colors } = useAppTheme();

  const isFullyActive = status.state === 'granted';
  const isWaitingBind = status.state === 'granted_waiting_bind';

  const badgeBg = isFullyActive
    ? colors.successSoft
    : isWaitingBind
      ? colors.accentSoft
      : colors.warningSoft;
  const badgeColor = isFullyActive
    ? colors.success
    : isWaitingBind
      ? colors.accent
      : colors.warning;
  const iconName = isFullyActive ? 'shield-checkmark-outline' : 'shield-outline';
  const pillText = isFullyActive
    ? 'Connected'
    : isWaitingBind
      ? 'Awaiting Bind'
      : status.hasNotificationAccess
        ? 'Granted'
        : 'Not Granted';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}>
      <View style={styles.topRow}>
        <View style={[styles.iconWrap, { backgroundColor: badgeBg }]}>
          <Ionicons name={iconName} size={20} color={badgeColor} />
        </View>

        <View style={styles.titleBlock}>
          <View style={styles.titleLine}>
            <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
              Notification Access
            </Text>
            <View style={[styles.pill, { backgroundColor: badgeBg }]}>
              <View style={[styles.dot, { backgroundColor: badgeColor }]} />
              <Text style={[Typography.caption, { color: badgeColor, fontWeight: '600' }]}>
                {pillText}
              </Text>
            </View>
          </View>
          <Text
            style={[
              Typography.caption,
              { color: colors.textMuted, marginTop: 2, fontWeight: '500' },
            ]}>
            {status.statusLabel}
          </Text>
        </View>
      </View>

      {!compact && (
        <Text
          style={[
            Typography.body,
            { color: colors.textSecondary, marginTop: Spacing.sm },
          ]}>
          {status.statusDescription}
        </Text>
      )}

      {onPressAction && (
        <Pressable
          onPress={onPressAction}
          style={({ pressed }) => [
            styles.actionButton,
            {
              backgroundColor:
                status.state === 'denied' ? colors.accent : colors.surfaceMuted,
              borderColor: status.state === 'denied' ? colors.accent : colors.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}>
          <Ionicons
            name="settings-outline"
            size={16}
            color={status.state === 'denied' ? colors.accentText : colors.textPrimary}
          />
          <Text
            style={[
              Typography.bodyMedium,
              {
                color:
                  status.state === 'denied' ? colors.accentText : colors.textPrimary,
              },
            ]}>
            {status.isNativeModuleLinked
              ? 'Open Android Notification Settings'
              : 'Requires Android Dev Build'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  actionButton: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
});

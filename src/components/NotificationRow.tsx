import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIconBadge } from '@/components/AppIconBadge';
import { useAppTheme } from '@/hooks/useAppTheme';
import { usePrivacySettings } from '@/hooks/usePrivacySettings';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { NotificationRecord } from '@/types/notification';
import { formatNotificationTime } from '@/utils/date';
import { getDisplayNotificationContent } from '@/utils/redaction';
import { formatRemovalReason } from '@/utils/removalReason';

interface NotificationRowProps {
  item: NotificationRecord;
  iconUri?: string | null;
  appRedactPreviews?: boolean;
  onPress?: (item: NotificationRecord) => void;
}

export function NotificationRow({
  item,
  iconUri,
  appRedactPreviews = false,
  onPress,
}: NotificationRowProps) {
  const { colors } = useAppTheme();
  const { privacySettings } = usePrivacySettings();

  const display = getDisplayNotificationContent(item, {
    redactOtpInUi: privacySettings.redactOtpInUi,
    hideSensitivePreviews: privacySettings.hideSensitivePreviews,
    appRedactPreviews,
  });

  const isRemoved = item.latestEventType === 'REMOVED' || !item.isActive;
  const isUpdated = item.latestEventType === 'UPDATED';

  return (
    <Pressable
      onPress={onPress ? () => onPress(item) : undefined}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed && onPress ? 0.85 : 1,
        },
      ]}>
      <AppIconBadge
        packageName={item.packageName}
        appName={item.appName}
        iconUri={iconUri}
        size={40}
      />

      <View style={styles.content}>
        <View style={styles.headerRow}>
          <Text
            numberOfLines={1}
            style={[
              Typography.caption,
              { color: colors.textMuted, fontWeight: '600', flex: 1 },
            ]}>
            {item.appName}
            {item.sender && item.sender !== display.title ? ` • ${item.sender}` : ''}
          </Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            {formatNotificationTime(item.postedAt)}
          </Text>
        </View>

        <Text
          numberOfLines={1}
          style={[Typography.cardTitle, { color: colors.textPrimary, marginTop: 2 }]}>
          {display.title}
        </Text>

        <Text
          numberOfLines={2}
          style={[
            Typography.body,
            {
              color:
                display.body === '(No message body)' || display.isMasked
                  ? colors.textMuted
                  : colors.textSecondary,
              marginTop: 2,
            },
          ]}>
          {display.body}
        </Text>

        {(isRemoved || isUpdated || item.isOngoing || item.isSilent || display.maskLabel) && (
          <View style={styles.metaRow}>
            {isRemoved && (
              <View style={[styles.tag, { backgroundColor: colors.warningSoft }]}>
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.warning, fontSize: 11, fontWeight: '600' },
                  ]}>
                  {formatRemovalReason(item.latestRemovalReason)}
                </Text>
              </View>
            )}
            {isUpdated && (
              <View style={[styles.tag, { backgroundColor: colors.accentSoft }]}>
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.accent, fontSize: 11, fontWeight: '600' },
                  ]}>
                  Updated
                </Text>
              </View>
            )}
            {display.maskLabel && (
              <View style={[styles.tag, { backgroundColor: colors.surfaceMuted }]}>
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
                  ]}>
                  {display.maskLabel}
                </Text>
              </View>
            )}
            {item.isOngoing && (
              <View style={[styles.tag, { backgroundColor: colors.surfaceMuted }]}>
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
                  ]}>
                  Ongoing
                </Text>
              </View>
            )}
            {item.isSilent && (
              <View style={[styles.tag, { backgroundColor: colors.surfaceMuted }]}>
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
                  ]}>
                  Silent
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm + 2,
  },
  content: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: Spacing.xs,
    gap: Spacing.xs,
  },
  tag: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: Radii.sm,
  },
});

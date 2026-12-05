import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIconBadge } from '@/components/AppIconBadge';
import { NotificationRow } from '@/components/NotificationRow';
import { useAppTheme } from '@/hooks/useAppTheme';
import { usePrivacySettings } from '@/hooks/usePrivacySettings';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { NotificationRecord } from '@/types/notification';
import { formatNotificationTime } from '@/utils/date';
import { getDisplayNotificationContent } from '@/utils/redaction';

export interface AppNotificationGroup {
  packageName: string;
  appName: string;
  items: NotificationRecord[];
  leadTimestamp: number;
}

interface AppNotificationGroupCardProps {
  group: AppNotificationGroup;
  iconUri?: string | null;
  appRedactPreviews?: boolean;
  expanded: boolean;
  onToggleExpand: (packageName: string) => void;
  onPressNotification: (item: NotificationRecord) => void;
}

export function AppNotificationGroupCard({
  group,
  iconUri,
  appRedactPreviews = false,
  expanded,
  onToggleExpand,
  onPressNotification,
}: AppNotificationGroupCardProps) {
  const { colors } = useAppTheme();
  const { privacySettings } = usePrivacySettings();

  const latest = group.items[0];
  const latestDisplay = getDisplayNotificationContent(latest, {
    redactOtpInUi: privacySettings.redactOtpInUi,
    hideSensitivePreviews: privacySettings.hideSensitivePreviews,
    appRedactPreviews,
  });

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <Pressable
        onPress={() => onToggleExpand(group.packageName)}
        style={({ pressed }) => [
          styles.header,
          { opacity: pressed ? 0.8 : 1 },
        ]}>
        <AppIconBadge
          packageName={group.packageName}
          appName={group.appName}
          iconUri={iconUri}
          size={38}
        />

        <View style={styles.headerBody}>
          <View style={styles.topLine}>
            <Text
              numberOfLines={1}
              style={[Typography.cardTitle, { color: colors.textPrimary, flex: 1 }]}>
              {group.appName}
            </Text>
            <View style={[styles.countPill, { backgroundColor: colors.accentSoft }]}>
              <Text
                style={[
                  Typography.caption,
                  { color: colors.accent, fontWeight: '700', fontSize: 11 },
                ]}>
                {group.items.length}
              </Text>
            </View>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              {formatNotificationTime(group.leadTimestamp)}
            </Text>
            <Ionicons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.textMuted}
            />
          </View>

          {!expanded && (
            <Text
              numberOfLines={1}
              style={[
                Typography.caption,
                { color: colors.textSecondary, marginTop: 3 },
              ]}>
              {latestDisplay.isMasked
                ? latestDisplay.body
                : `${latestDisplay.title}: ${latestDisplay.body}`}
            </Text>
          )}
        </View>
      </Pressable>

      {expanded ? (
        <View
          style={[
            styles.dropdownList,
            {
              borderTopColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}>
          {group.items.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              iconUri={iconUri}
              appRedactPreviews={appRedactPreviews}
              onPress={onPressNotification}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: Radii.md,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm + 2,
  },
  headerBody: {
    flex: 1,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  countPill: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: Radii.pill,
  },
  dropdownList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: Spacing.xs,
    gap: Spacing.xs,
  },
});


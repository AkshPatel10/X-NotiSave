import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ScreenContainer } from '@/components/ScreenContainer';
import { SettingRow } from '@/components/SettingRow';
import { useAppTheme } from '@/hooks/useAppTheme';
import { notificationArchiveService } from '@/services/notificationArchiveService';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { StorageStats } from '@/types/notification';
import { formatBytes } from '@/utils/appPresentation';
import { formatFullTimestamp } from '@/utils/date';

const EMPTY_STATS: StorageStats = {
  databaseSizeBytes: 0,
  recordCount: 0,
  eventCount: 0,
  messageCount: 0,
  appCount: 0,
  includedAppCount: 0,
  representedAppCount: 0,
  oldestRecordTimestamp: null,
  availableDeviceBytes: 0,
  totalDeviceBytes: 0,
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export default function StorageManagementScreen() {
  const { colors } = useAppTheme();
  const [stats, setStats] = useState<StorageStats>(EMPTY_STATS);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isNativeLinked = notificationArchiveService.isNativeLinked();

  const reloadStats = useCallback(async () => {
    const next = await notificationArchiveService.getStorageStats();
    setStats(next);
  }, []);

  useEffect(() => {
    let active = true;
    void notificationArchiveService.getStorageStats().then((next) => {
      if (active) setStats(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await reloadStats();
    } finally {
      setIsRefreshing(false);
    }
  };

  const confirmDeleteOlderThan = (days: number) => {
    if (!isNativeLinked) return;
    const cutoff = Date.now() - days * ONE_DAY_MS;
    Alert.alert(
      `Delete Records Older Than ${days} Days`,
      `Permanently remove all archived notifications updated more than ${days} days ago?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const count =
              await notificationArchiveService.deleteNotificationsOlderThan(cutoff);
            await reloadStats();
            Alert.alert('Cleanup Complete', `Deleted ${count} archived notifications.`);
          },
        },
      ],
    );
  };

  const confirmClearAll = () => {
    if (!isNativeLinked) return;
    Alert.alert(
      'Clear Entire Archive',
      `Delete all ${stats.recordCount} archived notifications, ${stats.eventCount} events, and ${stats.messageCount} messages? Your app exclusion rules will remain intact.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Everything',
          style: 'destructive',
          onPress: async () => {
            const count = await notificationArchiveService.clearAllNotifications();
            await reloadStats();
            Alert.alert('Archive Cleared', `Removed ${count} notification records.`);
          },
        },
      ],
    );
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={[
            styles.backBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Ionicons name="arrow-back" size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.screenTitle, { color: colors.textPrimary, fontSize: 20 }]}>
            Storage Management
          </Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            Inspect encrypted SQLite usage and perform confirmed cleanups.
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.accent}
          />
        }>
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            ARCHIVE FOOTPRINT
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <StatRow label="Encrypted Database Size" value={formatBytes(stats.databaseSizeBytes)} />
            <StatRow label="Total Archived Notifications" value={stats.recordCount.toLocaleString()} />
            <StatRow label="Total Notification Events" value={stats.eventCount.toLocaleString()} />
            <StatRow label="Extracted Message Items" value={stats.messageCount.toLocaleString()} />
            <StatRow
              label="Applications Represented"
              value={stats.representedAppCount.toLocaleString()}
            />
            <StatRow
              label="Oldest Archived Record"
              value={
                stats.oldestRecordTimestamp
                  ? formatFullTimestamp(stats.oldestRecordTimestamp)
                  : 'None'
              }
            />
            <StatRow
              label="Available Device Storage"
              value={
                stats.availableDeviceBytes > 0
                  ? `${formatBytes(stats.availableDeviceBytes)} free`
                  : 'Unavailable'
              }
              isLast
            />
          </View>
        </View>

        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            CLEANUP ACTIONS
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <SettingRow
              iconName="save-outline"
              title="JSON Backup & Restore"
              subtitle="Export portable or encrypted JSON backups before clearing storage."
              availabilityLabel="Backup"
              onPress={() => router.push('/backup')}
              showDivider
            />
            <SettingRow
              iconName="apps-outline"
              title="Delete Records by Application"
              subtitle="Choose an application to remove its archived history."
              availabilityLabel="Manage"
              onPress={() => router.push('/apps')}
              showDivider
            />
            <SettingRow
              iconName="calendar-outline"
              title="Clear Older Than 30 Days"
              subtitle="Delete archived notifications last updated more than 30 days ago."
              onPress={() => confirmDeleteOlderThan(30)}
              showDivider
            />
            <SettingRow
              iconName="calendar-outline"
              title="Clear Older Than 7 Days"
              subtitle="Delete archived notifications last updated more than 7 days ago."
              onPress={() => confirmDeleteOlderThan(7)}
              showDivider
            />
            <SettingRow
              iconName="trash-outline"
              title="Clear Entire Archive"
              subtitle="Permanently delete every notification, message, and event record."
              tone="danger"
              onPress={confirmClearAll}
            />
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

function StatRow({
  label,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.statRow,
        !isLast && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.border,
        },
      ]}>
      <Text style={[Typography.body, { color: colors.textSecondary, flex: 1 }]}>
        {label}
      </Text>
      <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  sectionBlock: {
    marginTop: Spacing.md,
  },
  card: {
    marginTop: Spacing.xs,
    borderWidth: 1,
    borderRadius: Radii.md,
    overflow: 'hidden',
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
});


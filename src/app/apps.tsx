import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppIconBadge } from '@/components/AppIconBadge';
import { EmptyState } from '@/components/EmptyState';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useAppDialog } from '@/hooks/useAppDialog';
import { useAppIcons } from '@/hooks/useAppIcons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { notificationArchiveService } from '@/services/notificationArchiveService';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { MonitoredAppRecord } from '@/types/notification';

export default function ApplicationManagementScreen() {
  const { colors } = useAppTheme();
  const { showConfirm } = useAppDialog();
  const [apps, setApps] = useState<MonitoredAppRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const isNativeLinked = notificationArchiveService.isNativeLinked();

  const loadApps = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await notificationArchiveService.getInstalledAndMonitoredApps();
      setApps(list);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void notificationArchiveService
      .getInstalledAndMonitoredApps()
      .then((list) => {
        if (active) setApps(list);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (app) =>
        app.appName.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q),
    );
  }, [apps, searchQuery]);

  const packageNames = useMemo(
    () => filteredApps.slice(0, 60).map((a) => a.packageName),
    [filteredApps],
  );
  const iconsByPackage = useAppIcons(packageNames);

  const handleToggleInclude = async (app: MonitoredAppRecord, include: boolean) => {
    const isExcluded = !include;
    const ok = await notificationArchiveService.setApplicationExcluded(
      app.packageName,
      isExcluded,
    );
    if (ok) {
      setApps((prev) =>
        prev.map((item) =>
          item.packageName === app.packageName ? { ...item, isExcluded } : item,
        ),
      );
    }
  };

  const handleToggleRedactPreviews = async (
    app: MonitoredAppRecord,
    redactPreviews: boolean,
  ) => {
    const ok = await notificationArchiveService.setApplicationRedactPreviews(
      app.packageName,
      redactPreviews,
    );
    if (ok) {
      setApps((prev) =>
        prev.map((item) =>
          item.packageName === app.packageName ? { ...item, redactPreviews } : item,
        ),
      );
    }
  };

  const handleDeleteAppRecords = (app: MonitoredAppRecord) => {
    if (app.notificationCount === 0) return;
    showConfirm({
      title: `Delete ${app.appName} Records`,
      message: `Delete all ${app.notificationCount} archived notifications from ${app.appName}? Your inclusion/exclusion preference will be preserved.`,
      tone: 'danger',
      confirmLabel: 'Delete Records',
      onConfirm: async () => {
        await notificationArchiveService.deleteNotificationsByPackage(app.packageName);
        await loadApps();
      },
    });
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
            Application Management
          </Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            All installed apps are included by default. Excluding keeps existing history.
          </Text>
        </View>
      </View>

      <View style={styles.searchWrap}>
        <View
          style={[
            styles.searchBar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search installed apps..."
            placeholderTextColor={colors.textMuted}
            style={[Typography.body, styles.searchInput, { color: colors.textPrimary }]}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator
          size="small"
          color={colors.accent}
          style={{ marginTop: Spacing.xl }}
        />
      ) : (
        <FlatList
          data={filteredApps}
          keyExtractor={(item) => item.packageName}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={{ height: Spacing.xs }} />}
          ListEmptyComponent={
            <EmptyState
              title={
                isNativeLinked ? 'No applications found' : 'Android build required'
              }
              description={
                isNativeLinked
                  ? 'No installed or monitored apps matched your search.'
                  : 'Installed application discovery requires the native Android APK build.'
              }
            />
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.appCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.appTop}>
                <AppIconBadge
                  packageName={item.packageName}
                  appName={item.appName}
                  iconUri={iconsByPackage[item.packageName]}
                  size={38}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={[Typography.cardTitle, { color: colors.textPrimary }]}>
                    {item.appName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[Typography.mono, { color: colors.textMuted, fontSize: 11 }]}>
                    {item.packageName}
                  </Text>
                  <Text
                    style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                    {item.notificationCount} archived •{' '}
                    {item.isExcluded ? 'Excluded' : 'Included'}
                  </Text>
                </View>

                {item.notificationCount > 0 ? (
                  <Pressable
                    onPress={() => handleDeleteAppRecords(item)}
                    hitSlop={8}
                    accessibilityLabel={`Delete ${item.appName} records`}
                    style={[styles.trashBtn, { backgroundColor: colors.dangerSoft }]}>
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  </Pressable>
                ) : null}
              </View>

              <View
                style={[
                  styles.controlsRow,
                  { borderTopColor: colors.border },
                ]}>
                <View style={styles.toggleItem}>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    Archive notifications
                  </Text>
                  <Switch
                    value={!item.isExcluded}
                    onValueChange={(val) => void handleToggleInclude(item, val)}
                    trackColor={{ false: colors.surfaceMuted, true: colors.accent }}
                  />
                </View>

                <View style={styles.toggleItem}>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    Mask preview in list
                  </Text>
                  <Switch
                    value={item.redactPreviews}
                    onValueChange={(val) => void handleToggleRedactPreviews(item, val)}
                    trackColor={{ false: colors.surfaceMuted, true: colors.accent }}
                  />
                </View>
              </View>
            </View>
          )}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm,
    height: 44,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
  },
  listContent: {
    padding: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xxl,
  },
  appCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm + 2,
  },
  appTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  trashBtn: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsRow: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.xxs,
  },
  toggleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});


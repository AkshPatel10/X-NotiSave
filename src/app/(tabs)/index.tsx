import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { MetricTile } from '@/components/MetricTile';
import { NotificationDetailModal } from '@/components/NotificationDetailModal';
import { NotificationRow } from '@/components/NotificationRow';
import { PermissionStatusCard } from '@/components/PermissionStatusCard';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SectionHeader } from '@/components/SectionHeader';
import { APP_META } from '@/constants/appMeta';
import { useAppDialog } from '@/hooks/useAppDialog';
import { useAppIcons } from '@/hooks/useAppIcons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useNotificationArchive } from '@/hooks/useNotificationArchive';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { usePrivacySettings } from '@/hooks/usePrivacySettings';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { NotificationRecord } from '@/types/notification';
import { formatBytes } from '@/utils/appPresentation';

export default function DashboardScreen() {
  const { colors } = useAppTheme();
  const { showAlert } = useAppDialog();
  const { status, refresh: refreshPermission, openSettings } = useNotificationPermission();
  const { databaseSecurity, refreshSecurityAndPrivacy } = usePrivacySettings();
  const {
    isNativeLinked,
    appRedactMap,
    recentRecords,
    summaryMetrics,
    storageStats,
    isLoading,
    refresh: refreshArchive,
  } = useNotificationArchive();

  const [selectedRecord, setSelectedRecord] = useState<NotificationRecord | null>(null);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);

  const packageNames = useMemo(
    () => recentRecords.map((item) => item.packageName),
    [recentRecords],
  );
  const iconsByPackage = useAppIcons(packageNames);

  const handlePermissionAction = async () => {
    const result = await openSettings();
    if (!result.opened) {
      showAlert({
        title: 'Android Development Build Required',
        message:
          result.reason === 'unsupported_platform'
            ? 'Android Notification Access can only be opened on an Android device.'
            : 'Native module NotificationBridge is not linked in this runtime. Install the Android APK build.',
        tone: 'warning',
      });
    }
  };

  const handlePullRefresh = async () => {
    setIsPullRefreshing(true);
    try {
      await Promise.all([
        refreshPermission(),
        refreshArchive(),
        refreshSecurityAndPrivacy(),
      ]);
    } finally {
      setIsPullRefreshing(false);
    }
  };

  return (
    <ScreenContainer>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isPullRefreshing}
            onRefresh={() => void handlePullRefresh()}
            tintColor={colors.accent}
          />
        }>
        {/* Top Branding Header */}
        <View style={styles.header}>
          <View style={styles.brandLeft}>
            <Image
              source={require('@/assets/images/icon.png')}
              style={[styles.brandLogo, { borderColor: colors.border }]}
            />
            <View>
              <Text style={[Typography.screenTitle, { color: colors.textPrimary }]}>
                {APP_META.name}
              </Text>
              <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                {APP_META.tagline}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityLabel="Open Settings"
            style={({ pressed }) => [
              styles.iconButton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <Ionicons name="settings-outline" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        {/* Honest Database Encryption Error Alert (never silent) */}
        {isNativeLinked && !databaseSecurity.isReady && databaseSecurity.errorMessage ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
            ]}>
            <Ionicons name="warning-outline" size={18} color={colors.danger} />
            <View style={{ flex: 1 }}>
              <Text style={[Typography.cardTitle, { color: colors.danger }]}>
                Encrypted Archive Error ({databaseSecurity.errorCode ?? 'ERROR'})
              </Text>
              <Text style={[Typography.caption, { color: colors.textPrimary, marginTop: 2 }]}>
                {databaseSecurity.errorMessage}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Notification Access & Listener Connection Status */}
        <View style={styles.section}>
          <PermissionStatusCard
            status={status}
            onPressAction={() => void handlePermissionAction()}
          />
        </View>

        {/* Real Encrypted Room Database Metrics */}
        <View style={styles.section}>
          <SectionHeader title="Archive Overview" />
          <View style={styles.metricsRow}>
            <MetricTile
              label="Total Saved"
              value={isNativeLinked ? summaryMetrics.totalSaved : null}
              caption={isNativeLinked ? 'Encrypted DB' : 'APK build only'}
            />
            <MetricTile
              label="Today"
              value={isNativeLinked ? summaryMetrics.todayCount : null}
              caption={isNativeLinked ? 'Since midnight' : 'APK build only'}
            />
            <MetricTile
              label="Apps"
              value={isNativeLinked ? summaryMetrics.representedAppsCount : null}
              caption={isNativeLinked ? 'Represented' : 'APK build only'}
            />
          </View>
        </View>

        {/* Storage Usage Summary Card */}
        <Pressable
          onPress={() => router.push('/storage')}
          style={({ pressed }) => [
            styles.storageBar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}>
          <View style={[styles.storageIcon, { backgroundColor: colors.accentSoft }]}>
            <Ionicons
              name={databaseSecurity.isEncrypted ? 'lock-closed-outline' : 'server-outline'}
              size={18}
              color={colors.accent}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
              {isNativeLinked
                ? `Storage • ${formatBytes(storageStats.databaseSizeBytes)}`
                : 'Storage • Unavailable in Expo Go'}
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
              {isNativeLinked
                ? `${storageStats.eventCount} events • ${databaseSecurity.isEncrypted ? 'SQLCipher AES-256 + Keystore' : 'Checking encryption'}`
                : 'Install Android APK build for encrypted local storage.'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </Pressable>

        {/* Quick Navigation */}
        <View style={styles.quickRow}>
          <Pressable
            onPress={() => router.push('/history')}
            style={({ pressed }) => [
              styles.quickButton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            <Ionicons name="archive-outline" size={18} color={colors.accent} />
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
              Browse Archive
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/apps')}
            style={({ pressed }) => [
              styles.quickButton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            <Ionicons name="apps-outline" size={18} color={colors.textPrimary} />
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
              App Controls
            </Text>
          </Pressable>
        </View>

        {/* Recent Real Captured Notifications */}
        <View style={styles.section}>
          <SectionHeader
            title="Recent Notifications"
            actionLabel="View all"
            onPressAction={() => router.push('/history')}
          />

          <View style={styles.list}>
            {recentRecords.length === 0 ? (
              <EmptyState
                title={
                  !isNativeLinked
                    ? 'Native listener unavailable here'
                    : !status.hasNotificationAccess
                      ? 'Notification access not granted'
                      : isLoading
                        ? 'Loading archive…'
                        : 'No captured notifications yet'
                }
                description={
                  !isNativeLinked
                    ? 'Install the Android build to enable NotificationListenerService and encrypted Room storage.'
                    : !status.hasNotificationAccess
                      ? 'Enable Notification Access in Android Settings above so X NotiSave can record incoming notifications.'
                      : 'Incoming notifications from all apps will appear here automatically once received.'
                }
                actionLabel={
                  isNativeLinked && !status.hasNotificationAccess
                    ? 'Open Android Settings'
                    : undefined
                }
                onAction={
                  isNativeLinked && !status.hasNotificationAccess
                    ? () => void handlePermissionAction()
                    : undefined
                }
              />
            ) : (
              recentRecords.map((item) => (
                <NotificationRow
                  key={item.id}
                  item={item}
                  iconUri={iconsByPackage[item.packageName]}
                  appRedactPreviews={Boolean(appRedactMap[item.packageName])}
                  onPress={setSelectedRecord}
                />
              ))
            )}
          </View>
        </View>
      </ScrollView>

      <NotificationDetailModal
        record={selectedRecord}
        iconUri={selectedRecord ? iconsByPackage[selectedRecord.packageName] : null}
        onClose={() => setSelectedRecord(null)}
        onChanged={() => void refreshArchive()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  brandLogo: {
    width: 40,
    height: 40,
    borderRadius: Radii.sm + 2,
    borderWidth: 1,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: Radii.sm + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    marginTop: Spacing.md,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  section: {
    marginTop: Spacing.lg,
  },
  metricsRow: {
    marginTop: Spacing.xs,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  storageBar: {
    marginTop: Spacing.md,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  storageIcon: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickRow: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  quickButton: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  list: {
    marginTop: Spacing.sm,
    gap: Spacing.xs,
  },
});

import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/ScreenContainer';
import { SettingRow } from '@/components/SettingRow';
import { ThemeSegmentedControl } from '@/components/ThemeSegmentedControl';
import { APP_META } from '@/constants/appMeta';
import { useAppDialog } from '@/hooks/useAppDialog';
import { useAppLaunchState } from '@/hooks/useAppLaunchState';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { usePrivacySettings } from '@/hooks/usePrivacySettings';
import { notificationArchiveService } from '@/services/notificationArchiveService';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { StorageStats } from '@/types/notification';
import { formatBytes } from '@/utils/appPresentation';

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

export default function SettingsScreen() {
  const { colors } = useAppTheme();
  const { showAlert } = useAppDialog();
  const { resetOnboarding } = useAppLaunchState();
  const { status, openSettings } = useNotificationPermission();
  const { privacySettings, databaseSecurity } = usePrivacySettings();

  const [stats, setStats] = useState<StorageStats>(EMPTY_STATS);
  const isNativeLinked = notificationArchiveService.isNativeLinked();

  useEffect(() => {
    let active = true;

    const loadStats = () => {
      void notificationArchiveService.getStorageStats().then((dbStats) => {
        if (active) setStats(dbStats);
      });
    };

    loadStats();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') loadStats();
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const handleOpenNotificationSettings = async () => {
    const result = await openSettings();
    if (!result.opened) {
      showAlert({
        title: 'Android Settings Unavailable',
        message:
          result.reason === 'unsupported_platform'
            ? 'Android Notification Access settings only exist on Android devices.'
            : 'Native module NotificationBridge is not linked in this runtime. Install the Android APK build.',
        tone: 'warning',
      });
    }
  };

  const retentionLabel =
    privacySettings.retentionDays === 0
      ? 'Never'
      : `${privacySettings.retentionDays} days`;

  return (
    <ScreenContainer>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <Text style={[Typography.screenTitle, { color: colors.textPrimary }]}>
          Settings
        </Text>
        <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
          Manage notification access, app controls, encryption, retention, and storage.
        </Text>

        {/* Notification Access */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            NOTIFICATION ACCESS
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <SettingRow
              iconName="notifications-outline"
              title="Android Notification Access"
              subtitle={status.statusDescription}
              availabilityLabel={
                status.state === 'granted'
                  ? 'Connected'
                  : status.state === 'granted_waiting_bind'
                    ? 'Awaiting Bind'
                    : status.hasNotificationAccess
                      ? 'Granted'
                      : 'Open Settings'
              }
              onPress={() => void handleOpenNotificationSettings()}
              showDivider
            />
            <SettingRow
              iconName="pulse-outline"
              title="Listener Connection"
              subtitle={
                status.isListenerConnected
                  ? 'XNotiSaveListenerService is bound and archiving incoming notifications.'
                  : 'Service is not currently bound. OEM battery restrictions may pause background listening.'
              }
              availabilityLabel={status.isListenerConnected ? 'Bound' : 'Disconnected'}
            />
          </View>
        </View>

        {/* Application Management */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            APPLICATION MANAGEMENT
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <SettingRow
              iconName="apps-outline"
              title="Installed & Monitored Apps"
              subtitle="Exclude apps, restore excluded apps, mask previews per app, or delete app records."
              availabilityLabel={
                isNativeLinked ? `${stats.includedAppCount} included` : 'Android'
              }
              onPress={() => router.push('/apps')}
            />
          </View>
        </View>

        {/* Privacy, Encryption & Retention */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            PRIVACY, SECURITY & RETENTION
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <SettingRow
              iconName="shield-checkmark-outline"
              title="Security, Redaction & Retention"
              subtitle={`SQLCipher: ${databaseSecurity.isEncrypted ? 'Active' : 'Inactive'} • Lock: ${privacySettings.biometricLockEnabled ? 'On' : 'Off'} • Retention: ${retentionLabel}`}
              availabilityLabel={databaseSecurity.isEncrypted ? 'Encrypted' : 'Inspect'}
              onPress={() => router.push('/privacy')}
            />
          </View>
        </View>

        {/* Storage Management */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            STORAGE MANAGEMENT
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <SettingRow
              iconName="server-outline"
              title="Archive Storage & Cleanup"
              subtitle={
                isNativeLinked
                  ? `${stats.recordCount} notifications • ${stats.eventCount} events • ${stats.representedAppCount} apps`
                  : 'Inspect database footprint and delete archived records safely.'
              }
              availabilityLabel={formatBytes(stats.databaseSizeBytes)}
              onPress={() => router.push('/storage')}
              showDivider
            />
            <SettingRow
              iconName="archive-outline"
              title="JSON Backup & Restore"
              subtitle="Export portable or password-encrypted JSON backups and merge or replace on restore."
              availabilityLabel="Offline"
              onPress={() => router.push('/backup')}
            />
          </View>
        </View>

        {/* Theme Selection */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            APPEARANCE
          </Text>
          <View
            style={[
              styles.card,
              styles.themeCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
              Theme Selection
            </Text>
            <Text
              style={[
                Typography.caption,
                { color: colors.textMuted, marginTop: 2, marginBottom: Spacing.sm },
              ]}>
              Switch between System, Light, and Dark modes.
            </Text>
            <ThemeSegmentedControl />
          </View>
        </View>

        {/* About X NotiSave */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            ABOUT {APP_META.name.toUpperCase()}
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <SettingRow
              iconName="information-circle-outline"
              title={`${APP_META.name} v${APP_META.version}`}
              subtitle={`${APP_META.phaseLabel} • ${APP_META.androidPackage}`}
              showDivider
            />
            <SettingRow
              iconName="lock-closed-outline"
              title="100% Offline Privacy Guarantee"
              subtitle="Zero INTERNET permission in release APK, no Firebase, no analytics, and no remote API or AI transmission."
              showDivider
            />
            <SettingRow
              iconName="compass-outline"
              title="View Onboarding Guide"
              subtitle="Review how X NotiSave captures, encrypts, and stores notifications locally."
              availabilityLabel="Open"
              onPress={() => resetOnboarding()}
              showDivider
            />
            <SettingRow
              iconName="logo-github"
              title={`Created by ${APP_META.author}`}
              subtitle={APP_META.githubUrl}
              availabilityLabel="GitHub"
              onPress={() => {
                void Linking.openURL(APP_META.githubUrl).catch(() => {
                  showAlert({
                    title: 'Unable to Open Link',
                    message: APP_META.githubUrl,
                    tone: 'warning',
                  });
                });
              }}
            />
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  sectionBlock: {
    marginTop: Spacing.lg,
  },
  card: {
    marginTop: Spacing.xs,
    borderWidth: 1,
    borderRadius: Radii.md,
    overflow: 'hidden',
  },
  themeCard: {
    padding: Spacing.md,
  },
});

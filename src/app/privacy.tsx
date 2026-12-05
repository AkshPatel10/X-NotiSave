import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { ScreenContainer } from '@/components/ScreenContainer';
import { useAppDialog } from '@/hooks/useAppDialog';
import { useAppTheme } from '@/hooks/useAppTheme';
import { usePrivacySettings } from '@/hooks/usePrivacySettings';
import { notificationArchiveService } from '@/services/notificationArchiveService';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { RetentionDays } from '@/types/notification';
import { formatFullTimestamp } from '@/utils/date';

const RETENTION_OPTIONS: { label: string; value: RetentionDays }[] = [
  { label: 'Never automatically delete', value: 0 },
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
  { label: '90 days', value: 90 },
  { label: '180 days', value: 180 },
];

export default function PrivacySecurityScreen() {
  const { colors } = useAppTheme();
  const { showAlert } = useAppDialog();
  const {
    privacySettings,
    databaseSecurity,
    updatePrivacySettings,
    refreshSecurityAndPrivacy,
  } = usePrivacySettings();
  const [isRunningCleanup, setIsRunningCleanup] = useState(false);

  const isNativeLinked = notificationArchiveService.isNativeLinked();

  const handleToggleBiometricLock = async (enable: boolean) => {
    if (!isNativeLinked) {
      showAlert({
        title: 'Android Build Required',
        message: 'Biometric archive protection requires the native Android APK build.',
        tone: 'warning',
      });
      return;
    }

    if (!enable) {
      await updatePrivacySettings({ biometricLockEnabled: false });
      return;
    }

    const avail = await notificationArchiveService.checkBiometricAvailability();
    if (!avail.available) {
      showAlert({
        title: 'Device Lock Unavailable',
        message: avail.reason,
        tone: 'warning',
      });
      return;
    }

    const auth = await notificationArchiveService.authenticateBiometric(
      'Enable Archive Lock',
      'Confirm your fingerprint, face, or device PIN to enable archive lock',
    );
    if (auth.authenticated) {
      await updatePrivacySettings({ biometricLockEnabled: true });
    } else if (auth.errorMessage) {
      showAlert({
        title: 'Verification Failed',
        message: auth.errorMessage,
        tone: 'danger',
      });
    }
  };

  const handleRunCleanup = async () => {
    if (privacySettings.retentionDays === 0) {
      showAlert({
        title: 'Retention Disabled',
        message: 'Select a retention window (7 to 180 days) before running automatic cleanup.',
        tone: 'info',
      });
      return;
    }

    setIsRunningCleanup(true);
    try {
      const removed = await notificationArchiveService.runRetentionCleanupNow();
      await refreshSecurityAndPrivacy();
      showAlert({
        title: 'Retention Cleanup Complete',
        message: `Removed ${removed} inactive archived ${removed === 1 ? 'record' : 'records'} older than ${privacySettings.retentionDays} days.`,
        tone: 'success',
      });
    } finally {
      setIsRunningCleanup(false);
    }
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
            Privacy, Security & Retention
          </Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            Keystore encryption, sensitive preview masking, and automatic retention.
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Encryption Status */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            DATABASE ENCRYPTION
          </Text>
          <View
            style={[
              styles.card,
              styles.paddedCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.encryptionHeader}>
              <View
                style={[
                  styles.iconBadge,
                  {
                    backgroundColor: databaseSecurity.isEncrypted
                      ? colors.successSoft
                      : colors.warningSoft,
                  },
                ]}>
                <Ionicons
                  name={
                    databaseSecurity.isEncrypted
                      ? 'lock-closed-outline'
                      : 'alert-circle-outline'
                  }
                  size={20}
                  color={databaseSecurity.isEncrypted ? colors.success : colors.warning}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
                  {databaseSecurity.isEncrypted
                    ? 'SQLCipher AES-256 Active'
                    : 'Encryption Unavailable Here'}
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                  Keystore alias: {databaseSecurity.keyAlias}
                </Text>
              </View>
            </View>

            <Text
              style={[
                Typography.body,
                { color: colors.textSecondary, marginTop: Spacing.sm },
              ]}>
              {databaseSecurity.errorMessage
                ? databaseSecurity.errorMessage
                : 'Database key is generated via SecureRandom, wrapped by Android Keystore AES-GCM, and stored in private app files with Android Auto Backup disabled.'}
            </Text>
          </View>
        </View>

        {/* Sensitive Notification Controls */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            SENSITIVE NOTIFICATION CONTROLS
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View
              style={[
                styles.switchRow,
                { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
              ]}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
                  Biometric / Device Credential Lock
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                  Require fingerprint, face, or device PIN when opening X NotiSave or returning from background.
                </Text>
              </View>
              <Switch
                value={privacySettings.biometricLockEnabled}
                onValueChange={(val) => void handleToggleBiometricLock(val)}
                trackColor={{ false: colors.surfaceMuted, true: colors.accent }}
              />
            </View>

            <View
              style={[
                styles.switchRow,
                { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
              ]}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
                  Redact OTP-Like Codes in UI
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                  Masks 4–8 digit verification codes in views without altering encrypted Room records.
                </Text>
              </View>
              <Switch
                value={privacySettings.redactOtpInUi}
                onValueChange={(val) => void updatePrivacySettings({ redactOtpInUi: val })}
                trackColor={{ false: colors.surfaceMuted, true: colors.accent }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
                  Hide All Notification Previews
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                  Masks message previews on Dashboard and History lists; tap any item to inspect.
                </Text>
              </View>
              <Switch
                value={privacySettings.hideSensitivePreviews}
                onValueChange={(val) =>
                  void updatePrivacySettings({ hideSensitivePreviews: val })
                }
                trackColor={{ false: colors.surfaceMuted, true: colors.accent }}
              />
            </View>
          </View>
          <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 6 }]}>
            UI redaction preserves original encrypted records so search stays accurate. Permanent record redaction is available explicitly inside Notification Details.
          </Text>
        </View>

        {/* Automatic Retention */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.label, { color: colors.textSecondary }]}>
            AUTOMATIC RETENTION
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            {RETENTION_OPTIONS.map((opt, idx) => {
              const selected = privacySettings.retentionDays === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => void updatePrivacySettings({ retentionDays: opt.value })}
                  style={[
                    styles.radioRow,
                    idx < RETENTION_OPTIONS.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      { color: selected ? colors.accent : colors.textPrimary, flex: 1 },
                    ]}>
                    {opt.label}
                  </Text>
                  <Ionicons
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={selected ? colors.accent : colors.textMuted}
                  />
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => void handleRunCleanup()}
            disabled={isRunningCleanup || !isNativeLinked}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed || isRunningCleanup || !isNativeLinked ? 0.65 : 1,
              },
            ]}>
            <Ionicons name="time-outline" size={16} color={colors.textPrimary} />
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
              {isRunningCleanup ? 'Running cleanup…' : 'Run Retention Cleanup Now'}
            </Text>
          </Pressable>

          <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 6 }]}>
            Cleanup runs periodically via Android WorkManager and skips active or ongoing notifications.
            {privacySettings.lastRetentionCleanupAt > 0
              ? ` Last cleanup: ${formatFullTimestamp(privacySettings.lastRetentionCleanupAt)}.`
              : ''}
          </Text>
        </View>
      </ScrollView>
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
  paddedCard: {
    padding: Spacing.md,
  },
  encryptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  actionBtn: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
});


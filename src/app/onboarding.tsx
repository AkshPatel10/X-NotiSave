import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/ScreenContainer';
import { APP_META } from '@/constants/appMeta';
import { useAppLaunchState } from '@/hooks/useAppLaunchState';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { Radii, Spacing, Typography } from '@/theme/tokens';

const ONBOARDING_PILLARS: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}[] = [
  {
    icon: 'archive-outline',
    title: 'Archive Notifications Across All Apps',
    description:
      'Captures notifications locally from messaging, email, banking, payment, shopping, delivery, and system apps — and keeps them even after they are dismissed or removed.',
  },
  {
    icon: 'lock-closed-outline',
    title: '100% Offline & Encrypted Storage',
    description:
      'Notifications are stored on-device inside an AES-256 SQLCipher Room database with keys protected by Android Keystore. Zero internet permission in release builds and zero cloud sync.',
  },
  {
    icon: 'shield-checkmark-outline',
    title: 'Explicit Android Notification Access',
    description:
      'Android requires you to manually enable Notification Access in system settings. You can revoke permission or exclude specific apps anytime.',
  },
];

export default function OnboardingScreen() {
  const { colors } = useAppTheme();
  const { completeOnboarding } = useAppLaunchState();
  const { status } = useNotificationPermission();

  const handleContinue = () => {
    completeOnboarding();
  };

  return (
    <ScreenContainer edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.brandBlock}>
          <Image
            source={require('@/assets/images/icon.png')}
            style={[styles.logoImage, { borderColor: colors.border }]}
          />
          <Text style={[Typography.label, { color: colors.accent, marginTop: Spacing.md }]}>
            {APP_META.phaseLabel}
          </Text>
          <Text
            style={[
              Typography.screenTitle,
              { color: colors.textPrimary, marginTop: Spacing.xxs, fontSize: 28, lineHeight: 34 },
            ]}>
            {APP_META.name}
          </Text>
          <Text
            style={[
              Typography.body,
              { color: colors.textSecondary, marginTop: Spacing.xs },
            ]}>
            A personal, privacy-first utility for archiving your Android notification history locally.
          </Text>
        </View>

        <View style={styles.pillars}>
          {ONBOARDING_PILLARS.map((item) => (
            <View
              key={item.title}
              style={[
                styles.pillarCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={[styles.pillarIcon, { backgroundColor: colors.surfaceMuted }]}>
                <Ionicons name={item.icon} size={20} color={colors.textPrimary} />
              </View>
              <View style={styles.pillarBody}>
                <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
                  {item.title}
                </Text>
                <Text
                  style={[
                    Typography.body,
                    { color: colors.textSecondary, marginTop: Spacing.xxs },
                  ]}>
                  {item.description}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <View
          style={[
            styles.permissionNotice,
            {
              backgroundColor: status.hasNotificationAccess
                ? colors.successSoft
                : colors.warningSoft,
              borderColor: colors.border,
            },
          ]}>
          <Ionicons
            name={
              status.hasNotificationAccess
                ? 'checkmark-circle-outline'
                : 'information-circle-outline'
            }
            size={18}
            color={status.hasNotificationAccess ? colors.success : colors.warning}
          />
          <Text style={[Typography.caption, { color: colors.textPrimary, flex: 1 }]}>
            {status.hasNotificationAccess
              ? 'Android Notification Access is currently granted on this device.'
              : 'Notification access is not granted yet. You can enable it in Android Settings from the Dashboard or Settings screen.'}
          </Text>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { borderTopColor: colors.border, backgroundColor: colors.background },
        ]}>
        <Pressable
          onPress={handleContinue}
          style={({ pressed }) => [
            styles.ctaButton,
            { backgroundColor: colors.accent, opacity: pressed ? 0.9 : 1 },
          ]}>
          <Text style={[Typography.cardTitle, { color: colors.accentText }]}>
            Continue to Dashboard
          </Text>
          <Ionicons name="arrow-forward" size={18} color={colors.accentText} />
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  brandBlock: {
    marginTop: Spacing.sm,
  },
  logoImage: {
    width: 60,
    height: 60,
    borderRadius: Radii.md + 2,
    borderWidth: 1,
  },
  pillars: {
    marginTop: Spacing.xl,
    gap: Spacing.sm,
  },
  pillarCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  pillarIcon: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillarBody: {
    flex: 1,
  },
  permissionNotice: {
    marginTop: Spacing.lg,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  ctaButton: {
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
});

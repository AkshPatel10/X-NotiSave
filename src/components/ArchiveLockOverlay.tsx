import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { usePrivacySettings } from '@/hooks/usePrivacySettings';
import { Radii, Spacing, Typography } from '@/theme/tokens';

export function ArchiveLockOverlay() {
  const { colors } = useAppTheme();
  const { isLocked, isAuthenticating, authError, unlockArchive } = usePrivacySettings();

  if (!isLocked) {
    return null;
  }

  return (
    <View style={[styles.overlay, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={[styles.iconBox, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="lock-closed-outline" size={28} color={colors.accent} />
        </View>
        <Text
          style={[
            Typography.sectionTitle,
            { color: colors.textPrimary, marginTop: Spacing.md },
          ]}>
          X NotiSave Locked
        </Text>
        <Text
          style={[
            Typography.body,
            {
              color: colors.textSecondary,
              textAlign: 'center',
              marginTop: Spacing.xs,
            },
          ]}>
          Biometric or device credential verification is required to inspect your encrypted notification archive.
        </Text>

        {authError ? (
          <Text
            style={[
              Typography.caption,
              {
                color: colors.danger,
                textAlign: 'center',
                marginTop: Spacing.sm,
              },
            ]}>
            {authError}
          </Text>
        ) : null}

        <Pressable
          onPress={() => void unlockArchive()}
          disabled={isAuthenticating}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: colors.accent,
              opacity: pressed || isAuthenticating ? 0.85 : 1,
            },
          ]}>
          <Ionicons name="finger-print-outline" size={18} color={colors.accentText} />
          <Text style={[Typography.cardTitle, { color: colors.accentText }]}>
            {isAuthenticating ? 'Verifying…' : 'Unlock Archive'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    marginTop: Spacing.lg,
    width: '100%',
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
});

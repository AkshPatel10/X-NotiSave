import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';

export type DialogTone = 'info' | 'warning' | 'danger' | 'success';

export interface AppDialogConfig {
  title: string;
  message: string;
  tone?: DialogTone;
  confirmLabel?: string;
  cancelLabel?: string;
  showCancel?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void;
}

interface AppDialogCardProps extends AppDialogConfig {
  onDismiss: () => void;
}

const TONE_ICONS: Record<DialogTone, keyof typeof Ionicons.glyphMap> = {
  info: 'information-circle-outline',
  warning: 'warning-outline',
  danger: 'alert-circle-outline',
  success: 'checkmark-circle-outline',
};

export function AppDialogCard({
  title,
  message,
  tone = 'info',
  confirmLabel = 'OK',
  cancelLabel = 'Cancel',
  showCancel = false,
  onConfirm,
  onCancel,
  onDismiss,
}: AppDialogCardProps) {
  const { colors } = useAppTheme();
  const [isBusy, setIsBusy] = useState(false);

  const toneColor =
    tone === 'danger'
      ? colors.danger
      : tone === 'warning'
        ? colors.warning
        : tone === 'success'
          ? colors.success
          : colors.accent;

  const toneBg =
    tone === 'danger'
      ? colors.dangerSoft
      : tone === 'warning'
        ? colors.warningSoft
        : tone === 'success'
          ? colors.successSoft
          : colors.accentSoft;

  const confirmBg = tone === 'danger' ? colors.danger : colors.accent;
  const confirmTextColor = tone === 'danger' ? '#FFFFFF' : colors.accentText;

  const handleConfirm = async () => {
    if (isBusy) return;
    if (!onConfirm) {
      onDismiss();
      return;
    }

    setIsBusy(true);
    try {
      await onConfirm();
    } finally {
      setIsBusy(false);
      onDismiss();
    }
  };

  const handleCancel = () => {
    if (isBusy) return;
    onCancel?.();
    onDismiss();
  };

  return (
    <View style={styles.backdrop}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={showCancel ? handleCancel : onDismiss}
      />
      <View
        style={[
          styles.dialog,
          {
            backgroundColor: colors.surfaceElevated,
            borderColor: colors.border,
          },
        ]}>
        <View style={styles.topRow}>
          <View style={[styles.iconWrap, { backgroundColor: toneBg }]}>
            <Ionicons name={TONE_ICONS[tone]} size={20} color={toneColor} />
          </View>
          <Text style={[Typography.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
            {title}
          </Text>
        </View>

        <Text
          style={[
            Typography.body,
            { color: colors.textSecondary, marginTop: Spacing.sm },
          ]}>
          {message}
        </Text>

        <View style={styles.actions}>
          {showCancel ? (
            <Pressable
              onPress={handleCancel}
              disabled={isBusy}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  borderWidth: 1,
                  opacity: pressed || isBusy ? 0.75 : 1,
                },
              ]}>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
                {cancelLabel}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => void handleConfirm()}
            disabled={isBusy}
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: confirmBg,
                opacity: pressed || isBusy ? 0.85 : 1,
              },
            ]}>
            <Text style={[Typography.bodyMedium, { color: confirmTextColor, fontWeight: '600' }]}>
              {isBusy ? 'Please wait…' : confirmLabel}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

interface AppDialogModalProps {
  dialog: AppDialogConfig | null;
  onDismiss: () => void;
}

export function AppDialogModal({ dialog, onDismiss }: AppDialogModalProps) {
  if (!dialog) {
    return null;
  }

  return (
    <Modal
      visible={Boolean(dialog)}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}>
      <AppDialogCard {...dialog} onDismiss={onDismiss} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Spacing.md + 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    marginTop: Spacing.lg,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  button: {
    flex: 1,
    borderRadius: Radii.sm + 2,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});


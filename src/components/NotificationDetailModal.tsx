import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppDialogCard, AppDialogConfig } from '@/components/AppDialog';
import { AppIconBadge } from '@/components/AppIconBadge';
import { useAppTheme } from '@/hooks/useAppTheme';
import { usePrivacySettings } from '@/hooks/usePrivacySettings';
import { notificationArchiveService } from '@/services/notificationArchiveService';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import {
  NotificationEventRecord,
  NotificationMessageRecord,
  NotificationRecord,
} from '@/types/notification';
import { formatFullTimestamp } from '@/utils/date';
import { getDisplayNotificationContent, redactOtpText } from '@/utils/redaction';
import { formatRemovalReason } from '@/utils/removalReason';

interface NotificationDetailModalProps {
  record: NotificationRecord | null;
  iconUri?: string | null;
  onClose: () => void;
  onDeleted?: (id: string) => void;
  onChanged?: () => void;
}

export function NotificationDetailModal({
  record,
  iconUri,
  onClose,
  onDeleted,
  onChanged,
}: NotificationDetailModalProps) {
  const { colors } = useAppTheme();
  const { privacySettings } = usePrivacySettings();
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [events, setEvents] = useState<NotificationEventRecord[]>([]);
  const [messages, setMessages] = useState<NotificationMessageRecord[]>([]);
  const [revealOriginal, setRevealOriginal] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<AppDialogConfig | null>(null);

  useEffect(() => {
    if (!record) {
      return;
    }

    let active = true;
    const targetId = record.id;

    void Promise.all([
      notificationArchiveService.getNotificationEventsByRecordId(record.id),
      notificationArchiveService.getNotificationMessages(record.id),
    ]).then(([loadedEvents, loadedMessages]) => {
      if (!active) return;
      setEvents(loadedEvents);
      setMessages(loadedMessages);
      setRevealOriginal(false);
      setLoadedKey(targetId);
    });

    return () => {
      active = false;
    };
  }, [record]);

  if (!record) {
    return null;
  }

  const isLoadingDetails = loadedKey !== record.id;
  const visibleEvents = isLoadingDetails ? [] : events;
  const visibleMessages = isLoadingDetails ? [] : messages;

  const display = getDisplayNotificationContent(record, {
    redactOtpInUi: privacySettings.redactOtpInUi,
    hideSensitivePreviews: false,
    appRedactPreviews: false,
    revealOriginal,
  });

  const maskIfNeeded = (value: string) =>
    privacySettings.redactOtpInUi && !revealOriginal
      ? redactOtpText(value).text
      : value;

  const parsedEvents = visibleEvents.map((event) => ({
    event,
    payload: parseEventPayload(event.eventPayload),
  }));
  const contentEditIndices: number[] = [];
  parsedEvents.forEach(({ event, payload }, idx) => {
    const isEdit =
      event.eventType === 'UPDATED' &&
      (payload?.updateKind === 'EDITED' ||
        (payload?.updateKind === undefined && payload?.contentChanged === true));
    if (isEdit) {
      contentEditIndices.push(idx);
    }
  });
  const contentChangeEvents = contentEditIndices.map((idx) => parsedEvents[idx]);
  const earliestEditIndex =
    contentEditIndices.length > 0
      ? contentEditIndices[contentEditIndices.length - 1]
      : -1;
  const postedEventPayload = parsedEvents.find(
    ({ event }) => event.eventType === 'POSTED',
  )?.payload;
  const earliestUpdatedPayload =
    earliestEditIndex >= 0 ? parsedEvents[earliestEditIndex]?.payload : null;
  const initialReceivedText = !record.isPermanentlyRedacted
    ? (resolvePreviousSnapshotPreview(earliestUpdatedPayload) ??
      resolveSnapshotPreview(postedEventPayload))
    : null;

  const handleDelete = () => {
    setConfirmDialog({
      title: 'Delete Archived Notification',
      message:
        'Remove this notification record, its extracted messages, and its event timeline from the encrypted database?',
      tone: 'danger',
      confirmLabel: 'Delete',
      showCancel: true,
      onConfirm: async () => {
        const deleted = await notificationArchiveService.deleteNotification(record.id);
        if (deleted) {
          onDeleted?.(record.id);
          onChanged?.();
          onClose();
        }
      },
    });
  };

  const handlePermanentRedaction = () => {
    if (record.isPermanentlyRedacted) return;
    setConfirmDialog({
      title: 'Permanently Redact Record',
      message:
        'Overwrite title, body, sender, and message texts in the encrypted database with "[Permanently redacted]"? This cannot be undone.',
      tone: 'danger',
      confirmLabel: 'Permanently Redact',
      showCancel: true,
      onConfirm: async () => {
        const ok = await notificationArchiveService.permanentlyRedactNotification(
          record.id,
        );
        if (ok) {
          onChanged?.();
          onClose();
        }
      },
    });
  };

  return (
    <Modal
      visible={Boolean(record)}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
            },
          ]}>
          <View style={styles.sheetHeader}>
            <View style={styles.appHeaderLeft}>
              <AppIconBadge
                packageName={record.packageName}
                appName={record.appName}
                iconUri={iconUri}
                size={36}
              />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={[Typography.cardTitle, { color: colors.textPrimary }]}>
                  {record.appName}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[Typography.mono, { color: colors.textMuted }]}>
                  {record.packageName}
                </Text>
              </View>
            </View>

            <View style={styles.headerActions}>
              {!record.isPermanentlyRedacted && (
                <Pressable
                  onPress={handlePermanentRedaction}
                  hitSlop={10}
                  accessibilityLabel="Permanently redact notification"
                  style={[styles.closeBtn, { backgroundColor: colors.warningSoft }]}>
                  <Ionicons name="eye-off-outline" size={16} color={colors.warning} />
                </Pressable>
              )}
              <Pressable
                onPress={handleDelete}
                hitSlop={10}
                accessibilityLabel="Delete notification"
                style={[styles.closeBtn, { backgroundColor: colors.dangerSoft }]}>
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
              </Pressable>
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityLabel="Close details"
                style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}>
                <Ionicons name="close" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            {display.isMasked && !record.isPermanentlyRedacted && (
              <View
                style={[
                  styles.privacyNotice,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}>
                <Text style={[Typography.caption, { color: colors.textSecondary, flex: 1 }]}>
                  OTP digits masked in UI. Original content remains encrypted in Room.
                </Text>
                <Pressable onPress={() => setRevealOriginal(true)} hitSlop={8}>
                  <Text style={[Typography.caption, { color: colors.accent, fontWeight: '600' }]}>
                    Reveal
                  </Text>
                </Pressable>
              </View>
            )}

            <Text
              selectable
              style={[
                Typography.sectionTitle,
                { color: colors.textPrimary, marginTop: Spacing.sm },
              ]}>
              {display.title}
            </Text>

            <Text
              selectable
              style={[
                Typography.body,
                { color: colors.textSecondary, marginTop: Spacing.xs },
              ]}>
              {display.body}
            </Text>

            {contentChangeEvents.length > 0 ? (
              <View
                style={[
                  styles.subBlock,
                  {
                    backgroundColor: colors.accentSoft,
                    borderColor: colors.border,
                  },
                ]}>
                <View style={styles.editSummaryHeader}>
                  <Text style={[Typography.label, { color: colors.accent }]}>
                    CHANGED {contentChangeEvents.length}{' '}
                    {contentChangeEvents.length === 1 ? 'TIME' : 'TIMES'}
                  </Text>
                </View>
                {initialReceivedText ? (
                  <Text
                    selectable
                    style={[
                      Typography.caption,
                      { color: colors.textPrimary, marginTop: Spacing.xxs },
                    ]}>
                    Initially received: {maskIfNeeded(initialReceivedText)}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {record.textLines && record.textLines !== display.body ? (
              <View
                style={[
                  styles.subBlock,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}>
                <Text style={[Typography.label, { color: colors.textMuted }]}>
                  TEXT LINES
                </Text>
                <Text
                  selectable
                  style={[
                    Typography.body,
                    { color: colors.textPrimary, marginTop: Spacing.xxs },
                  ]}>
                  {privacySettings.redactOtpInUi && !revealOriginal
                    ? redactOtpText(record.textLines).text
                    : record.textLines}
                </Text>
              </View>
            ) : null}

            {/* MessagingStyle Messages */}
            {visibleMessages.length > 0 ? (
              <View style={styles.section}>
                <Text style={[Typography.label, { color: colors.textSecondary }]}>
                  EXTRACTED MESSAGES ({visibleMessages.length})
                </Text>
                <View
                  style={[
                    styles.metaTable,
                    { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                  ]}>
                  {visibleMessages.map((msg) => {
                    const msgText =
                      privacySettings.redactOtpInUi && !revealOriginal
                        ? redactOtpText(msg.messageText).text
                        : msg.messageText;
                    return (
                      <View key={msg.id} style={styles.messageItem}>
                        <View style={styles.messageHeader}>
                          <Text
                            style={[
                              Typography.caption,
                              { color: colors.textPrimary, fontWeight: '600' },
                            ]}>
                            {msg.sender ?? 'Sender'}
                          </Text>
                          <Text style={[Typography.caption, { color: colors.textMuted }]}>
                            {formatFullTimestamp(msg.messageTimestamp)}
                          </Text>
                        </View>
                        <Text
                          selectable
                          style={[Typography.body, { color: colors.textSecondary }]}>
                          {msgText}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Metadata Table */}
            <View style={styles.section}>
              <Text style={[Typography.label, { color: colors.textSecondary }]}>
                NOTIFICATION METADATA
              </Text>
              <View
                style={[
                  styles.metaTable,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}>
                {record.sender ? (
                  <MetadataRow label="Sender" value={record.sender} />
                ) : null}
                {record.conversationTitle ? (
                  <MetadataRow label="Conversation" value={record.conversationTitle} />
                ) : null}
                <MetadataRow label="Posted At" value={formatFullTimestamp(record.postedAt)} />
                <MetadataRow
                  label="First Captured"
                  value={formatFullTimestamp(record.firstCapturedAt)}
                />
                <MetadataRow
                  label="Last Updated"
                  value={formatFullTimestamp(record.lastUpdatedAt)}
                />
                <MetadataRow
                  label="Current State"
                  value={record.isActive ? 'Active in shade' : 'Removed from shade'}
                />
                {record.channelId ? (
                  <MetadataRow label="Channel ID" value={record.channelId} mono />
                ) : null}
                {record.category ? (
                  <MetadataRow label="Category" value={record.category} />
                ) : null}
                {record.groupKey ? (
                  <MetadataRow label="Group Key" value={record.groupKey} mono />
                ) : null}
                <MetadataRow
                  label="Flags"
                  value={[
                    record.isOngoing ? 'Ongoing' : null,
                    record.isClearable ? 'Clearable' : 'Non-clearable',
                    record.isSilent ? 'Silent' : null,
                    record.isGroupSummary ? 'Group summary' : null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                />
                <MetadataRow label="Key" value={record.notificationKey} mono />
              </View>
            </View>

            {/* Event History */}
            <View style={styles.section}>
              <Text style={[Typography.label, { color: colors.textSecondary }]}>
                EVENT TIMELINE
                {visibleEvents.length > 0 ? ` (${visibleEvents.length})` : ''}
              </Text>
              {isLoadingDetails ? (
                <ActivityIndicator
                  size="small"
                  color={colors.accent}
                  style={{ marginTop: Spacing.sm }}
                />
              ) : visibleEvents.length === 0 ? (
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.textMuted, marginTop: Spacing.xs },
                  ]}>
                  No event history recorded.
                </Text>
              ) : (
                <View
                  style={[
                    styles.metaTable,
                    { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                  ]}>
                  {parsedEvents.map(({ event, payload }, idx) => {
                    const isContentEdit =
                      event.eventType === 'UPDATED' &&
                      (payload?.updateKind === 'EDITED' ||
                        (payload?.updateKind === undefined && payload?.contentChanged === true));
                    const isNewMessage =
                      event.eventType === 'UPDATED' && payload?.updateKind === 'NEW_MESSAGE';
                    const isMetadataRefresh =
                      event.eventType === 'UPDATED' &&
                      !isContentEdit &&
                      !isNewMessage &&
                      payload?.contentChanged === false;
                    const receivedPreview =
                      event.eventType === 'POSTED' && !record.isPermanentlyRedacted
                        ? resolveSnapshotPreview(payload)
                        : null;
                    const newMsgPreview =
                      isNewMessage && !record.isPermanentlyRedacted
                        ? (payload?.newMessagesText ?? null)
                        : null;
                    const editDiff =
                      isContentEdit && !record.isPermanentlyRedacted
                        ? resolveEditDiff(payload)
                        : { before: null, after: null };
                    const showBeforeLine = idx === earliestEditIndex && Boolean(editDiff.before);
                    const prevPreview = showBeforeLine ? editDiff.before : null;
                    const nextPreview = editDiff.after;

                    const pillBg =
                      event.eventType === 'REMOVED'
                        ? colors.warningSoft
                        : isNewMessage || event.eventType === 'POSTED'
                          ? colors.successSoft
                          : colors.accentSoft;
                    const pillFg =
                      event.eventType === 'REMOVED'
                        ? colors.warning
                        : isNewMessage || event.eventType === 'POSTED'
                          ? colors.success
                          : colors.accent;
                    const pillLabel = isContentEdit
                      ? 'EDITED'
                      : isNewMessage
                        ? 'NEW MSG'
                        : event.eventType;

                    return (
                      <View key={event.id} style={styles.eventRow}>
                        <View style={[styles.eventPill, { backgroundColor: pillBg }]}>
                          <Text
                            style={[
                              Typography.caption,
                              {
                                fontSize: 11,
                                fontWeight: '700',
                                color: pillFg,
                              },
                            ]}>
                            {pillLabel}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[Typography.caption, { color: colors.textPrimary }]}>
                            {formatFullTimestamp(event.eventTimestamp)}
                          </Text>
                          {event.removalReason ? (
                            <Text
                              style={[
                                Typography.caption,
                                { color: colors.textMuted, marginTop: 2 },
                              ]}>
                              Reason: {formatRemovalReason(event.removalReason)}
                            </Text>
                          ) : null}
                          {receivedPreview ? (
                            <Text
                              selectable
                              style={[
                                Typography.caption,
                                { color: colors.textSecondary, marginTop: 2 },
                              ]}>
                              Received: {maskIfNeeded(receivedPreview)}
                            </Text>
                          ) : null}
                          {newMsgPreview ? (
                            <Text
                              selectable
                              style={[
                                Typography.caption,
                                { color: colors.textPrimary, marginTop: 2 },
                              ]}>
                              {maskIfNeeded(newMsgPreview)}
                            </Text>
                          ) : null}
                          {isContentEdit && (prevPreview || nextPreview) ? (
                            <View style={styles.diffBlock}>
                              {prevPreview ? (
                                <Text
                                  selectable
                                  style={[Typography.caption, { color: colors.textMuted }]}>
                                  Before: {maskIfNeeded(prevPreview)}
                                </Text>
                              ) : null}
                              {nextPreview ? (
                                <Text
                                  selectable
                                  style={[Typography.caption, { color: colors.textPrimary }]}>
                                  {showBeforeLine ? 'After: ' : ''}
                                  {maskIfNeeded(nextPreview)}
                                </Text>
                              ) : null}
                            </View>
                          ) : null}
                          {isMetadataRefresh ? (
                            <Text
                              style={[
                                Typography.caption,
                                { color: colors.textMuted, marginTop: 2 },
                              ]}>
                              Notification refreshed (text unchanged)
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>
        </View>
        {confirmDialog ? (
          <View style={StyleSheet.absoluteFill}>
            <AppDialogCard
              {...confirmDialog}
              onDismiss={() => setConfirmDialog(null)}
            />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

interface ParsedEventPayload {
  updateKind?: 'EDITED' | 'NEW_MESSAGE' | 'REFRESH';
  newMessagesText?: string;
  title?: string;
  body?: string;
  messagesText?: string;
  previousTitle?: string;
  previousBody?: string;
  previousMessagesText?: string;
  contentChanged?: boolean;
}

function parseEventPayload(raw: string | null): ParsedEventPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as ParsedEventPayload) : null;
  } catch {
    return null;
  }
}

function resolveSnapshotPreview(payload: ParsedEventPayload | null | undefined): string | null {
  if (!payload) return null;
  return payload.messagesText ?? payload.body ?? payload.title ?? null;
}

function resolvePreviousSnapshotPreview(
  payload: ParsedEventPayload | null | undefined,
): string | null {
  if (!payload) return null;
  return payload.previousMessagesText ?? payload.previousBody ?? payload.previousTitle ?? null;
}

function resolveEditDiff(
  payload: ParsedEventPayload | null | undefined,
): { before: string | null; after: string | null } {
  const before = resolvePreviousSnapshotPreview(payload);
  const after = resolveSnapshotPreview(payload);
  if (before === after && payload?.previousTitle !== payload?.title) {
    return {
      before: payload?.previousTitle ?? before,
      after: payload?.title ?? after,
    };
  }
  return { before, after };
}

function MetadataRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.metaRow}>
      <Text style={[Typography.caption, { color: colors.textMuted, width: 102 }]}>
        {label}
      </Text>
      <Text
        selectable
        style={[
          mono ? Typography.mono : Typography.caption,
          { color: colors.textPrimary, flex: 1, fontWeight: mono ? '400' : '500' },
        ]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    maxHeight: '85%',
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  appHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    marginTop: Spacing.xs,
  },
  privacyNotice: {
    marginTop: Spacing.xs,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  section: {
    marginTop: Spacing.md,
  },
  subBlock: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
  },
  metaTable: {
    marginTop: Spacing.xs,
    borderWidth: 1,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  messageItem: {
    gap: 2,
    paddingBottom: Spacing.xs,
  },
  messageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  eventPill: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: Radii.sm,
    minWidth: 70,
    alignItems: 'center',
  },
  editSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  diffBlock: {
    marginTop: 4,
    gap: 2,
  },
});

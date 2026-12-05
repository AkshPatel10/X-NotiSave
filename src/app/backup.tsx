import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { CustomDateRangeModal } from '@/components/CustomDateRangeModal';
import { FilterChip } from '@/components/FilterChip';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useAppDialog } from '@/hooks/useAppDialog';
import { useAppTheme } from '@/hooks/useAppTheme';
import { notificationArchiveService } from '@/services/notificationArchiveService';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import {
  BackupExportResult,
  BackupImportMode,
  BackupImportResult,
  BackupPreviewResult,
  DateFilterOption,
  MonitoredAppRecord,
} from '@/types/notification';
import { formatBytes } from '@/utils/appPresentation';
import { formatFullTimestamp, getDateRangeBounds } from '@/utils/date';

const EXPORT_DATE_OPTIONS: { label: string; value: DateFilterOption }[] = [
  { label: 'All Dates', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'Last 7 Days', value: 'last7days' },
  { label: 'Last 30 Days', value: 'last30days' },
  { label: 'Custom', value: 'custom' },
];

function buildDefaultFileName(encrypted: boolean): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return encrypted
    ? `xnotisave-encrypted-backup-${y}-${m}-${d}.json`
    : `xnotisave-backup-${y}-${m}-${d}.json`;
}

export default function BackupRestoreScreen() {
  const { colors } = useAppTheme();
  const { showAlert, showConfirm } = useAppDialog();
  const isNativeLinked = notificationArchiveService.isNativeLinked();

  const [apps, setApps] = useState<MonitoredAppRecord[]>([]);
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);
  const [allAppsSelected, setAllAppsSelected] = useState(true);
  const [dateRange, setDateRange] = useState<DateFilterOption>('all');
  const [customFromMs, setCustomFromMs] = useState<number | null>(null);
  const [customToMs, setCustomToMs] = useState<number | null>(null);
  const [customDateOpen, setCustomDateOpen] = useState(false);

  const [encryptExport, setEncryptExport] = useState(false);
  const [exportPassword, setExportPassword] = useState('');
  const [exportConfirmPassword, setExportConfirmPassword] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [lastExportResult, setLastExportResult] = useState<BackupExportResult | null>(null);

  const [pickedUri, setPickedUri] = useState<string | null>(null);
  const [pickedFileName, setPickedFileName] = useState<string | null>(null);
  const [importPassword, setImportPassword] = useState('');
  const [importPreview, setImportPreview] = useState<BackupPreviewResult | null>(null);
  const [importMode, setImportMode] = useState<BackupImportMode>('merge');
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [lastImportResult, setLastImportResult] = useState<BackupImportResult | null>(null);

  useEffect(() => {
    let active = true;
    void notificationArchiveService.getApplicationList().then((list) => {
      if (active) setApps(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const togglePackage = (pkg: string) => {
    setAllAppsSelected(false);
    setSelectedPackages((prev) =>
      prev.includes(pkg) ? prev.filter((item) => item !== pkg) : [...prev, pkg],
    );
  };

  const validateExportOptions = (): {
    ok: boolean;
    packageNames: string[] | null;
    fromTimestamp: number | null;
    toTimestamp: number | null;
    password: string | null;
  } => {
    if (!allAppsSelected && selectedPackages.length === 0) {
      showAlert({
        title: 'Select Applications',
        message: 'Choose at least one application or select "All Apps" to export.',
        tone: 'warning',
      });
      return {
        ok: false,
        packageNames: null,
        fromTimestamp: null,
        toTimestamp: null,
        password: null,
      };
    }

    if (encryptExport) {
      if (exportPassword.length < 6) {
        showAlert({
          title: 'Password Too Short',
          message: 'Encrypted backup password must be at least 6 characters.',
          tone: 'warning',
        });
        return {
          ok: false,
          packageNames: null,
          fromTimestamp: null,
          toTimestamp: null,
          password: null,
        };
      }
      if (exportPassword !== exportConfirmPassword) {
        showAlert({
          title: 'Password Mismatch',
          message: 'Backup passwords do not match.',
          tone: 'warning',
        });
        return {
          ok: false,
          packageNames: null,
          fromTimestamp: null,
          toTimestamp: null,
          password: null,
        };
      }
    }

    const { fromTimestamp, toTimestamp } = getDateRangeBounds(
      dateRange,
      customFromMs,
      customToMs,
    );

    return {
      ok: true,
      packageNames: allAppsSelected ? null : selectedPackages,
      fromTimestamp,
      toTimestamp,
      password: encryptExport ? exportPassword : null,
    };
  };

  const handleSaveExport = async () => {
    if (!isNativeLinked) {
      showAlert({
        title: 'Android Build Required',
        message: 'JSON export requires the Android build.',
        tone: 'warning',
      });
      return;
    }
    const opts = validateExportOptions();
    if (!opts.ok) return;

    setIsExporting(true);
    setLastExportResult(null);
    try {
      const res = await notificationArchiveService.exportBackupToDevice({
        fileName: buildDefaultFileName(encryptExport),
        packageNames: opts.packageNames,
        fromTimestamp: opts.fromTimestamp,
        toTimestamp: opts.toTimestamp,
        password: opts.password,
      });
      if (!res.cancelled) {
        setLastExportResult(res);
      }
      if (res.error) {
        showAlert({ title: 'Export Failed', message: res.error, tone: 'danger' });
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareExport = async () => {
    if (!isNativeLinked) {
      showAlert({
        title: 'Android Build Required',
        message: 'Backup sharing requires the Android build.',
        tone: 'warning',
      });
      return;
    }
    const opts = validateExportOptions();
    if (!opts.ok) return;

    setIsExporting(true);
    setLastExportResult(null);
    try {
      const res = await notificationArchiveService.shareBackupExport({
        fileName: buildDefaultFileName(encryptExport),
        packageNames: opts.packageNames,
        fromTimestamp: opts.fromTimestamp,
        toTimestamp: opts.toTimestamp,
        password: opts.password,
      });
      setLastExportResult(res);
      if (res.error) {
        showAlert({ title: 'Share Failed', message: res.error, tone: 'danger' });
      }
    } finally {
      setIsExporting(false);
    }
  };

  const runPreview = async (uri: string, password: string | null) => {
    setIsPreviewLoading(true);
    setLastImportResult(null);
    try {
      const preview = await notificationArchiveService.previewBackupFile(uri, password);
      setImportPreview(preview);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handlePickBackup = async () => {
    if (!isNativeLinked) {
      showAlert({
        title: 'Android Build Required',
        message: 'Backup import requires the Android build.',
        tone: 'warning',
      });
      return;
    }
    const picked = await notificationArchiveService.pickBackupFile();
    if (picked.cancelled || !picked.uri) {
      if (picked.error) {
        showAlert({
          title: 'File Picker Error',
          message: picked.error,
          tone: 'danger',
        });
      }
      return;
    }

    setPickedUri(picked.uri);
    setPickedFileName(picked.fileName ?? 'backup.json');
    setImportPassword('');
    await runPreview(picked.uri, null);
  };

  const executeImport = async () => {
    if (!pickedUri || !importPreview?.valid || importPreview.requiresPassphrase) {
      return;
    }

    setIsImporting(true);
    try {
      const result = await notificationArchiveService.importBackupFile(
        pickedUri,
        importMode,
        importPreview.encrypted ? importPassword : null,
      );
      setLastImportResult(result);
      if (result.success) {
        // Refresh preview counters after import
        await runPreview(pickedUri, importPreview.encrypted ? importPassword : null);
        setLastImportResult(result);
        const refreshedApps = await notificationArchiveService.getApplicationList();
        setApps(refreshedApps);
      } else if (result.error) {
        showAlert({
          title: 'Import Failed',
          message: result.error,
          tone: 'danger',
        });
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmImport = () => {
    if (!importPreview?.valid) return;
    if (importMode === 'replace') {
      showConfirm({
        title: 'Replace Entire Local Archive?',
        message: `This will delete all existing notifications, events, and messages on this device and replace them with ${importPreview.totalRecordsInFile} records from the backup file.`,
        tone: 'danger',
        confirmLabel: 'Replace Archive',
        onConfirm: async () => {
          await executeImport();
        },
      });
      return;
    }
    void executeImport();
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
            JSON Backup & Restore
          </Text>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            Manual offline export and transactional archive restore.
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* EXPORT SECTION */}
        <Text style={[Typography.label, { color: colors.textSecondary }]}>
          EXPORT ARCHIVE
        </Text>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
            1. Applications to Include
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}>
            <FilterChip
              label="All Apps"
              selected={allAppsSelected}
              onPress={() => {
                setAllAppsSelected(true);
                setSelectedPackages([]);
              }}
            />
            {apps.map((app) => (
              <FilterChip
                key={app.packageName}
                label={app.appName}
                selected={!allAppsSelected && selectedPackages.includes(app.packageName)}
                onPress={() => togglePackage(app.packageName)}
              />
            ))}
          </ScrollView>

          <Text style={[Typography.cardTitle, { color: colors.textPrimary, marginTop: Spacing.sm }]}>
            2. Date Range
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}>
            {EXPORT_DATE_OPTIONS.map((opt) => (
              <FilterChip
                key={opt.value}
                label={opt.label}
                selected={dateRange === opt.value}
                onPress={() => {
                  if (opt.value === 'custom') {
                    setCustomDateOpen(true);
                  } else {
                    setDateRange(opt.value);
                  }
                }}
              />
            ))}
          </ScrollView>

          <Text style={[Typography.cardTitle, { color: colors.textPrimary, marginTop: Spacing.sm }]}>
            3. Export Format
          </Text>
          <View style={styles.modeRow}>
            <Pressable
              onPress={() => setEncryptExport(false)}
              style={[
                styles.modeBtn,
                {
                  backgroundColor: !encryptExport ? colors.accentSoft : colors.surfaceMuted,
                  borderColor: !encryptExport ? colors.accent : colors.border,
                },
              ]}>
              <Text
                style={[
                  Typography.bodyMedium,
                  { color: !encryptExport ? colors.accent : colors.textPrimary },
                ]}>
                Standard JSON
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setEncryptExport(true)}
              style={[
                styles.modeBtn,
                {
                  backgroundColor: encryptExport ? colors.accentSoft : colors.surfaceMuted,
                  borderColor: encryptExport ? colors.accent : colors.border,
                },
              ]}>
              <Text
                style={[
                  Typography.bodyMedium,
                  { color: encryptExport ? colors.accent : colors.textPrimary },
                ]}>
                Encrypted Backup
              </Text>
            </Pressable>
          </View>

          {!encryptExport ? (
            <View
              style={[
                styles.warningBox,
                { backgroundColor: colors.warningSoft, borderColor: colors.border },
              ]}>
              <Ionicons name="warning-outline" size={16} color={colors.warning} />
              <Text style={[Typography.caption, { color: colors.textPrimary, flex: 1 }]}>
                Standard JSON exports contain readable notification text and metadata. Database Keystore keys are never exported, and files are never uploaded automatically.
              </Text>
            </View>
          ) : (
            <View style={styles.passwordGroup}>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>
                Encrypts the exported JSON with PBKDF2-SHA256 + AES-256-GCM using this backup password (separate from your device Keystore key).
              </Text>
              <TextInput
                value={exportPassword}
                onChangeText={setExportPassword}
                placeholder="Backup password (min 6 chars)"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                autoCapitalize="none"
                style={[
                  Typography.body,
                  styles.input,
                  {
                    color: colors.textPrimary,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              />
              <TextInput
                value={exportConfirmPassword}
                onChangeText={setExportConfirmPassword}
                placeholder="Confirm backup password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                autoCapitalize="none"
                style={[
                  Typography.body,
                  styles.input,
                  {
                    color: colors.textPrimary,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              />
            </View>
          )}

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => void handleSaveExport()}
              disabled={isExporting || !isNativeLinked}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: colors.accent,
                  opacity: isExporting || !isNativeLinked ? 0.65 : 1,
                },
              ]}>
              <Ionicons name="save-outline" size={16} color={colors.accentText} />
              <Text style={[Typography.bodyMedium, { color: colors.accentText }]}>
                Save JSON File
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleShareExport()}
              disabled={isExporting || !isNativeLinked}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  opacity: isExporting || !isNativeLinked ? 0.65 : 1,
                },
              ]}>
              <Ionicons name="share-outline" size={16} color={colors.textPrimary} />
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
                Share
              </Text>
            </Pressable>
          </View>

          {lastExportResult && (lastExportResult.saved || lastExportResult.shared) ? (
            <View
              style={[
                styles.resultBox,
                { backgroundColor: colors.successSoft, borderColor: colors.border },
              ]}>
              <Text style={[Typography.caption, { color: colors.success, fontWeight: '700' }]}>
                Export Ready ({lastExportResult.encrypted ? 'Encrypted' : 'Standard JSON'} • v
                {lastExportResult.formatVersion})
              </Text>
              <Text style={[Typography.caption, { color: colors.textPrimary, marginTop: 2 }]}>
                {lastExportResult.recordCount} records • {lastExportResult.eventCount} events •{' '}
                {lastExportResult.messageCount} messages •{' '}
                {formatBytes(lastExportResult.byteSize ?? 0)}
              </Text>
            </View>
          ) : null}
        </View>

        {/* IMPORT SECTION */}
        <Text
          style={[
            Typography.label,
            { color: colors.textSecondary, marginTop: Spacing.xl },
          ]}>
          RESTORE / IMPORT ARCHIVE
        </Text>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Pressable
            onPress={() => void handlePickBackup()}
            disabled={isPreviewLoading || isImporting || !isNativeLinked}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
                opacity: isPreviewLoading || isImporting || !isNativeLinked ? 0.65 : 1,
              },
            ]}>
            <Ionicons name="folder-open-outline" size={18} color={colors.textPrimary} />
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
              {pickedFileName ? `Selected: ${pickedFileName}` : 'Select Backup JSON File'}
            </Text>
          </Pressable>

          {isPreviewLoading ? (
            <ActivityIndicator
              size="small"
              color={colors.accent}
              style={{ marginTop: Spacing.md }}
            />
          ) : null}

          {importPreview?.requiresPassphrase && pickedUri ? (
            <View style={styles.passwordGroup}>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
                Encrypted Backup Detected (v{importPreview.formatVersion})
              </Text>
              <TextInput
                value={importPassword}
                onChangeText={setImportPassword}
                placeholder="Enter backup password to decrypt"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                autoCapitalize="none"
                style={[
                  Typography.body,
                  styles.input,
                  {
                    color: colors.textPrimary,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              />
              <Pressable
                onPress={() => void runPreview(pickedUri, importPassword)}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}>
                <Text style={[Typography.bodyMedium, { color: colors.accentText }]}>
                  Decrypt & Preview
                </Text>
              </Pressable>
            </View>
          ) : null}

          {importPreview && !importPreview.valid && importPreview.error ? (
            <View
              style={[
                styles.warningBox,
                { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
              ]}>
              <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
              <Text style={[Typography.caption, { color: colors.danger, flex: 1 }]}>
                {importPreview.error}
              </Text>
            </View>
          ) : null}

          {importPreview && importPreview.valid && !importPreview.requiresPassphrase ? (
            <View style={styles.previewWrap}>
              <View
                style={[
                  styles.previewBox,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}>
                <Text style={[Typography.cardTitle, { color: colors.textPrimary }]}>
                  Import Preview
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                  Format v{importPreview.formatVersion} •{' '}
                  {importPreview.encrypted ? 'Encrypted' : 'Plaintext JSON'} • Exported{' '}
                  {importPreview.exportedAt > 0
                    ? formatFullTimestamp(importPreview.exportedAt)
                    : 'Unknown'}
                </Text>
                <Text style={[Typography.body, { color: colors.textPrimary, marginTop: 6 }]}>
                  Records: {importPreview.totalRecordsInFile} ({importPreview.newRecordsCount} new,{' '}
                  {importPreview.duplicateRecordsCount} duplicate)
                </Text>
                <Text style={[Typography.body, { color: colors.textPrimary }]}>
                  Events: {importPreview.totalEventsInFile} ({importPreview.newEventsCount} new,{' '}
                  {importPreview.duplicateEventsCount} duplicate)
                </Text>
                <Text style={[Typography.body, { color: colors.textPrimary }]}>
                  Messages: {importPreview.totalMessagesInFile} • App Rules:{' '}
                  {importPreview.appsCount} ({importPreview.excludedAppsCount} excluded,{' '}
                  {importPreview.maskedAppsCount} preview-masked)
                </Text>
                {importPreview.skippedInvalidCount > 0 ? (
                  <Text style={[Typography.caption, { color: colors.warning, marginTop: 4 }]}>
                    {importPreview.skippedInvalidCount} malformed entries will be skipped safely.
                  </Text>
                ) : null}
              </View>

              <Text style={[Typography.cardTitle, { color: colors.textPrimary, marginTop: Spacing.sm }]}>
                Import Mode
              </Text>
              <View style={styles.modeRow}>
                <Pressable
                  onPress={() => setImportMode('merge')}
                  style={[
                    styles.modeBtn,
                    {
                      backgroundColor:
                        importMode === 'merge' ? colors.accentSoft : colors.surfaceMuted,
                      borderColor: importMode === 'merge' ? colors.accent : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      { color: importMode === 'merge' ? colors.accent : colors.textPrimary },
                    ]}>
                    Merge (Keep Existing)
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setImportMode('replace')}
                  style={[
                    styles.modeBtn,
                    {
                      backgroundColor:
                        importMode === 'replace' ? colors.dangerSoft : colors.surfaceMuted,
                      borderColor: importMode === 'replace' ? colors.danger : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      { color: importMode === 'replace' ? colors.danger : colors.textPrimary },
                    ]}>
                    Replace Archive
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={handleConfirmImport}
                disabled={isImporting}
                style={[
                  styles.primaryBtn,
                  {
                    marginTop: Spacing.sm,
                    backgroundColor:
                      importMode === 'replace' ? colors.danger : colors.accent,
                    opacity: isImporting ? 0.65 : 1,
                  },
                ]}>
                <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                <Text style={[Typography.bodyMedium, { color: '#FFFFFF' }]}>
                  {isImporting
                    ? 'Importing inside transaction…'
                    : importMode === 'replace'
                      ? 'Replace Archive & Import'
                      : 'Merge Into Archive'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {lastImportResult?.success ? (
            <View
              style={[
                styles.resultBox,
                { backgroundColor: colors.successSoft, borderColor: colors.border },
              ]}>
              <Text style={[Typography.caption, { color: colors.success, fontWeight: '700' }]}>
                Import Complete ({lastImportResult.mode.toUpperCase()})
              </Text>
              <Text style={[Typography.caption, { color: colors.textPrimary, marginTop: 2 }]}>
                Imported {lastImportResult.importedRecords} records (skipped{' '}
                {lastImportResult.skippedDuplicateRecords} duplicates),{' '}
                {lastImportResult.importedEvents} events,{' '}
                {lastImportResult.importedMessages} messages,{' '}
                {lastImportResult.restoredAppRulesCount} app rules.
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <CustomDateRangeModal
        visible={customDateOpen}
        initialFromMs={customFromMs}
        initialToMs={customToMs}
        onApply={(fromMs, toMs) => {
          setCustomFromMs(fromMs);
          setCustomToMs(toMs);
          setDateRange(fromMs !== null || toMs !== null ? 'custom' : 'all');
        }}
        onClose={() => setCustomDateOpen(false)}
      />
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
  card: {
    marginTop: Spacing.xs,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  chipRow: {
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  modeRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  modeBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingVertical: Spacing.xs + 2,
    alignItems: 'center',
  },
  warningBox: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  passwordGroup: {
    marginTop: Spacing.sm,
    gap: Spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    height: 42,
  },
  actionRow: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  primaryBtn: {
    flex: 2,
    borderRadius: Radii.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  resultBox: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
  },
  previewWrap: {
    marginTop: Spacing.md,
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
  },
});


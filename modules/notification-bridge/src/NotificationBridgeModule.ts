import { NativeModule, requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type {
  BridgeSubscription,
  ListenerStatusChangedEventPayload,
  NativeAnalyticsDashboard,
  NativeBackupExportResult,
  NativeBackupImportResult,
  NativeBackupPreviewResult,
  NativeBiometricAuthResult,
  NativeBiometricAvailability,
  NativeDatabaseSecurityStatus,
  NativeListenerStatus,
  NativeMonitoredApp,
  NativeNotificationEvent,
  NativeNotificationMessage,
  NativeNotificationQuery,
  NativeNotificationRecord,
  NativePermissionStatus,
  NativePickBackupResult,
  NativePrivacySettings,
  NativeStorageStats,
  NotificationCapturedEventPayload,
  OpenAccessSettingsResult,
} from './NotificationBridge.types';

type NotificationBridgeEvents = {
  onNotificationCaptured(payload: NotificationCapturedEventPayload): void;
  onListenerStatusChanged(payload: ListenerStatusChangedEventPayload): void;
};

declare class NotificationBridgeNativeModule extends NativeModule<NotificationBridgeEvents> {
  getPermissionStatus(): Promise<NativePermissionStatus>;
  getListenerStatus(): Promise<NativeListenerStatus>;
  openNotificationSettings(): Promise<OpenAccessSettingsResult>;
  getDatabaseSecurityStatus(): Promise<NativeDatabaseSecurityStatus>;
  getNotifications(
    limit: number,
    offset: number,
    searchQuery: string | null,
    packageName: string | null,
    fromTimestamp: number | null,
    toTimestamp: number | null,
    eventType: string | null,
    sortOrder: string | null,
  ): Promise<NativeNotificationRecord[]>;
  getNotificationsWithOptions(
    options: NativeNotificationQuery,
  ): Promise<NativeNotificationRecord[]>;
  getAnalyticsDashboard(
    fromTimestamp: number | null,
    toTimestamp: number | null,
    packageNames: string[] | null,
  ): Promise<NativeAnalyticsDashboard>;
  getNotificationById(id: string): Promise<NativeNotificationRecord | null>;
  getNotificationEvents(notificationKey: string): Promise<NativeNotificationEvent[]>;
  getNotificationEventsByRecordId(
    notificationRecordId: string,
  ): Promise<NativeNotificationEvent[]>;
  getNotificationMessages(notificationRecordId: string): Promise<NativeNotificationMessage[]>;
  getApplicationList(): Promise<NativeMonitoredApp[]>;
  getInstalledAndMonitoredApps(): Promise<NativeMonitoredApp[]>;
  setApplicationExcluded(packageName: string, isExcluded: boolean): Promise<boolean>;
  setApplicationRedactPreviews(
    packageName: string,
    redactPreviews: boolean,
  ): Promise<boolean>;
  getAppIcon(packageName: string): Promise<string | null>;
  getNotificationCount(): Promise<number>;
  getTodayNotificationCount(): Promise<number>;
  deleteNotification(id: string): Promise<boolean>;
  permanentlyRedactNotification(id: string): Promise<boolean>;
  deleteNotificationsByPackage(packageName: string): Promise<number>;
  deleteNotificationsOlderThan(cutoffTimestampMs: number): Promise<number>;
  clearAllNotifications(): Promise<number>;
  getStorageStats(): Promise<NativeStorageStats>;
  getOnboardingCompleted(): boolean;
  setOnboardingCompleted(completed: boolean): void;
  getPrivacySettings(): Promise<NativePrivacySettings>;
  setPrivacySettings(
    retentionDays: number | null,
    redactOtpInUi: boolean | null,
    hideSensitivePreviews: boolean | null,
    biometricLockEnabled: boolean | null,
  ): Promise<NativePrivacySettings>;
  runRetentionCleanupNow(): Promise<number>;
  checkBiometricAvailability(): Promise<NativeBiometricAvailability>;
  authenticateBiometric(
    title: string,
    subtitle: string,
  ): Promise<NativeBiometricAuthResult>;
  exportBackupToDevice(
    fileName: string,
    packageNames: string[] | null,
    fromTimestamp: number | null,
    toTimestamp: number | null,
    password: string | null,
  ): Promise<NativeBackupExportResult>;
  shareBackupExport(
    fileName: string,
    packageNames: string[] | null,
    fromTimestamp: number | null,
    toTimestamp: number | null,
    password: string | null,
  ): Promise<NativeBackupExportResult>;
  pickBackupFile(): Promise<NativePickBackupResult>;
  previewBackupFile(
    uriString: string,
    password: string | null,
  ): Promise<NativeBackupPreviewResult>;
  importBackupFile(
    uriString: string,
    mode: 'merge' | 'replace',
    password: string | null,
  ): Promise<NativeBackupImportResult>;
}

const nativeModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<NotificationBridgeNativeModule>('NotificationBridge')
    : null;

const EMPTY_STORAGE_STATS: NativeStorageStats = {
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

const DEFAULT_PRIVACY_SETTINGS: NativePrivacySettings = {
  retentionDays: 0,
  redactOtpInUi: false,
  hideSensitivePreviews: false,
  biometricLockEnabled: false,
  lastRetentionCleanupAt: 0,
};

export const NotificationBridge = {
  isLinked(): boolean {
    return nativeModule !== null;
  },

  async getPermissionStatus(): Promise<NativePermissionStatus> {
    if (!nativeModule) {
      return {
        isNativeModuleLinked: false,
        hasNotificationAccess: false,
        isServiceRunning: false,
        isListenerConnected: false,
      };
    }
    try {
      return await nativeModule.getPermissionStatus();
    } catch {
      return {
        isNativeModuleLinked: true,
        hasNotificationAccess: false,
        isServiceRunning: false,
        isListenerConnected: false,
      };
    }
  },

  async getListenerStatus(): Promise<NativeListenerStatus> {
    if (Platform.OS !== 'android') {
      return {
        isNativeModuleLinked: false,
        hasNotificationAccess: false,
        isServiceRunning: false,
        isListenerConnected: false,
        reason: 'NotificationListenerService is supported on Android only.',
      };
    }

    if (!nativeModule) {
      return {
        isNativeModuleLinked: false,
        hasNotificationAccess: false,
        isServiceRunning: false,
        isListenerConnected: false,
        reason:
          'Native module NotificationBridge is not linked. Run an Android development or release APK build.',
      };
    }

    try {
      return await nativeModule.getListenerStatus();
    } catch {
      return {
        isNativeModuleLinked: true,
        hasNotificationAccess: false,
        isServiceRunning: false,
        isListenerConnected: false,
        reason: 'Unable to query NotificationListenerService status.',
      };
    }
  },

  async openNotificationSettings(): Promise<OpenAccessSettingsResult> {
    if (Platform.OS !== 'android') {
      return { opened: false, reason: 'unsupported_platform' };
    }
    if (!nativeModule) {
      return { opened: false, reason: 'native_module_not_linked' };
    }
    try {
      return await nativeModule.openNotificationSettings();
    } catch {
      return { opened: false, reason: 'intent_failed' };
    }
  },

  async getDatabaseSecurityStatus(): Promise<NativeDatabaseSecurityStatus> {
    if (!nativeModule) {
      return {
        isEncrypted: false,
        keyAlias: 'xnotisave_db_master_key_v1',
        hasKeyMaterial: false,
        isReady: false,
        errorCode: 'NATIVE_MODULE_NOT_LINKED',
        errorMessage: 'Encrypted SQLCipher Room database is available only on Android builds.',
      };
    }
    try {
      return await nativeModule.getDatabaseSecurityStatus();
    } catch {
      return {
        isEncrypted: false,
        keyAlias: 'xnotisave_db_master_key_v1',
        hasKeyMaterial: false,
        isReady: false,
        errorCode: 'BRIDGE_ERROR',
        errorMessage: 'Failed to inspect database encryption status.',
      };
    }
  },

  async getNotifications(
    query: NativeNotificationQuery = {},
  ): Promise<NativeNotificationRecord[]> {
    if (!nativeModule) {
      return [];
    }
    try {
      return await nativeModule.getNotificationsWithOptions({
        limit: query.limit ?? 30,
        offset: query.offset ?? 0,
        searchQuery: query.searchQuery,
        packageName: query.packageName,
        packageNames: query.packageNames,
        fromTimestamp: query.fromTimestamp,
        toTimestamp: query.toTimestamp,
        eventType: query.eventType,
        sortOrder: query.sortOrder ?? 'newest',
        weekdayIndex: query.weekdayIndex ?? null,
        hourOfDay: query.hourOfDay ?? null,
      });
    } catch {
      return [];
    }
  },

  async getAnalyticsDashboard(options: {
    fromTimestamp: number | null;
    toTimestamp: number | null;
    packageNames: string[] | null;
  }): Promise<NativeAnalyticsDashboard | null> {
    if (!nativeModule) {
      return null;
    }
    try {
      return await nativeModule.getAnalyticsDashboard(
        options.fromTimestamp,
        options.toTimestamp,
        options.packageNames,
      );
    } catch {
      return null;
    }
  },

  async getNotificationById(id: string): Promise<NativeNotificationRecord | null> {
    if (!nativeModule) return null;
    try {
      return await nativeModule.getNotificationById(id);
    } catch {
      return null;
    }
  },

  async getNotificationEvents(
    notificationKey: string,
  ): Promise<NativeNotificationEvent[]> {
    if (!nativeModule) return [];
    try {
      return await nativeModule.getNotificationEvents(notificationKey);
    } catch {
      return [];
    }
  },

  async getNotificationEventsByRecordId(
    notificationRecordId: string,
  ): Promise<NativeNotificationEvent[]> {
    if (!nativeModule) return [];
    try {
      return await nativeModule.getNotificationEventsByRecordId(notificationRecordId);
    } catch {
      return [];
    }
  },

  async getNotificationMessages(
    notificationRecordId: string,
  ): Promise<NativeNotificationMessage[]> {
    if (!nativeModule) return [];
    try {
      return await nativeModule.getNotificationMessages(notificationRecordId);
    } catch {
      return [];
    }
  },

  async getApplicationList(): Promise<NativeMonitoredApp[]> {
    if (!nativeModule) return [];
    try {
      return await nativeModule.getApplicationList();
    } catch {
      return [];
    }
  },

  async getInstalledAndMonitoredApps(): Promise<NativeMonitoredApp[]> {
    if (!nativeModule) return [];
    try {
      return await nativeModule.getInstalledAndMonitoredApps();
    } catch {
      return [];
    }
  },

  async setApplicationExcluded(
    packageName: string,
    isExcluded: boolean,
  ): Promise<boolean> {
    if (!nativeModule) return false;
    try {
      return await nativeModule.setApplicationExcluded(packageName, isExcluded);
    } catch {
      return false;
    }
  },

  async setApplicationRedactPreviews(
    packageName: string,
    redactPreviews: boolean,
  ): Promise<boolean> {
    if (!nativeModule) return false;
    try {
      return await nativeModule.setApplicationRedactPreviews(packageName, redactPreviews);
    } catch {
      return false;
    }
  },

  async getAppIcon(packageName: string): Promise<string | null> {
    if (!nativeModule) return null;
    try {
      return await nativeModule.getAppIcon(packageName);
    } catch {
      return null;
    }
  },

  async getNotificationCount(): Promise<number> {
    if (!nativeModule) return 0;
    try {
      return await nativeModule.getNotificationCount();
    } catch {
      return 0;
    }
  },

  async getTodayNotificationCount(): Promise<number> {
    if (!nativeModule) return 0;
    try {
      return await nativeModule.getTodayNotificationCount();
    } catch {
      return 0;
    }
  },

  async deleteNotification(id: string): Promise<boolean> {
    if (!nativeModule) return false;
    try {
      return await nativeModule.deleteNotification(id);
    } catch {
      return false;
    }
  },

  async permanentlyRedactNotification(id: string): Promise<boolean> {
    if (!nativeModule) return false;
    try {
      return await nativeModule.permanentlyRedactNotification(id);
    } catch {
      return false;
    }
  },

  async deleteNotificationsByPackage(packageName: string): Promise<number> {
    if (!nativeModule) return 0;
    try {
      return await nativeModule.deleteNotificationsByPackage(packageName);
    } catch {
      return 0;
    }
  },

  async deleteNotificationsOlderThan(cutoffTimestampMs: number): Promise<number> {
    if (!nativeModule) return 0;
    try {
      return await nativeModule.deleteNotificationsOlderThan(cutoffTimestampMs);
    } catch {
      return 0;
    }
  },

  async clearAllNotifications(): Promise<number> {
    if (!nativeModule) return 0;
    try {
      return await nativeModule.clearAllNotifications();
    } catch {
      return 0;
    }
  },

  async getStorageStats(): Promise<NativeStorageStats> {
    if (!nativeModule) return EMPTY_STORAGE_STATS;
    try {
      return await nativeModule.getStorageStats();
    } catch {
      return EMPTY_STORAGE_STATS;
    }
  },

  getOnboardingCompleted(): boolean {
    if (!nativeModule) return false;
    try {
      return Boolean(nativeModule.getOnboardingCompleted());
    } catch {
      return false;
    }
  },

  setOnboardingCompleted(completed: boolean): void {
    if (!nativeModule) return;
    try {
      nativeModule.setOnboardingCompleted(completed);
    } catch {
      // Ignore in non-native runtime
    }
  },

  async getPrivacySettings(): Promise<NativePrivacySettings> {
    if (!nativeModule) return DEFAULT_PRIVACY_SETTINGS;
    try {
      return await nativeModule.getPrivacySettings();
    } catch {
      return DEFAULT_PRIVACY_SETTINGS;
    }
  },

  async setPrivacySettings(
    partial: Partial<Omit<NativePrivacySettings, 'lastRetentionCleanupAt'>>,
  ): Promise<NativePrivacySettings> {
    if (!nativeModule) return DEFAULT_PRIVACY_SETTINGS;
    try {
      return await nativeModule.setPrivacySettings(
        partial.retentionDays ?? null,
        partial.redactOtpInUi ?? null,
        partial.hideSensitivePreviews ?? null,
        partial.biometricLockEnabled ?? null,
      );
    } catch {
      return DEFAULT_PRIVACY_SETTINGS;
    }
  },

  async runRetentionCleanupNow(): Promise<number> {
    if (!nativeModule) return 0;
    try {
      return await nativeModule.runRetentionCleanupNow();
    } catch {
      return 0;
    }
  },

  async checkBiometricAvailability(): Promise<NativeBiometricAvailability> {
    if (!nativeModule) {
      return {
        available: false,
        statusCode: -1,
        reason: 'Biometric authentication requires the native Android build.',
      };
    }
    try {
      return await nativeModule.checkBiometricAvailability();
    } catch {
      return {
        available: false,
        statusCode: -1,
        reason: 'Unable to check biometric availability.',
      };
    }
  },

  async authenticateBiometric(
    title: string,
    subtitle: string,
  ): Promise<NativeBiometricAuthResult> {
    if (!nativeModule) {
      return {
        authenticated: false,
        errorMessage: 'Native authentication unavailable.',
      };
    }
    try {
      return await nativeModule.authenticateBiometric(title, subtitle);
    } catch {
      return {
        authenticated: false,
        errorMessage: 'Authentication prompt failed.',
      };
    }
  },

  async exportBackupToDevice(options: {
    fileName: string;
    packageNames?: string[] | null;
    fromTimestamp?: number | null;
    toTimestamp?: number | null;
    password?: string | null;
  }): Promise<NativeBackupExportResult> {
    if (!nativeModule) {
      return {
        saved: false,
        error: 'JSON backup export requires the Android build.',
      };
    }
    try {
      return await nativeModule.exportBackupToDevice(
        options.fileName,
        options.packageNames ?? null,
        options.fromTimestamp ?? null,
        options.toTimestamp ?? null,
        options.password ?? null,
      );
    } catch {
      return { saved: false, error: 'Failed to export backup file.' };
    }
  },

  async shareBackupExport(options: {
    fileName: string;
    packageNames?: string[] | null;
    fromTimestamp?: number | null;
    toTimestamp?: number | null;
    password?: string | null;
  }): Promise<NativeBackupExportResult> {
    if (!nativeModule) {
      return {
        shared: false,
        error: 'Backup share sheet requires the Android build.',
      };
    }
    try {
      return await nativeModule.shareBackupExport(
        options.fileName,
        options.packageNames ?? null,
        options.fromTimestamp ?? null,
        options.toTimestamp ?? null,
        options.password ?? null,
      );
    } catch {
      return { shared: false, error: 'Failed to prepare backup for sharing.' };
    }
  },

  async pickBackupFile(): Promise<NativePickBackupResult> {
    if (!nativeModule) {
      return {
        cancelled: true,
        error: 'Backup file picker requires the Android build.',
      };
    }
    try {
      return await nativeModule.pickBackupFile();
    } catch {
      return { cancelled: true, error: 'Unable to open file picker.' };
    }
  },

  async previewBackupFile(
    uriString: string,
    password: string | null = null,
  ): Promise<NativeBackupPreviewResult> {
    if (!nativeModule) {
      return {
        valid: false,
        requiresPassphrase: false,
        error: 'Backup preview requires the Android build.',
        formatVersion: 0,
        encrypted: false,
        exportedAt: 0,
        totalRecordsInFile: 0,
        newRecordsCount: 0,
        duplicateRecordsCount: 0,
        totalEventsInFile: 0,
        newEventsCount: 0,
        duplicateEventsCount: 0,
        totalMessagesInFile: 0,
        appsCount: 0,
        excludedAppsCount: 0,
        maskedAppsCount: 0,
        skippedInvalidCount: 0,
      };
    }
    try {
      return await nativeModule.previewBackupFile(uriString, password);
    } catch {
      return {
        valid: false,
        requiresPassphrase: false,
        error: 'Unable to parse backup file.',
        formatVersion: 0,
        encrypted: false,
        exportedAt: 0,
        totalRecordsInFile: 0,
        newRecordsCount: 0,
        duplicateRecordsCount: 0,
        totalEventsInFile: 0,
        newEventsCount: 0,
        duplicateEventsCount: 0,
        totalMessagesInFile: 0,
        appsCount: 0,
        excludedAppsCount: 0,
        maskedAppsCount: 0,
        skippedInvalidCount: 0,
      };
    }
  },

  async importBackupFile(
    uriString: string,
    mode: 'merge' | 'replace',
    password: string | null = null,
  ): Promise<NativeBackupImportResult> {
    if (!nativeModule) {
      return {
        success: false,
        error: 'Backup import requires the Android build.',
        mode,
        importedRecords: 0,
        skippedDuplicateRecords: 0,
        importedEvents: 0,
        skippedDuplicateEvents: 0,
        importedMessages: 0,
        restoredAppRulesCount: 0,
        skippedInvalidCount: 0,
      };
    }
    try {
      return await nativeModule.importBackupFile(uriString, mode, password);
    } catch {
      return {
        success: false,
        error: 'Backup import failed.',
        mode,
        importedRecords: 0,
        skippedDuplicateRecords: 0,
        importedEvents: 0,
        skippedDuplicateEvents: 0,
        importedMessages: 0,
        restoredAppRulesCount: 0,
        skippedInvalidCount: 0,
      };
    }
  },

  addNotificationCapturedListener(
    listener: (payload: NotificationCapturedEventPayload) => void,
  ): BridgeSubscription {
    if (!nativeModule) {
      return { remove: () => {} };
    }
    return nativeModule.addListener('onNotificationCaptured', listener);
  },

  addListenerStatusChangedListener(
    listener: (payload: ListenerStatusChangedEventPayload) => void,
  ): BridgeSubscription {
    if (!nativeModule) {
      return { remove: () => {} };
    }
    return nativeModule.addListener('onListenerStatusChanged', listener);
  },
};

import { NotificationBridge } from '@modules/notification-bridge';

import {
  AnalyticsDashboardData,
  ArchiveSummaryMetrics,
  BackupExportResult,
  BackupImportMode,
  BackupImportResult,
  BackupPreviewResult,
  BiometricAvailability,
  DatabaseSecurityStatus,
  MonitoredAppRecord,
  NotificationEventRecord,
  NotificationFilter,
  NotificationMessageRecord,
  NotificationRecord,
  PrivacySettings,
  StorageStats,
} from '@/types/notification';
import { getDateRangeBounds } from '@/utils/date';

export const notificationArchiveService = {
  isNativeLinked(): boolean {
    return NotificationBridge.isLinked();
  },

  async queryNotifications(
    filter: NotificationFilter,
    limit: number,
    offset: number,
  ): Promise<NotificationRecord[]> {
    const { fromTimestamp, toTimestamp } = getDateRangeBounds(
      filter.dateRange,
      filter.customFromTimestamp,
      filter.customToTimestamp,
    );

    return NotificationBridge.getNotifications({
      limit,
      offset,
      searchQuery: filter.searchQuery,
      packageName: filter.packageName,
      packageNames: filter.packageNames,
      fromTimestamp: fromTimestamp ?? undefined,
      toTimestamp: toTimestamp ?? undefined,
      eventType: filter.eventType,
      sortOrder: filter.sortOrder,
      weekdayIndex: filter.weekdayIndex ?? null,
      hourOfDay: filter.hourOfDay ?? null,
    });
  },

  async getAnalyticsDashboard(options: {
    fromTimestamp: number | null;
    toTimestamp: number | null;
    packageNames: string[] | null;
  }): Promise<AnalyticsDashboardData | null> {
    return NotificationBridge.getAnalyticsDashboard(options);
  },

  async getNotificationById(id: string): Promise<NotificationRecord | null> {
    return NotificationBridge.getNotificationById(id);
  },

  async getNotificationEvents(
    notificationKey: string,
  ): Promise<NotificationEventRecord[]> {
    return NotificationBridge.getNotificationEvents(notificationKey);
  },

  async getNotificationEventsByRecordId(
    notificationRecordId: string,
  ): Promise<NotificationEventRecord[]> {
    return NotificationBridge.getNotificationEventsByRecordId(notificationRecordId);
  },

  async getNotificationMessages(
    notificationRecordId: string,
  ): Promise<NotificationMessageRecord[]> {
    return NotificationBridge.getNotificationMessages(notificationRecordId);
  },

  async getApplicationList(): Promise<MonitoredAppRecord[]> {
    return NotificationBridge.getApplicationList();
  },

  async getInstalledAndMonitoredApps(): Promise<MonitoredAppRecord[]> {
    return NotificationBridge.getInstalledAndMonitoredApps();
  },

  async setApplicationExcluded(
    packageName: string,
    isExcluded: boolean,
  ): Promise<boolean> {
    return NotificationBridge.setApplicationExcluded(packageName, isExcluded);
  },

  async setApplicationRedactPreviews(
    packageName: string,
    redactPreviews: boolean,
  ): Promise<boolean> {
    return NotificationBridge.setApplicationRedactPreviews(packageName, redactPreviews);
  },

  async getAppIcon(packageName: string): Promise<string | null> {
    return NotificationBridge.getAppIcon(packageName);
  },

  async getSummaryMetrics(): Promise<ArchiveSummaryMetrics> {
    const [totalSaved, todayCount, stats] = await Promise.all([
      NotificationBridge.getNotificationCount(),
      NotificationBridge.getTodayNotificationCount(),
      NotificationBridge.getStorageStats(),
    ]);

    return {
      totalSaved,
      todayCount,
      monitoredAppsCount: stats.includedAppCount,
      representedAppsCount: stats.representedAppCount,
    };
  },

  async deleteNotification(id: string): Promise<boolean> {
    return NotificationBridge.deleteNotification(id);
  },

  async permanentlyRedactNotification(id: string): Promise<boolean> {
    return NotificationBridge.permanentlyRedactNotification(id);
  },

  async deleteNotificationsByPackage(packageName: string): Promise<number> {
    return NotificationBridge.deleteNotificationsByPackage(packageName);
  },

  async deleteNotificationsOlderThan(cutoffTimestampMs: number): Promise<number> {
    return NotificationBridge.deleteNotificationsOlderThan(cutoffTimestampMs);
  },

  async clearAllNotifications(): Promise<number> {
    return NotificationBridge.clearAllNotifications();
  },

  async getStorageStats(): Promise<StorageStats> {
    return NotificationBridge.getStorageStats();
  },

  async getDatabaseSecurityStatus(): Promise<DatabaseSecurityStatus> {
    return NotificationBridge.getDatabaseSecurityStatus();
  },

  async getPrivacySettings(): Promise<PrivacySettings> {
    return NotificationBridge.getPrivacySettings();
  },

  async setPrivacySettings(
    partial: Partial<Omit<PrivacySettings, 'lastRetentionCleanupAt'>>,
  ): Promise<PrivacySettings> {
    return NotificationBridge.setPrivacySettings(partial);
  },

  async runRetentionCleanupNow(): Promise<number> {
    return NotificationBridge.runRetentionCleanupNow();
  },

  async checkBiometricAvailability(): Promise<BiometricAvailability> {
    return NotificationBridge.checkBiometricAvailability();
  },

  async authenticateBiometric(title: string, subtitle: string) {
    return NotificationBridge.authenticateBiometric(title, subtitle);
  },

  async exportBackupToDevice(options: {
    fileName: string;
    packageNames?: string[] | null;
    fromTimestamp?: number | null;
    toTimestamp?: number | null;
    password?: string | null;
  }): Promise<BackupExportResult> {
    return NotificationBridge.exportBackupToDevice(options);
  },

  async shareBackupExport(options: {
    fileName: string;
    packageNames?: string[] | null;
    fromTimestamp?: number | null;
    toTimestamp?: number | null;
    password?: string | null;
  }): Promise<BackupExportResult> {
    return NotificationBridge.shareBackupExport(options);
  },

  async pickBackupFile() {
    return NotificationBridge.pickBackupFile();
  },

  async previewBackupFile(
    uriString: string,
    password: string | null = null,
  ): Promise<BackupPreviewResult> {
    return NotificationBridge.previewBackupFile(uriString, password);
  },

  async importBackupFile(
    uriString: string,
    mode: BackupImportMode,
    password: string | null = null,
  ): Promise<BackupImportResult> {
    return NotificationBridge.importBackupFile(uriString, mode, password);
  },
};

export type NotificationEventType = 'POSTED' | 'UPDATED' | 'REMOVED';
export type EventTypeFilter = 'ALL' | NotificationEventType;
export type SortOrder = 'newest' | 'oldest';
export type RetentionDays = 0 | 7 | 30 | 90 | 180;

export interface NotificationRecord {
  id: string;
  notificationKey: string;
  packageName: string;
  appName: string;
  notificationId: number;
  tag: string | null;
  title: string | null;
  text: string | null;
  bigText: string | null;
  textLines: string | null;
  subText: string | null;
  summaryText: string | null;
  conversationTitle: string | null;
  sender: string | null;
  category: string | null;
  channelId: string | null;
  groupKey: string | null;
  flags: number;
  postedAt: number;
  firstCapturedAt: number;
  lastUpdatedAt: number;
  isOngoing: boolean;
  isClearable: boolean;
  isSilent: boolean;
  isGroupSummary: boolean;
  isActive: boolean;
  isPermanentlyRedacted: boolean;
  latestEventType: NotificationEventType | null;
  latestEventTimestamp: number | null;
  latestRemovalReason: string | null;
}

export interface NotificationEventRecord {
  id: string;
  notificationKey: string;
  notificationRecordId: string;
  eventType: NotificationEventType;
  eventTimestamp: number;
  removalReason: string | null;
  eventPayload: string | null;
}

export interface NotificationMessageRecord {
  id: string;
  notificationRecordId: string;
  sender: string | null;
  messageText: string;
  messageTimestamp: number;
}

export interface MonitoredAppRecord {
  packageName: string;
  appName: string;
  isExcluded: boolean;
  redactPreviews: boolean;
  firstSeenAt: number;
  lastNotificationAt: number;
  notificationCount: number;
  isInstalled?: boolean;
}

export interface StorageStats {
  databaseSizeBytes: number;
  recordCount: number;
  eventCount: number;
  messageCount: number;
  appCount: number;
  includedAppCount: number;
  representedAppCount: number;
  oldestRecordTimestamp: number | null;
  availableDeviceBytes: number;
  totalDeviceBytes: number;
}

export interface DatabaseSecurityStatus {
  isEncrypted: boolean;
  keyAlias: string;
  hasKeyMaterial: boolean;
  isReady: boolean;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface PrivacySettings {
  retentionDays: number;
  redactOtpInUi: boolean;
  hideSensitivePreviews: boolean;
  biometricLockEnabled: boolean;
  lastRetentionCleanupAt: number;
}

export interface BiometricAvailability {
  available: boolean;
  statusCode: number;
  reason: string;
}

export type DateFilterOption =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'last7days'
  | 'last30days'
  | 'custom';

export type AnalyticsDateRangeOption =
  | 'today'
  | 'yesterday'
  | 'last7days'
  | 'last30days'
  | 'last90days'
  | 'thisMonth'
  | 'previousMonth'
  | 'custom';

export interface AnalyticsSeriesPoint {
  label: string;
  shortLabel: string;
  count: number;
  fromTimestamp: number;
  toTimestamp: number;
}

export interface AnalyticsAppEntry {
  packageName: string;
  appName: string;
  count: number;
  sharePercent: number;
  isInstalled: boolean;
}

export interface AnalyticsHeatmapRow {
  weekdayIndex: number;
  weekdayLabel: string;
  weekdayFullLabel: string;
  hours: number[];
}

export interface AnalyticsPeakHour {
  hour: number;
  label: string;
  shortLabel: string;
  count: number;
  sharePercent: number;
}

export interface AnalyticsDashboardData {
  totalNotifications: number;
  lifecycleEventCount: number;
  calendarDaysInRange: number;
  dailyAverage: number;
  granularity: 'hour' | 'day';
  fromTimestamp: number;
  toTimestamp: number;
  series: AnalyticsSeriesPoint[];
  appBreakdown: AnalyticsAppEntry[];
  heatmap: {
    rows: AnalyticsHeatmapRow[];
    maxCellCount: number;
  };
  weekdayVsWeekend: {
    weekdayCount: number;
    weekendCount: number;
    weekdayDays: number;
    weekendDays: number;
    weekdayDailyAverage: number;
    weekendDailyAverage: number;
    weekdaySharePercent: number;
    weekendSharePercent: number;
  };
  peakHours: AnalyticsPeakHour[];
  topAppsConcentration: {
    top3Count: number;
    totalCount: number;
    sharePercent: number;
    uniqueAppCount: number;
  };
  quietestDay: {
    dateLabel: string;
    fromTimestamp: number;
    toTimestamp: number;
    count: number;
  } | null;
  quietestDayReason: string | null;
  previousPeriod: {
    hasSufficientHistory: boolean;
    reason: string | null;
    previousTotal: number | null;
    previousDailyAverage: number | null;
    deltaCount: number | null;
    percentChange: number | null;
    fromTimestamp: number;
    toTimestamp: number;
  };
  typeBreakdown: {
    regularCount: number;
    silentCount: number;
    ongoingCount: number;
    silentAndOngoingOverlapCount: number;
    totalCount: number;
  };
}

export interface NotificationFilter {
  searchQuery: string;
  packageName: string | 'all';
  packageNames?: string[];
  dateRange: DateFilterOption;
  customFromTimestamp: number | null;
  customToTimestamp: number | null;
  eventType: EventTypeFilter;
  sortOrder: SortOrder;
  weekdayIndex?: number | null;
  hourOfDay?: number | null;
}

export interface ArchiveSummaryMetrics {
  totalSaved: number;
  todayCount: number;
  monitoredAppsCount: number;
  representedAppsCount: number;
}

export type ListenerPermissionState =
  | 'not_linked'
  | 'denied'
  | 'granted_waiting_bind'
  | 'granted'
  | 'unavailable_platform';

export interface NotificationListenerStatus {
  state: ListenerPermissionState;
  hasNotificationAccess: boolean;
  isNativeModuleLinked: boolean;
  isServiceRunning: boolean;
  isListenerConnected: boolean;
  statusLabel: string;
  statusDescription: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export type FeatureAvailability = 'active';

export type BackupImportMode = 'merge' | 'replace';

export interface BackupExportResult {
  cancelled?: boolean;
  saved?: boolean;
  shared?: boolean;
  error?: string;
  fileName?: string | null;
  formatVersion?: number;
  encrypted?: boolean;
  exportedAt?: number;
  recordCount?: number;
  eventCount?: number;
  messageCount?: number;
  appCount?: number;
  byteSize?: number;
}

export interface BackupPreviewResult {
  valid: boolean;
  requiresPassphrase: boolean;
  error: string | null;
  formatVersion: number;
  encrypted: boolean;
  exportedAt: number;
  totalRecordsInFile: number;
  newRecordsCount: number;
  duplicateRecordsCount: number;
  totalEventsInFile: number;
  newEventsCount: number;
  duplicateEventsCount: number;
  totalMessagesInFile: number;
  appsCount: number;
  excludedAppsCount: number;
  maskedAppsCount: number;
  skippedInvalidCount: number;
}

export interface BackupImportResult {
  success: boolean;
  error: string | null;
  mode: BackupImportMode;
  importedRecords: number;
  skippedDuplicateRecords: number;
  importedEvents: number;
  skippedDuplicateEvents: number;
  importedMessages: number;
  restoredAppRulesCount: number;
  skippedInvalidCount: number;
}

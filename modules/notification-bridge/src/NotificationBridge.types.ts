export type NativeBridgeEventType = 'POSTED' | 'UPDATED' | 'REMOVED';
export type NativeSortOrder = 'newest' | 'oldest';

export interface NativePermissionStatus {
  isNativeModuleLinked: boolean;
  hasNotificationAccess: boolean;
  isServiceRunning: boolean;
  isListenerConnected: boolean;
  componentName?: string;
}

export interface NativeListenerStatus {
  isNativeModuleLinked: boolean;
  hasNotificationAccess: boolean;
  isServiceRunning: boolean;
  isListenerConnected: boolean;
  reason?: string;
}

export interface OpenAccessSettingsResult {
  opened: boolean;
  reason?: 'native_module_not_linked' | 'unsupported_platform' | 'intent_failed';
}

export interface NativeNotificationRecord {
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
  latestEventType: NativeBridgeEventType | null;
  latestEventTimestamp: number | null;
  latestRemovalReason: string | null;
}

export interface NativeNotificationEvent {
  id: string;
  notificationKey: string;
  notificationRecordId: string;
  eventType: NativeBridgeEventType;
  eventTimestamp: number;
  removalReason: string | null;
  eventPayload: string | null;
}

export interface NativeNotificationMessage {
  id: string;
  notificationRecordId: string;
  sender: string | null;
  messageText: string;
  messageTimestamp: number;
}

export interface NativeMonitoredApp {
  packageName: string;
  appName: string;
  isExcluded: boolean;
  redactPreviews: boolean;
  firstSeenAt: number;
  lastNotificationAt: number;
  notificationCount: number;
  isInstalled?: boolean;
}

export interface NativeStorageStats {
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

export interface NativeDatabaseSecurityStatus {
  isEncrypted: boolean;
  keyAlias: string;
  hasKeyMaterial: boolean;
  isReady: boolean;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface NativePrivacySettings {
  retentionDays: number;
  redactOtpInUi: boolean;
  hideSensitivePreviews: boolean;
  biometricLockEnabled: boolean;
  lastRetentionCleanupAt: number;
}

export interface NativeBiometricAvailability {
  available: boolean;
  statusCode: number;
  reason: string;
}

export interface NativeBiometricAuthResult {
  authenticated: boolean;
  errorMessage: string | null;
}

export interface NativeNotificationQuery {
  limit?: number;
  offset?: number;
  searchQuery?: string;
  packageName?: string;
  fromTimestamp?: number;
  toTimestamp?: number;
  eventType?: 'ALL' | NativeBridgeEventType;
  sortOrder?: NativeSortOrder;
}

export interface NotificationCapturedEventPayload {
  recordId: string;
  packageName: string;
  eventType: NativeBridgeEventType;
}

export interface ListenerStatusChangedEventPayload {
  isConnected: boolean;
  hasNotificationAccess: boolean;
}

export interface BridgeSubscription {
  remove: () => void;
}

export interface NativeBackupExportResult {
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

export interface NativePickBackupResult {
  cancelled: boolean;
  uri?: string;
  fileName?: string;
  error?: string;
}

export interface NativeBackupPreviewResult {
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

export interface NativeBackupImportResult {
  success: boolean;
  error: string | null;
  mode: 'merge' | 'replace';
  importedRecords: number;
  skippedDuplicateRecords: number;
  importedEvents: number;
  skippedDuplicateEvents: number;
  importedMessages: number;
  restoredAppRulesCount: number;
  skippedInvalidCount: number;
}

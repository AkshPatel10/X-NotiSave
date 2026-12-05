const REMOVAL_REASON_LABELS: Record<string, string> = {
  USER_CLICKED: 'Opened by user',
  USER_DISMISSED: 'Dismissed by user',
  USER_CLEARED_ALL: 'Cleared all notifications',
  SYSTEM_ERROR: 'Removed due to system error',
  PACKAGE_CHANGED: 'App updated or changed',
  USER_STOPPED: 'User profile stopped',
  APP_NOTIFICATIONS_BLOCKED: 'App notifications blocked',
  CANCELLED_BY_APP: 'Cancelled by source app',
  CANCELLED_ALL_BY_APP: 'Cleared by source app',
  CANCELLED_BY_LISTENER: 'Cancelled by listener',
  CANCELLED_ALL_BY_LISTENER: 'Cleared by listener',
  GROUP_SUMMARY_CANCELLED: 'Group summary dismissed',
  GROUP_OPTIMIZED: 'Collapsed into group',
  PACKAGE_SUSPENDED: 'App suspended',
  PROFILE_TURNED_OFF: 'Work profile turned off',
  UNAUTOBUNDLED: 'Unbundled from group',
  CHANNEL_BLOCKED: 'Notification channel blocked',
  CHANNEL_REMOVED: 'Notification channel removed',
  APP_DATA_CLEARED: 'App data cleared',
  LOCKDOWN_MODE: 'Lockdown mode active',
  SNOOZED: 'Snoozed by user',
  TIMED_OUT: 'Notification timed out',
  UNSPECIFIED: 'Removed by system',
};

export function formatRemovalReason(reason: string | null | undefined): string {
  if (!reason) {
    return 'Removed by system';
  }
  return REMOVAL_REASON_LABELS[reason] ?? reason.replaceAll('_', ' ').toLowerCase();
}


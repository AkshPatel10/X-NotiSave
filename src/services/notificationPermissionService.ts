import { Platform } from 'react-native';
import { NotificationBridge } from '@modules/notification-bridge';

import { NotificationListenerStatus } from '@/types/notification';

export const notificationPermissionService = {
  async getStatus(): Promise<NotificationListenerStatus> {
    if (Platform.OS !== 'android') {
      return {
        state: 'unavailable_platform',
        hasNotificationAccess: false,
        isNativeModuleLinked: false,
        isServiceRunning: false,
        isListenerConnected: false,
        statusLabel: 'Android Device Required',
        statusDescription:
          'Android NotificationListenerService only runs on physical or emulated Android devices via a custom development build.',
      };
    }

    const [perm, listener] = await Promise.all([
      NotificationBridge.getPermissionStatus(),
      NotificationBridge.getListenerStatus(),
    ]);

    if (!perm.isNativeModuleLinked) {
      return {
        state: 'not_linked',
        hasNotificationAccess: false,
        isNativeModuleLinked: false,
        isServiceRunning: false,
        isListenerConnected: false,
        statusLabel: 'Native Module Not Linked',
        statusDescription:
          'This runtime does not include the native NotificationBridge module. Build and run an Android development build instead of Expo Go.',
      };
    }

    if (!perm.hasNotificationAccess) {
      return {
        state: 'denied',
        hasNotificationAccess: false,
        isNativeModuleLinked: true,
        isServiceRunning: false,
        isListenerConnected: false,
        statusLabel: 'Notification Access Required',
        statusDescription:
          'Grant Notification Access to X NotiSave in Android Settings to start capturing notifications locally.',
      };
    }

    if (!listener.isListenerConnected) {
      return {
        state: 'granted_waiting_bind',
        hasNotificationAccess: true,
        isNativeModuleLinked: true,
        isServiceRunning: false,
        isListenerConnected: false,
        statusLabel: 'Access Granted • Awaiting System Bind',
        statusDescription:
          'Notification Access is enabled. Waiting for Android to bind XNotiSaveListenerService.',
      };
    }

    return {
      state: 'granted',
      hasNotificationAccess: true,
      isNativeModuleLinked: true,
      isServiceRunning: true,
      isListenerConnected: true,
      statusLabel: 'Listener Connected',
      statusDescription:
        'XNotiSaveListenerService is active and archiving notifications locally into Room SQLite.',
    };
  },

  async openAndroidNotificationSettings() {
    return NotificationBridge.openNotificationSettings();
  },
};

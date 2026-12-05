import { NotificationBridge } from '@modules/notification-bridge';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { notificationPermissionService } from '@/services/notificationPermissionService';
import { NotificationListenerStatus } from '@/types/notification';

const INITIAL_STATUS: NotificationListenerStatus = {
  state: 'not_linked',
  hasNotificationAccess: false,
  isNativeModuleLinked: false,
  isServiceRunning: false,
  isListenerConnected: false,
  statusLabel: 'Checking status…',
  statusDescription: 'Inspecting Android NotificationListenerService status.',
};

function isSameStatus(
  a: NotificationListenerStatus,
  b: NotificationListenerStatus,
): boolean {
  return (
    a.state === b.state &&
    a.hasNotificationAccess === b.hasNotificationAccess &&
    a.isNativeModuleLinked === b.isNativeModuleLinked &&
    a.isServiceRunning === b.isServiceRunning &&
    a.isListenerConnected === b.isListenerConnected &&
    a.statusLabel === b.statusLabel &&
    a.statusDescription === b.statusDescription
  );
}

export function useNotificationPermission() {
  const [status, setStatus] = useState<NotificationListenerStatus>(INITIAL_STATUS);
  const [isChecking, setIsChecking] = useState(true);

  const refresh = useCallback(async () => {
    setIsChecking(true);
    try {
      const next = await notificationPermissionService.getStatus();
      setStatus((prev) => (isSameStatus(prev, next) ? prev : next));
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const next = await notificationPermissionService.getStatus();
      if (active) {
        setStatus((prev) => (isSameStatus(prev, next) ? prev : next));
        setIsChecking(false);
      }
    };

    void load();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void load();
      }
    });

    const bridgeSub = NotificationBridge.addListenerStatusChangedListener(() => {
      void load();
    });

    return () => {
      active = false;
      appStateSub.remove();
      bridgeSub.remove();
    };
  }, []);

  return {
    status,
    isChecking,
    refresh,
    openSettings: notificationPermissionService.openAndroidNotificationSettings,
  };
}

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { notificationArchiveService } from '@/services/notificationArchiveService';
import { DatabaseSecurityStatus, PrivacySettings } from '@/types/notification';

const DEFAULT_SETTINGS: PrivacySettings = {
  retentionDays: 0,
  redactOtpInUi: false,
  hideSensitivePreviews: false,
  biometricLockEnabled: false,
  lastRetentionCleanupAt: 0,
};

const DEFAULT_DB_STATUS: DatabaseSecurityStatus = {
  isEncrypted: false,
  keyAlias: 'xnotisave_db_master_key_v1',
  hasKeyMaterial: false,
  isReady: true,
  errorCode: null,
  errorMessage: null,
};

interface PrivacySettingsContextValue {
  privacySettings: PrivacySettings;
  databaseSecurity: DatabaseSecurityStatus;
  isLocked: boolean;
  isAuthenticating: boolean;
  authError: string | null;
  updatePrivacySettings: (
    partial: Partial<Omit<PrivacySettings, 'lastRetentionCleanupAt'>>,
  ) => Promise<PrivacySettings>;
  unlockArchive: () => Promise<boolean>;
  refreshSecurityAndPrivacy: () => Promise<void>;
}

const PrivacySettingsContext = createContext<PrivacySettingsContextValue | null>(null);

export function PrivacySettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [privacySettings, setPrivacySettings] =
    useState<PrivacySettings>(DEFAULT_SETTINGS);
  const [databaseSecurity, setDatabaseSecurity] =
    useState<DatabaseSecurityStatus>(DEFAULT_DB_STATUS);
  const [isLocked, setIsLocked] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const lockEnabledRef = useRef(false);
  const isAuthenticatingRef = useRef(false);

  useEffect(() => {
    lockEnabledRef.current = privacySettings.biometricLockEnabled;
  }, [privacySettings.biometricLockEnabled]);

  useEffect(() => {
    let active = true;

    void Promise.all([
      notificationArchiveService.getPrivacySettings(),
      notificationArchiveService.getDatabaseSecurityStatus(),
    ]).then(([loadedSettings, dbStatus]) => {
      if (!active) return;
      setPrivacySettings(loadedSettings);
      setDatabaseSecurity(dbStatus);
      if (loadedSettings.biometricLockEnabled) {
        setIsLocked(true);
      }
    });

    const sub = AppState.addEventListener('change', (nextState) => {
      if (
        nextState === 'background' &&
        lockEnabledRef.current &&
        !isAuthenticatingRef.current
      ) {
        setIsLocked(true);
        setAuthError(null);
      }
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const refreshSecurityAndPrivacy = useCallback(async () => {
    const [loadedSettings, dbStatus] = await Promise.all([
      notificationArchiveService.getPrivacySettings(),
      notificationArchiveService.getDatabaseSecurityStatus(),
    ]);
    setPrivacySettings(loadedSettings);
    setDatabaseSecurity(dbStatus);
  }, []);

  const updatePrivacySettings = useCallback(
    async (partial: Partial<Omit<PrivacySettings, 'lastRetentionCleanupAt'>>) => {
      const updated = await notificationArchiveService.setPrivacySettings(partial);
      setPrivacySettings(updated);
      if (partial.biometricLockEnabled === false) {
        setIsLocked(false);
        setAuthError(null);
      }
      return updated;
    },
    [],
  );

  const unlockArchive = useCallback(async () => {
    if (isAuthenticatingRef.current) return false;

    isAuthenticatingRef.current = true;
    setIsAuthenticating(true);
    setAuthError(null);

    try {
      const res = await notificationArchiveService.authenticateBiometric(
        'Unlock X NotiSave',
        'Verify your identity to access your local notification archive',
      );
      if (res.authenticated) {
        setIsLocked(false);
        setAuthError(null);
        return true;
      }
      setAuthError(res.errorMessage ?? 'Authentication cancelled.');
      return false;
    } finally {
      isAuthenticatingRef.current = false;
      setIsAuthenticating(false);
    }
  }, []);

  const value = useMemo<PrivacySettingsContextValue>(
    () => ({
      privacySettings,
      databaseSecurity,
      isLocked,
      isAuthenticating,
      authError,
      updatePrivacySettings,
      unlockArchive,
      refreshSecurityAndPrivacy,
    }),
    [
      privacySettings,
      databaseSecurity,
      isLocked,
      isAuthenticating,
      authError,
      updatePrivacySettings,
      unlockArchive,
      refreshSecurityAndPrivacy,
    ],
  );

  return (
    <PrivacySettingsContext.Provider value={value}>
      {children}
    </PrivacySettingsContext.Provider>
  );
}

export function usePrivacySettings(): PrivacySettingsContextValue {
  const ctx = useContext(PrivacySettingsContext);
  if (!ctx) {
    throw new Error('usePrivacySettings must be used inside PrivacySettingsProvider');
  }
  return ctx;
}


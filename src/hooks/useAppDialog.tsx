import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

import {
  AppDialogConfig,
  AppDialogModal,
  DialogTone,
} from '@/components/AppDialog';

interface AlertOptions {
  title: string;
  message: string;
  tone?: DialogTone;
  confirmLabel?: string;
}

interface ConfirmOptions {
  title: string;
  message: string;
  tone?: DialogTone;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
}

interface AppDialogContextValue {
  showAlert: (options: AlertOptions) => void;
  showConfirm: (options: ConfirmOptions) => void;
}

const AppDialogContext = createContext<AppDialogContextValue | null>(null);

export function AppDialogProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  const showAlert = useCallback((options: AlertOptions) => {
    setDialog({
      title: options.title,
      message: options.message,
      tone: options.tone ?? 'info',
      confirmLabel: options.confirmLabel ?? 'OK',
      showCancel: false,
    });
  }, []);

  const showConfirm = useCallback((options: ConfirmOptions) => {
    setDialog({
      title: options.title,
      message: options.message,
      tone: options.tone ?? 'warning',
      confirmLabel: options.confirmLabel ?? 'Confirm',
      cancelLabel: options.cancelLabel ?? 'Cancel',
      showCancel: true,
      onConfirm: options.onConfirm,
      onCancel: options.onCancel,
    });
  }, []);

  const value = useMemo(
    () => ({ showAlert, showConfirm }),
    [showAlert, showConfirm],
  );

  return (
    <AppDialogContext.Provider value={value}>
      {children}
      <AppDialogModal dialog={dialog} onDismiss={() => setDialog(null)} />
    </AppDialogContext.Provider>
  );
}

export function useAppDialog(): AppDialogContextValue {
  const ctx = useContext(AppDialogContext);
  if (!ctx) {
    throw new Error('useAppDialog must be used inside AppDialogProvider');
  }
  return ctx;
}


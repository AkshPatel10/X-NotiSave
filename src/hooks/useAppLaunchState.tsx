import React, { createContext, useContext, useMemo, useState } from 'react';

interface AppLaunchContextValue {
  hasCompletedOnboarding: boolean;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
}

const AppLaunchContext = createContext<AppLaunchContextValue | null>(null);

export function AppLaunchProvider({ children }: { children: React.ReactNode }) {
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);

  const value = useMemo<AppLaunchContextValue>(
    () => ({
      hasCompletedOnboarding,
      completeOnboarding: () => setHasCompletedOnboarding(true),
      resetOnboarding: () => setHasCompletedOnboarding(false),
    }),
    [hasCompletedOnboarding],
  );

  return (
    <AppLaunchContext.Provider value={value}>{children}</AppLaunchContext.Provider>
  );
}

export function useAppLaunchState(): AppLaunchContextValue {
  const ctx = useContext(AppLaunchContext);
  if (!ctx) {
    throw new Error('useAppLaunchState must be used inside AppLaunchProvider');
  }
  return ctx;
}


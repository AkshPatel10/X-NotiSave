import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ArchiveLockOverlay } from '@/components/ArchiveLockOverlay';
import { AppDialogProvider } from '@/hooks/useAppDialog';
import { AppLaunchProvider, useAppLaunchState } from '@/hooks/useAppLaunchState';
import { useAppTheme } from '@/hooks/useAppTheme';
import { PrivacySettingsProvider } from '@/hooks/usePrivacySettings';
import { AppThemeProvider } from '@/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { resolvedScheme } = useAppTheme();
  const { hasCompletedOnboarding } = useAppLaunchState();

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Protected guard={hasCompletedOnboarding}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="apps" />
          <Stack.Screen name="privacy" />
          <Stack.Screen name="storage" />
          <Stack.Screen name="backup" />
        </Stack.Protected>
        <Stack.Protected guard={!hasCompletedOnboarding}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
      </Stack>
      {hasCompletedOnboarding ? <ArchiveLockOverlay /> : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AppLaunchProvider>
          <PrivacySettingsProvider>
            <AppDialogProvider>
              <RootNavigator />
            </AppDialogProvider>
          </PrivacySettingsProvider>
        </AppLaunchProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

import { NotificationBridge } from '@modules/notification-bridge';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { notificationArchiveService } from '@/services/notificationArchiveService';
import {
  AnalyticsDashboardData,
  AnalyticsDateRangeOption,
  MonitoredAppRecord,
  StorageStats,
} from '@/types/notification';
import { getAnalyticsDateRangeBounds } from '@/utils/date';

const EMPTY_STORAGE: StorageStats = {
  databaseSizeBytes: 0,
  recordCount: 0,
  eventCount: 0,
  messageCount: 0,
  appCount: 0,
  includedAppCount: 0,
  representedAppCount: 0,
  oldestRecordTimestamp: null,
  availableDeviceBytes: 0,
  totalDeviceBytes: 0,
};

export function useAnalyticsDashboard() {
  const [dateRange, setDateRange] = useState<AnalyticsDateRangeOption>('last7days');
  const [customFromTimestamp, setCustomFromTimestamp] = useState<number | null>(null);
  const [customToTimestamp, setCustomToTimestamp] = useState<number | null>(null);
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);

  const [data, setData] = useState<AnalyticsDashboardData | null>(null);
  const [availableApps, setAvailableApps] = useState<MonitoredAppRecord[]>([]);
  const [storageStats, setStorageStats] = useState<StorageStats>(EMPTY_STORAGE);
  const [loadedQueryKey, setLoadedQueryKey] = useState<string | null>(null);

  const isNativeLinked = notificationArchiveService.isNativeLinked();

  const bounds = useMemo(
    () =>
      getAnalyticsDateRangeBounds(
        dateRange,
        customFromTimestamp,
        customToTimestamp,
      ),
    [dateRange, customFromTimestamp, customToTimestamp],
  );

  const packagesKey = useMemo(
    () => selectedPackages.slice().sort().join('|'),
    [selectedPackages],
  );
  const activeQueryKey = `${bounds.fromTimestamp}:${bounds.toTimestamp}:${packagesKey}`;
  const isLoading = loadedQueryKey !== activeQueryKey;

  const queryRef = useRef({
    fromTimestamp: bounds.fromTimestamp,
    toTimestamp: bounds.toTimestamp,
    packageNames: selectedPackages,
    queryKey: activeQueryKey,
  });

  useEffect(() => {
    queryRef.current = {
      fromTimestamp: bounds.fromTimestamp,
      toTimestamp: bounds.toTimestamp,
      packageNames: selectedPackages,
      queryKey: activeQueryKey,
    };
  }, [activeQueryKey, bounds.fromTimestamp, bounds.toTimestamp, selectedPackages]);

  const loadDashboard = useCallback(async () => {
    const active = queryRef.current;
    try {
      const [analytics, apps, stats] = await Promise.all([
        notificationArchiveService.getAnalyticsDashboard({
          fromTimestamp: active.fromTimestamp,
          toTimestamp: active.toTimestamp,
          packageNames: active.packageNames.length > 0 ? active.packageNames : null,
        }),
        notificationArchiveService.getInstalledAndMonitoredApps(),
        notificationArchiveService.getStorageStats(),
      ]);
      setData(analytics);
      setAvailableApps(apps);
      setStorageStats(stats);
    } finally {
      setLoadedQueryKey(active.queryKey);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const targetKey = activeQueryKey;

    void Promise.all([
      notificationArchiveService.getAnalyticsDashboard({
        fromTimestamp: bounds.fromTimestamp,
        toTimestamp: bounds.toTimestamp,
        packageNames: selectedPackages.length > 0 ? selectedPackages : null,
      }),
      notificationArchiveService.getInstalledAndMonitoredApps(),
      notificationArchiveService.getStorageStats(),
    ])
      .then(([analytics, apps, stats]) => {
        if (!active) return;
        setData(analytics);
        setAvailableApps(apps);
        setStorageStats(stats);
      })
      .finally(() => {
        if (active) {
          setLoadedQueryKey(targetKey);
        }
      });

    return () => {
      active = false;
    };
  }, [activeQueryKey, bounds.fromTimestamp, bounds.toTimestamp, packagesKey, selectedPackages]);

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        void loadDashboard();
      }, 400);
    };

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void loadDashboard();
      }
    });

    const captureSub = NotificationBridge.addNotificationCapturedListener(() => {
      scheduleRefresh();
    });

    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      appStateSub.remove();
      captureSub.remove();
    };
  }, [loadDashboard]);

  const toggleSingleDrillApp = useCallback((packageName: string) => {
    setSelectedPackages((prev) =>
      prev.length === 1 && prev[0] === packageName ? [] : [packageName],
    );
  }, []);

  const resetFilters = useCallback(() => {
    setDateRange('last7days');
    setCustomFromTimestamp(null);
    setCustomToTimestamp(null);
    setSelectedPackages([]);
  }, []);

  const hasCustomFilters =
    dateRange !== 'last7days' || selectedPackages.length > 0;

  return {
    isNativeLinked,
    dateRange,
    setDateRange,
    customFromTimestamp,
    setCustomFromTimestamp,
    customToTimestamp,
    setCustomToTimestamp,
    bounds,
    selectedPackages,
    setSelectedPackages,
    toggleSingleDrillApp,
    resetFilters,
    hasCustomFilters,
    data,
    availableApps,
    storageStats,
    isLoading,
    refresh: loadDashboard,
  };
}

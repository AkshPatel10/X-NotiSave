import { NotificationBridge } from '@modules/notification-bridge';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { notificationArchiveService } from '@/services/notificationArchiveService';
import {
  ArchiveSummaryMetrics,
  DateFilterOption,
  EventTypeFilter,
  MonitoredAppRecord,
  NotificationFilter,
  NotificationRecord,
  SortOrder,
  StorageStats,
} from '@/types/notification';
import { getDateGroupLabel } from '@/utils/date';

const PAGE_SIZE = 30;

const EMPTY_METRICS: ArchiveSummaryMetrics = {
  totalSaved: 0,
  todayCount: 0,
  monitoredAppsCount: 0,
  representedAppsCount: 0,
};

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

export interface NotificationDateSection {
  title: string;
  data: NotificationRecord[];
}

export function useNotificationArchive() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPackage, setSelectedPackage] = useState<string | 'all'>('all');
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateFilterOption>('all');
  const [customFromTimestamp, setCustomFromTimestamp] = useState<number | null>(null);
  const [customToTimestamp, setCustomToTimestamp] = useState<number | null>(null);
  const [eventType, setEventType] = useState<EventTypeFilter>('ALL');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [weekdayIndex, setWeekdayIndex] = useState<number | null>(null);
  const [hourOfDay, setHourOfDay] = useState<number | null>(null);

  const [records, setRecords] = useState<NotificationRecord[]>([]);
  const [recentRecords, setRecentRecords] = useState<NotificationRecord[]>([]);
  const [apps, setApps] = useState<MonitoredAppRecord[]>([]);
  const [summaryMetrics, setSummaryMetrics] =
    useState<ArchiveSummaryMetrics>(EMPTY_METRICS);
  const [storageStats, setStorageStats] = useState<StorageStats>(EMPTY_STORAGE);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const isNativeLinked = notificationArchiveService.isNativeLinked();

  const filter: NotificationFilter = useMemo(
    () => ({
      searchQuery,
      packageName: selectedPackage,
      packageNames: selectedPackages,
      dateRange,
      customFromTimestamp,
      customToTimestamp,
      eventType,
      sortOrder,
      weekdayIndex,
      hourOfDay,
    }),
    [
      searchQuery,
      selectedPackage,
      selectedPackages,
      dateRange,
      customFromTimestamp,
      customToTimestamp,
      eventType,
      sortOrder,
      weekdayIndex,
      hourOfDay,
    ],
  );

  const filterRef = useRef(filter);

  useEffect(() => {
    filterRef.current = filter;
  }, [filter]);

  const refreshAll = useCallback(
    async (activeFilter: NotificationFilter = filterRef.current) => {
      try {
        const [queried, recent, appList, metrics, stats] = await Promise.all([
          notificationArchiveService.queryNotifications(activeFilter, PAGE_SIZE, 0),
          notificationArchiveService.queryNotifications(
            {
              searchQuery: '',
              packageName: 'all',
              dateRange: 'all',
              customFromTimestamp: null,
              customToTimestamp: null,
              eventType: 'ALL',
              sortOrder: 'newest',
            },
            5,
            0,
          ),
          notificationArchiveService.getApplicationList(),
          notificationArchiveService.getSummaryMetrics(),
          notificationArchiveService.getStorageStats(),
        ]);

        setRecords(queried);
        setHasMore(queried.length >= PAGE_SIZE);
        setRecentRecords(recent);
        setApps(appList);
        setSummaryMetrics(metrics);
        setStorageStats(stats);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;

    void Promise.all([
      notificationArchiveService.queryNotifications(filter, PAGE_SIZE, 0),
      notificationArchiveService.queryNotifications(
        {
          searchQuery: '',
          packageName: 'all',
          dateRange: 'all',
          customFromTimestamp: null,
          customToTimestamp: null,
          eventType: 'ALL',
          sortOrder: 'newest',
        },
        5,
        0,
      ),
      notificationArchiveService.getApplicationList(),
      notificationArchiveService.getSummaryMetrics(),
      notificationArchiveService.getStorageStats(),
    ])
      .then(([queried, recent, appList, metrics, stats]) => {
        if (!active) return;
        setRecords(queried);
        setHasMore(queried.length >= PAGE_SIZE);
        setRecentRecords(recent);
        setApps(appList);
        setSummaryMetrics(metrics);
        setStorageStats(stats);
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [filter]);

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        void refreshAll(filterRef.current);
      }, 200);
    };

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshAll(filterRef.current);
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
  }, [refreshAll]);

  const loadMore = useCallback(async () => {
    if (isLoading || isLoadingMore || !hasMore) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const nextPage = await notificationArchiveService.queryNotifications(
        filterRef.current,
        PAGE_SIZE,
        records.length,
      );
      if (nextPage.length > 0) {
        setRecords((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          const merged = [...prev];
          for (const row of nextPage) {
            if (!existingIds.has(row.id)) {
              merged.push(row);
            }
          }
          return merged;
        });
      }
      setHasMore(nextPage.length >= PAGE_SIZE);
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMore, isLoading, isLoadingMore, records.length]);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedPackage('all');
    setSelectedPackages([]);
    setDateRange('all');
    setCustomFromTimestamp(null);
    setCustomToTimestamp(null);
    setEventType('ALL');
    setSortOrder('newest');
    setWeekdayIndex(null);
    setHourOfDay(null);
  };

  const sections: NotificationDateSection[] = useMemo(() => {
    const groups: NotificationDateSection[] = [];
    const indexByLabel = new Map<string, number>();

    for (const item of records) {
      const effectiveTs = item.postedAt > 0 ? item.postedAt : item.firstCapturedAt;
      const label = getDateGroupLabel(effectiveTs);
      const existingIndex = indexByLabel.get(label);
      if (existingIndex === undefined) {
        indexByLabel.set(label, groups.length);
        groups.push({ title: label, data: [item] });
      } else {
        groups[existingIndex].data.push(item);
      }
    }

    return groups;
  }, [records]);

  const appRedactMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const app of apps) {
      if (app.redactPreviews) {
        map[app.packageName] = true;
      }
    }
    return map;
  }, [apps]);

  return {
    isNativeLinked,
    apps,
    appRedactMap,
    records,
    sections,
    recentRecords,
    summaryMetrics,
    storageStats,
    isLoading,
    isLoadingMore,
    hasMore,
    searchQuery,
    setSearchQuery,
    selectedPackage,
    setSelectedPackage,
    selectedPackages,
    setSelectedPackages,
    dateRange,
    setDateRange,
    customFromTimestamp,
    setCustomFromTimestamp,
    customToTimestamp,
    setCustomToTimestamp,
    eventType,
    setEventType,
    sortOrder,
    setSortOrder,
    weekdayIndex,
    setWeekdayIndex,
    hourOfDay,
    setHourOfDay,
    resetFilters,
    refresh: () => refreshAll(filterRef.current),
    loadMore,
  };
}

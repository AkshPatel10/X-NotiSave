import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppIconBadge } from '@/components/AppIconBadge';
import { CustomDateRangeModal } from '@/components/CustomDateRangeModal';
import { FilterChip } from '@/components/FilterChip';
import { PermissionStatusCard } from '@/components/PermissionStatusCard';
import { ScreenContainer } from '@/components/ScreenContainer';
import {
  ActivityHeatmapChart,
  AppBreakdownChart,
  NotificationVolumeChart,
} from '@/components/analytics/AnalyticsCharts';
import { AnalyticsMultiAppModal } from '@/components/analytics/AnalyticsMultiAppModal';
import { APP_META } from '@/constants/appMeta';
import { useAnalyticsDashboard } from '@/hooks/useAnalyticsDashboard';
import { useAppDialog } from '@/hooks/useAppDialog';
import { useAppIcons } from '@/hooks/useAppIcons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { usePrivacySettings } from '@/hooks/usePrivacySettings';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { AnalyticsDateRangeOption, AnalyticsSeriesPoint } from '@/types/notification';
import { formatBytes } from '@/utils/appPresentation';
import { formatShortDateRange } from '@/utils/date';

const ANALYTICS_DATE_OPTIONS: { label: string; value: AnalyticsDateRangeOption }[] = [
  { label: 'Today', value: 'today' },
  { label: 'Yesterday', value: 'yesterday' },
  { label: 'Last 7d', value: 'last7days' },
  { label: 'Last 30d', value: 'last30days' },
  { label: 'Last 90d', value: 'last90days' },
  { label: 'This Month', value: 'thisMonth' },
  { label: 'Prev Month', value: 'previousMonth' },
  { label: 'Custom', value: 'custom' },
];

export default function AnalyticsDashboardScreen() {
  const { colors } = useAppTheme();
  const { showAlert } = useAppDialog();
  const { status, refresh: refreshPermission, openSettings } = useNotificationPermission();
  const { databaseSecurity, refreshSecurityAndPrivacy } = usePrivacySettings();
  const {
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
    refresh,
  } = useAnalyticsDashboard();

  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const [customDateOpen, setCustomDateOpen] = useState(false);
  const [appFilterOpen, setAppFilterOpen] = useState(false);

  const iconPackages = useMemo(() => {
    const pkgs = new Set<string>(selectedPackages);
    for (const app of availableApps) pkgs.add(app.packageName);
    if (data) {
      for (const app of data.appBreakdown) pkgs.add(app.packageName);
    }
    return Array.from(pkgs);
  }, [availableApps, data, selectedPackages]);

  const iconsByPackage = useAppIcons(iconPackages);

  const appNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const app of availableApps) {
      map[app.packageName] = app.appName;
    }
    if (data) {
      for (const app of data.appBreakdown) {
        map[app.packageName] = app.appName;
      }
    }
    return map;
  }, [availableApps, data]);

  const handlePermissionAction = async () => {
    const result = await openSettings();
    if (!result.opened) {
      showAlert({
        title: 'Android Development Build Required',
        message:
          result.reason === 'unsupported_platform'
            ? 'Android Notification Access can only be opened on an Android device.'
            : 'Native module NotificationBridge is not linked in this runtime. Install the Android APK build.',
        tone: 'warning',
      });
    }
  };

  const handlePullRefresh = async () => {
    setIsPullRefreshing(true);
    try {
      await Promise.all([
        refreshPermission(),
        refresh(),
        refreshSecurityAndPrivacy(),
      ]);
    } finally {
      setIsPullRefreshing(false);
    }
  };

  const navigateToHistory = (options: {
    fromTimestamp?: number;
    toTimestamp?: number;
    packageNames?: string[];
    weekdayIndex?: number;
    hourOfDay?: number;
    filterLabel?: string;
  }) => {
    const pkgs = options.packageNames ?? selectedPackages;
    router.push({
      pathname: '/(tabs)/history',
      params: {
        fromTimestamp: String(options.fromTimestamp ?? bounds.fromTimestamp),
        toTimestamp: String(options.toTimestamp ?? bounds.toTimestamp),
        ...(pkgs.length > 0 ? { packageNames: pkgs.join(',') } : {}),
        ...(options.weekdayIndex !== undefined
          ? { weekdayIndex: String(options.weekdayIndex) }
          : {}),
        ...(options.hourOfDay !== undefined
          ? { hourOfDay: String(options.hourOfDay) }
          : {}),
        ...(options.filterLabel ? { filterLabel: options.filterLabel } : {}),
        filterNonce: String(Date.now()),
      },
    });
  };

  const handleInspectSeriesBucket = (point: AnalyticsSeriesPoint) => {
    navigateToHistory({
      fromTimestamp: point.fromTimestamp,
      toTimestamp: point.toTimestamp,
      filterLabel: point.label,
    });
  };

  const handleInspectHeatmapCell = (
    weekdayIndex: number,
    weekdayFullLabel: string,
    hour: number,
  ) => {
    const hLabel =
      hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
    navigateToHistory({
      weekdayIndex,
      hourOfDay: hour,
      filterLabel: `${weekdayFullLabel} • ${hLabel}`,
    });
  };

  const singleSelectedApp = useMemo(() => {
    if (selectedPackages.length !== 1) return null;
    const pkg = selectedPackages[0];
    const fromBreakdown = data?.appBreakdown.find((item) => item.packageName === pkg);
    const fromAvailable = availableApps.find((item) => item.packageName === pkg);
    return {
      packageName: pkg,
      appName: fromBreakdown?.appName ?? fromAvailable?.appName ?? pkg,
      count: fromBreakdown?.count ?? 0,
      sharePercent: fromBreakdown?.sharePercent ?? 0,
      isInstalled: fromBreakdown?.isInstalled ?? fromAvailable?.isInstalled ?? true,
    };
  }, [availableApps, data?.appBreakdown, selectedPackages]);

  const topApp = data?.appBreakdown[0] ?? null;
  const topPeakHour = data?.peakHours[0] ?? null;

  const appFilterButtonLabel = useMemo(() => {
    if (selectedPackages.length === 0) return 'All Apps';
    if (selectedPackages.length === 1) {
      return appNameMap[selectedPackages[0]] ?? selectedPackages[0];
    }
    return `${selectedPackages.length} Apps`;
  }, [appNameMap, selectedPackages]);

  const activeRangeSummary = useMemo(
    () => formatShortDateRange(bounds.fromTimestamp, bounds.toTimestamp),
    [bounds.fromTimestamp, bounds.toTimestamp],
  );

  const showSkeleton = isLoading && !data;

  return (
    <ScreenContainer>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isPullRefreshing}
            onRefresh={() => void handlePullRefresh()}
            tintColor={colors.accent}
          />
        }>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandLeft}>
            <Image
              source={require('@/assets/images/icon.png')}
              style={[styles.brandLogo, { borderColor: colors.border }]}
            />
            <View>
              <Text style={[Typography.screenTitle, { color: colors.textPrimary }]}>
                {APP_META.name}
              </Text>
              <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 1 }]}>
                Offline Notification Analytics • {activeRangeSummary}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityLabel="Open Settings"
            style={({ pressed }) => [
              styles.iconButton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <Ionicons name="settings-outline" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        {/* Honest Database Encryption Error Alert */}
        {isNativeLinked && !databaseSecurity.isReady && databaseSecurity.errorMessage ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
            ]}>
            <Ionicons name="warning-outline" size={18} color={colors.danger} />
            <View style={{ flex: 1 }}>
              <Text style={[Typography.cardTitle, { color: colors.danger }]}>
                Encrypted Archive Error ({databaseSecurity.errorCode ?? 'ERROR'})
              </Text>
              <Text style={[Typography.caption, { color: colors.textPrimary, marginTop: 2 }]}>
                {databaseSecurity.errorMessage}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Listener Access Status: prominent card when not ready, slim strip when healthy */}
        {status.state !== 'granted' ? (
          <View style={styles.section}>
            <PermissionStatusCard
              status={status}
              onPressAction={() => void handlePermissionAction()}
            />
          </View>
        ) : (
          <View
            style={[
              styles.healthyBanner,
              { backgroundColor: colors.successSoft, borderColor: colors.border },
            ]}>
            <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600', flex: 1 }]}>
              Listener active • {databaseSecurity.isEncrypted ? 'SQLCipher AES-256' : 'Local archive'}
            </Text>
            <Pressable onPress={() => router.push('/(tabs)/history')} hitSlop={8}>
              <Text style={[Typography.caption, { color: colors.accent, fontWeight: '600' }]}>
                History →
              </Text>
            </Pressable>
          </View>
        )}

        {/* Global Filters */}
        <View style={styles.filterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}>
            {ANALYTICS_DATE_OPTIONS.map((option) => (
              <FilterChip
                key={option.value}
                label={
                  option.value === 'custom' && dateRange === 'custom'
                    ? activeRangeSummary
                    : option.label
                }
                selected={dateRange === option.value}
                onPress={() => {
                  if (option.value === 'custom') {
                    setCustomDateOpen(true);
                  } else {
                    setDateRange(option.value);
                  }
                }}
              />
            ))}
          </ScrollView>

          <View style={styles.appFilterBar}>
            <Pressable
              onPress={() => setAppFilterOpen(true)}
              style={[
                styles.appFilterBtn,
                {
                  backgroundColor:
                    selectedPackages.length > 0 ? colors.accentSoft : colors.surface,
                  borderColor:
                    selectedPackages.length > 0 ? colors.accent : colors.border,
                },
              ]}>
              <Ionicons
                name="apps-outline"
                size={15}
                color={selectedPackages.length > 0 ? colors.accent : colors.textPrimary}
              />
              <Text
                numberOfLines={1}
                style={[
                  Typography.caption,
                  {
                    color: selectedPackages.length > 0 ? colors.accent : colors.textPrimary,
                    fontWeight: '600',
                    flexShrink: 1,
                  },
                ]}>
                {appFilterButtonLabel}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
            </Pressable>

            {hasCustomFilters ? (
              <Pressable
                onPress={resetFilters}
                style={[
                  styles.resetBtn,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}>
                <Ionicons name="refresh" size={14} color={colors.textPrimary} />
                <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                  Reset
                </Text>
              </Pressable>
            ) : null}

            {isLoading && data ? (
              <ActivityIndicator size="small" color={colors.accent} style={{ marginLeft: 'auto' }} />
            ) : null}
          </View>

          {selectedPackages.length > 0 && selectedPackages.length <= 3 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}>
              {selectedPackages.map((pkg) => (
                <Pressable
                  key={pkg}
                  onPress={() =>
                    setSelectedPackages((prev) => prev.filter((item) => item !== pkg))
                  }
                  style={[
                    styles.selectedAppPill,
                    { backgroundColor: colors.accentSoft, borderColor: colors.accent },
                  ]}>
                  <AppIconBadge
                    packageName={pkg}
                    appName={appNameMap[pkg] ?? pkg}
                    iconUri={iconsByPackage[pkg]}
                    size={18}
                  />
                  <Text style={[Typography.caption, { color: colors.accent, fontWeight: '600' }]}>
                    {appNameMap[pkg] ?? pkg}
                  </Text>
                  <Ionicons name="close" size={13} color={colors.accent} />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
        </View>

        {/* Compact 2-Row Overview Summary Card */}
        {showSkeleton ? (
          <View
            style={[
              styles.kpiSummaryCard,
              styles.kpiSkeletonBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <ActivityIndicator size="small" color={colors.accent} />
          </View>
        ) : (
          <View
            style={[
              styles.kpiSummaryCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.kpiRow}>
              <View style={styles.kpiCell}>
                <View style={styles.kpiTopRow}>
                  <Text numberOfLines={1} style={[styles.kpiLabel, { color: colors.textSecondary }]}>
                    Total
                  </Text>
                  <DeltaBadge
                    hasHistory={Boolean(data?.previousPeriod.hasSufficientHistory)}
                    percentChange={data?.previousPeriod.percentChange ?? null}
                    deltaCount={data?.previousPeriod.deltaCount ?? null}
                  />
                </View>
                <Text numberOfLines={1} style={[styles.kpiNumber, { color: colors.textPrimary }]}>
                  {isNativeLinked && data ? data.totalNotifications.toLocaleString() : '—'}
                </Text>
                <Text numberOfLines={1} style={[styles.kpiSub, { color: colors.textMuted }]}>
                  {data && data.lifecycleEventCount > data.totalNotifications
                    ? `${data.lifecycleEventCount.toLocaleString()} events`
                    : `${data?.calendarDaysInRange ?? 0} ${(data?.calendarDaysInRange ?? 0) === 1 ? 'day' : 'days'}`}
                </Text>
              </View>

              <View style={[styles.kpiVerticalDivider, { backgroundColor: colors.border }]} />

              <View style={styles.kpiCell}>
                <Text numberOfLines={1} style={[styles.kpiLabel, { color: colors.textSecondary }]}>
                  Daily Avg
                </Text>
                <Text numberOfLines={1} style={[styles.kpiNumber, { color: colors.textPrimary }]}>
                  {isNativeLinked && data ? data.dailyAverage.toFixed(1) : '—'}
                </Text>
                <Text numberOfLines={1} style={[styles.kpiSub, { color: colors.textMuted }]}>
                  {data?.previousPeriod.hasSufficientHistory &&
                  data.previousPeriod.previousDailyAverage !== null
                    ? `Prev ${data.previousPeriod.previousDailyAverage.toFixed(1)}/d`
                    : 'Per day'}
                </Text>
              </View>
            </View>

            <View style={[styles.kpiHorizontalDivider, { backgroundColor: colors.border }]} />

            <View style={styles.kpiRow}>
              <View style={styles.kpiCell}>
                <Text numberOfLines={1} style={[styles.kpiLabel, { color: colors.textSecondary }]}>
                  Most Active
                </Text>
                {topApp ? (
                  <View style={styles.mostActiveRow}>
                    <AppIconBadge
                      packageName={topApp.packageName}
                      appName={topApp.appName}
                      iconUri={iconsByPackage[topApp.packageName]}
                      size={18}
                    />
                    <Text
                      numberOfLines={1}
                      style={[styles.kpiTextValue, { color: colors.textPrimary, flex: 1 }]}>
                      {topApp.appName}
                    </Text>
                  </View>
                ) : (
                  <Text style={[styles.kpiTextValue, { color: colors.textMuted, marginTop: 3 }]}>
                    —
                  </Text>
                )}
                <Text numberOfLines={1} style={[styles.kpiSub, { color: colors.textMuted }]}>
                  {topApp
                    ? `${topApp.count.toLocaleString()} (${topApp.sharePercent.toFixed(0)}%)`
                    : 'No activity'}
                </Text>
              </View>

              <View style={[styles.kpiVerticalDivider, { backgroundColor: colors.border }]} />

              <View style={styles.kpiCell}>
                <Text numberOfLines={1} style={[styles.kpiLabel, { color: colors.textSecondary }]}>
                  Peak Activity
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.kpiTextValue, { color: colors.textPrimary, marginTop: 3 }]}>
                  {topPeakHour ? topPeakHour.label : '—'}
                </Text>
                <Text numberOfLines={1} style={[styles.kpiSub, { color: colors.textMuted }]}>
                  {topPeakHour
                    ? `${topPeakHour.count.toLocaleString()} (${topPeakHour.sharePercent.toFixed(0)}%)`
                    : 'No peak'}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* App Drill-Down Summary (shown when single app selected via bar tap or App filter) */}
        {singleSelectedApp ? (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.accent,
                marginTop: Spacing.md,
              },
            ]}>
            <View style={styles.drillHeader}>
              <AppIconBadge
                packageName={singleSelectedApp.packageName}
                appName={singleSelectedApp.appName}
                iconUri={iconsByPackage[singleSelectedApp.packageName]}
                size={34}
              />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
                  {singleSelectedApp.appName}
                  {!singleSelectedApp.isInstalled ? ' • Uninstalled' : ''}
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted }]}>
                  {singleSelectedApp.count.toLocaleString()} notifications •{' '}
                  {data?.dailyAverage.toFixed(1) ?? '0.0'} / day •{' '}
                  {topPeakHour ? `Peak ${topPeakHour.shortLabel}` : 'No peak hour'}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedPackages([])}
                hitSlop={8}
                style={[styles.smallBtn, { backgroundColor: colors.surfaceMuted }]}>
                <Ionicons name="close" size={15} color={colors.textPrimary} />
              </Pressable>
            </View>

            <Pressable
              onPress={() =>
                navigateToHistory({
                  packageNames: [singleSelectedApp.packageName],
                  filterLabel: `${singleSelectedApp.appName} (${activeRangeSummary})`,
                })
              }
              style={[styles.drillActionBtn, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="archive-outline" size={16} color={colors.accent} />
              <Text style={[Typography.bodyMedium, { color: colors.accent }]}>
                Open {singleSelectedApp.appName} in History
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.accent} />
            </Pressable>
          </View>
        ) : null}

        {/* Notification Volume Over Time */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.cardHeader}>
            <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
              Notification Volume Over Time
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              {data?.granularity === 'hour' ? 'Hourly' : 'Daily'}
            </Text>
          </View>
          <View style={{ marginTop: Spacing.sm }}>
            <NotificationVolumeChart
              series={data?.series ?? []}
              granularity={data?.granularity ?? 'day'}
              onInspectBucket={handleInspectSeriesBucket}
            />
          </View>
        </View>

        {/* App-Wise Breakdown */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.cardHeader}>
            <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
              App Breakdown
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              Tap bar to drill down
            </Text>
          </View>
          <View style={{ marginTop: Spacing.sm }}>
            <AppBreakdownChart
              apps={data?.appBreakdown ?? []}
              selectedPackages={selectedPackages}
              iconsByPackage={iconsByPackage}
              onSelectApp={toggleSingleDrillApp}
            />
          </View>
        </View>

        {/* Activity Heatmap */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.cardHeader}>
            <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
              Activity Heatmap
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              Weekday × Hour
            </Text>
          </View>
          <View style={{ marginTop: Spacing.sm }}>
            <ActivityHeatmapChart
              rows={data?.heatmap.rows ?? []}
              maxCellCount={data?.heatmap.maxCellCount ?? 0}
              onInspectCell={handleInspectHeatmapCell}
            />
          </View>
        </View>

        {/* Additional Insights: Previous Period Comparison */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
            Previous Period Comparison
          </Text>
          {data?.previousPeriod.hasSufficientHistory &&
          data.previousPeriod.previousTotal !== null ? (
            <View style={{ marginTop: Spacing.sm, gap: Spacing.xs }}>
              <View style={styles.compareRow}>
                <View style={styles.compareCol}>
                  <Text style={[Typography.caption, { color: colors.textMuted }]}>Selected</Text>
                  <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
                    {data.totalNotifications.toLocaleString()}
                  </Text>
                  <Text style={[Typography.caption, { color: colors.textMuted }]}>
                    {data.dailyAverage.toFixed(1)} / day
                  </Text>
                </View>
                <View style={styles.compareCol}>
                  <Text style={[Typography.caption, { color: colors.textMuted }]}>Previous</Text>
                  <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
                    {data.previousPeriod.previousTotal.toLocaleString()}
                  </Text>
                  <Text style={[Typography.caption, { color: colors.textMuted }]}>
                    {data.previousPeriod.previousDailyAverage?.toFixed(1) ?? '0.0'} / day
                  </Text>
                </View>
                <View style={styles.compareCol}>
                  <Text style={[Typography.caption, { color: colors.textMuted }]}>Change</Text>
                  <Text
                    style={[
                      Typography.sectionTitle,
                      {
                        color:
                          (data.previousPeriod.deltaCount ?? 0) > 0
                            ? colors.warning
                            : (data.previousPeriod.deltaCount ?? 0) < 0
                              ? colors.success
                              : colors.textPrimary,
                      },
                    ]}>
                    {data.previousPeriod.percentChange !== null
                      ? `${data.previousPeriod.percentChange > 0 ? '+' : ''}${data.previousPeriod.percentChange.toFixed(1)}%`
                      : `${(data.previousPeriod.deltaCount ?? 0) > 0 ? '+' : ''}${data.previousPeriod.deltaCount ?? 0}`}
                  </Text>
                  <Text style={[Typography.caption, { color: colors.textMuted }]}>
                    {(data.previousPeriod.deltaCount ?? 0) > 0 ? '+' : ''}
                    {(data.previousPeriod.deltaCount ?? 0).toLocaleString()} vs prev
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <Text style={[Typography.caption, { color: colors.textMuted, marginTop: Spacing.xs }]}>
              {data?.previousPeriod.reason ?? 'Not enough prior history to compare yet.'}
            </Text>
          )}
        </View>

        {/* Weekday vs Weekend */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
            Weekday vs Weekend
          </Text>
          {data && data.totalNotifications > 0 ? (
            <View style={{ marginTop: Spacing.sm, gap: Spacing.sm }}>
              <SplitBarRow
                label="Weekdays (Mon–Fri)"
                count={data.weekdayVsWeekend.weekdayCount}
                sharePercent={data.weekdayVsWeekend.weekdaySharePercent}
                sublabel={`${data.weekdayVsWeekend.weekdayDailyAverage.toFixed(1)} / day`}
                color={colors.accent}
              />
              <SplitBarRow
                label="Weekend (Sat–Sun)"
                count={data.weekdayVsWeekend.weekendCount}
                sharePercent={data.weekdayVsWeekend.weekendSharePercent}
                sublabel={`${data.weekdayVsWeekend.weekendDailyAverage.toFixed(1)} / day`}
                color={colors.success}
              />
            </View>
          ) : (
            <Text style={[Typography.caption, { color: colors.textMuted, marginTop: Spacing.xs }]}>
              No notifications in this period.
            </Text>
          )}
        </View>

        {/* Peak Hours */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
            Peak Hours
          </Text>
          {data && data.peakHours.length > 0 ? (
            <View style={{ marginTop: Spacing.sm, gap: Spacing.xs }}>
              {data.peakHours.slice(0, 5).map((item) => {
                const topCount = Math.max(1, data.peakHours[0]?.count ?? 1);
                return (
                  <SplitBarRow
                    key={item.hour}
                    label={item.label}
                    count={item.count}
                    sharePercent={(item.count / topCount) * 100}
                    trailingText={`${item.count.toLocaleString()} (${item.sharePercent.toFixed(0)}%)`}
                    color={colors.accent}
                  />
                );
              })}
            </View>
          ) : (
            <Text style={[Typography.caption, { color: colors.textMuted, marginTop: Spacing.xs }]}>
              No hourly activity recorded yet.
            </Text>
          )}
        </View>

        {/* Top 3 Concentration + Quietest Day */}
        <View style={styles.dualRow}>
          <View
            style={[
              styles.halfCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
              Top 3 Concentration
            </Text>
            <Text style={[Typography.metricValue, { color: colors.textPrimary, marginTop: 4 }]}>
              {data && data.totalNotifications > 0
                ? `${data.topAppsConcentration.sharePercent.toFixed(0)}%`
                : '—'}
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
              {data && data.totalNotifications > 0
                ? `${data.topAppsConcentration.top3Count.toLocaleString()} of ${data.totalNotifications.toLocaleString()}`
                : 'No app activity'}
            </Text>
          </View>

          <Pressable
            disabled={!data?.quietestDay}
            onPress={() => {
              if (!data?.quietestDay) return;
              navigateToHistory({
                fromTimestamp: data.quietestDay.fromTimestamp,
                toTimestamp: data.quietestDay.toTimestamp,
                filterLabel: `Quietest Day • ${data.quietestDay.dateLabel}`,
              });
            }}
            style={[
              styles.halfCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
              Quietest Day
            </Text>
            {data?.quietestDay ? (
              <>
                <Text
                  numberOfLines={1}
                  style={[Typography.sectionTitle, { color: colors.textPrimary, marginTop: 6 }]}>
                  {data.quietestDay.dateLabel}
                </Text>
                <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 4 }]}>
                  {data.quietestDay.count.toLocaleString()}{' '}
                  {data.quietestDay.count === 1 ? 'notification' : 'notifications'}
                </Text>
              </>
            ) : (
              <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 6 }]}>
                {data?.quietestDayReason ?? 'Insufficient data'}
              </Text>
            )}
          </Pressable>
        </View>

        {/* Notification Type Breakdown (Regular / Silent / Ongoing) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
            Notification Types
          </Text>
          {data && data.typeBreakdown.totalCount > 0 ? (
            <View style={{ marginTop: Spacing.sm, gap: Spacing.xs }}>
              <SplitBarRow
                label="Regular"
                count={data.typeBreakdown.regularCount}
                sharePercent={
                  (data.typeBreakdown.regularCount / data.typeBreakdown.totalCount) * 100
                }
                color={colors.accent}
              />
              <SplitBarRow
                label="Silent"
                count={data.typeBreakdown.silentCount}
                sharePercent={
                  (data.typeBreakdown.silentCount / data.typeBreakdown.totalCount) * 100
                }
                color={colors.textSecondary}
              />
              <SplitBarRow
                label="Ongoing"
                count={data.typeBreakdown.ongoingCount}
                sharePercent={
                  (data.typeBreakdown.ongoingCount / data.typeBreakdown.totalCount) * 100
                }
                color={colors.warning}
              />
              {data.typeBreakdown.silentAndOngoingOverlapCount > 0 ? (
                <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                  {data.typeBreakdown.silentAndOngoingOverlapCount} notifications are both silent and ongoing.
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={[Typography.caption, { color: colors.textMuted, marginTop: Spacing.xs }]}>
              No notifications in this period.
            </Text>
          )}
        </View>

        {/* Storage & App Controls Footer Strip */}
        <View style={styles.footerRow}>
          <Pressable
            onPress={() => router.push('/storage')}
            style={[
              styles.footerBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="server-outline" size={16} color={colors.accent} />
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
              {isNativeLinked
                ? `Storage • ${formatBytes(storageStats.databaseSizeBytes)}`
                : 'Storage'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/apps')}
            style={[
              styles.footerBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="options-outline" size={16} color={colors.textPrimary} />
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
              App Controls
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <CustomDateRangeModal
        visible={customDateOpen}
        initialFromMs={customFromTimestamp}
        initialToMs={customToTimestamp}
        onApply={(fromMs, toMs) => {
          setCustomFromTimestamp(fromMs);
          setCustomToTimestamp(toMs);
          if (fromMs !== null || toMs !== null) {
            setDateRange('custom');
          }
        }}
        onClose={() => setCustomDateOpen(false)}
      />

      <AnalyticsMultiAppModal
        visible={appFilterOpen}
        apps={availableApps}
        selectedPackages={selectedPackages}
        iconsByPackage={iconsByPackage}
        onApply={setSelectedPackages}
        onClose={() => setAppFilterOpen(false)}
      />
    </ScreenContainer>
  );
}

function DeltaBadge({
  hasHistory,
  percentChange,
  deltaCount,
}: {
  hasHistory: boolean;
  percentChange: number | null;
  deltaCount: number | null;
}) {
  const { colors } = useAppTheme();
  if (!hasHistory || (percentChange === null && deltaCount === null)) {
    return null;
  }

  const positive = (deltaCount ?? 0) > 0;
  const negative = (deltaCount ?? 0) < 0;
  const bg = positive
    ? colors.warningSoft
    : negative
      ? colors.successSoft
      : colors.surfaceMuted;
  const fg = positive
    ? colors.warning
    : negative
      ? colors.success
      : colors.textMuted;

  const text =
    percentChange !== null
      ? `${percentChange > 0 ? '+' : ''}${percentChange.toFixed(0)}%`
      : `${positive ? '+' : ''}${deltaCount ?? 0}`;

  return (
    <View style={[styles.deltaBadge, { backgroundColor: bg }]}>
      <Text style={{ fontSize: 10, fontWeight: '700', color: fg }}>{text}</Text>
    </View>
  );
}

function SplitBarRow({
  label,
  count,
  sharePercent,
  sublabel,
  trailingText,
  color,
}: {
  label: string;
  count: number;
  sharePercent: number;
  sublabel?: string;
  trailingText?: string;
  color: string;
}) {
  const { colors } = useAppTheme();
  const safePercent = Math.max(0, Math.min(100, sharePercent));

  return (
    <View style={{ gap: 4 }}>
      <View style={styles.splitRowTop}>
        <Text numberOfLines={1} style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600', flex: 1 }]}>
          {label}
          {sublabel ? (
            <Text style={{ color: colors.textMuted, fontWeight: '400' }}> • {sublabel}</Text>
          ) : null}
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
          {trailingText ?? `${count.toLocaleString()} (${safePercent.toFixed(1)}%)`}
        </Text>
      </View>
      <View style={[styles.barTrack, { backgroundColor: colors.surfaceMuted }]}>
        <View
          style={[
            styles.barFill,
            {
              width: count > 0 ? `${Math.max(4, Math.round(safePercent))}%` : '0%',
              backgroundColor: color,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  brandLogo: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm + 2,
    borderWidth: 1,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    marginTop: Spacing.md,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  healthyBanner: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  section: {
    marginTop: Spacing.md,
  },
  filterSection: {
    marginTop: Spacing.md,
    gap: Spacing.xs,
  },
  chipRow: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  appFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  appFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 7,
    maxWidth: '72%',
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 7,
  },
  selectedAppPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  kpiSummaryCard: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.md,
    overflow: 'hidden',
  },
  kpiSkeletonBox: {
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  kpiCell: {
    flex: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs + 1,
  },
  kpiVerticalDivider: {
    width: StyleSheet.hairlineWidth,
  },
  kpiHorizontalDivider: {
    height: StyleSheet.hairlineWidth,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  kpiLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  kpiNumber: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    marginTop: 2,
  },
  kpiTextValue: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
  kpiSub: {
    fontSize: 11,
    lineHeight: 14,
    marginTop: 2,
  },
  deltaBadge: {
    borderRadius: Radii.sm,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  mostActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  card: {
    marginTop: Spacing.md,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  drillHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  smallBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drillActionBtn: {
    marginTop: Spacing.sm,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  compareRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  compareCol: {
    flex: 1,
    gap: 2,
  },
  splitRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  barTrack: {
    height: 7,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  dualRow: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  halfCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  footerRow: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  footerBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});

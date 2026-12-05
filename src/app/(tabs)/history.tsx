import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  AppNotificationGroup,
  AppNotificationGroupCard,
} from '@/components/AppNotificationGroupCard';
import { CustomDateRangeModal } from '@/components/CustomDateRangeModal';
import { EmptyState } from '@/components/EmptyState';
import { FilterChip } from '@/components/FilterChip';
import { NotificationDetailModal } from '@/components/NotificationDetailModal';
import { NotificationRow } from '@/components/NotificationRow';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useAppIcons } from '@/hooks/useAppIcons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useNotificationArchive } from '@/hooks/useNotificationArchive';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import {
  DateFilterOption,
  EventTypeFilter,
  NotificationRecord,
} from '@/types/notification';

type HistoryViewMode = 'timeline' | 'by_app';

const DATE_OPTIONS: { label: string; value: DateFilterOption }[] = [
  { label: 'All Dates', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'Yesterday', value: 'yesterday' },
  { label: 'Last 7 Days', value: 'last7days' },
  { label: 'Last 30 Days', value: 'last30days' },
  { label: 'Custom', value: 'custom' },
];

const EVENT_OPTIONS: { label: string; value: EventTypeFilter }[] = [
  { label: 'All Events', value: 'ALL' },
  { label: 'Posted', value: 'POSTED' },
  { label: 'Updated', value: 'UPDATED' },
  { label: 'Removed', value: 'REMOVED' },
];

export default function HistoryScreen() {
  const { colors } = useAppTheme();
  const { status } = useNotificationPermission();
  const {
    isNativeLinked,
    apps,
    appRedactMap,
    records,
    sections,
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
    refresh,
    loadMore,
  } = useNotificationArchive();

  const params = useLocalSearchParams<{
    packageName?: string;
    packageNames?: string;
    fromTimestamp?: string;
    toTimestamp?: string;
    weekdayIndex?: string;
    hourOfDay?: string;
    filterLabel?: string;
    filterNonce?: string;
  }>();

  const lastAppliedNonceRef = useRef<string | null>(null);
  const [analyticsContextLabel, setAnalyticsContextLabel] = useState<string | null>(null);

  useEffect(() => {
    const nonce = params.filterNonce;
    if (!nonce || nonce === lastAppliedNonceRef.current) {
      return;
    }
    lastAppliedNonceRef.current = nonce;

    const pkgList = params.packageNames
      ? params.packageNames
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

    if (pkgList.length === 1) {
      setSelectedPackage(pkgList[0]);
      setSelectedPackages([]);
    } else if (pkgList.length > 1) {
      setSelectedPackage('all');
      setSelectedPackages(pkgList);
    } else if (params.packageName && params.packageName !== 'all') {
      setSelectedPackage(params.packageName);
      setSelectedPackages([]);
    } else {
      setSelectedPackage('all');
      setSelectedPackages([]);
    }

    const fromMs = params.fromTimestamp ? Number(params.fromTimestamp) : null;
    const toMs = params.toTimestamp ? Number(params.toTimestamp) : null;
    if (
      (fromMs !== null && Number.isFinite(fromMs)) ||
      (toMs !== null && Number.isFinite(toMs))
    ) {
      setCustomFromTimestamp(fromMs !== null && Number.isFinite(fromMs) ? fromMs : null);
      setCustomToTimestamp(toMs !== null && Number.isFinite(toMs) ? toMs : null);
      setDateRange('custom');
    } else {
      setCustomFromTimestamp(null);
      setCustomToTimestamp(null);
      setDateRange('all');
    }

    const parsedWeekday = params.weekdayIndex !== undefined ? Number(params.weekdayIndex) : null;
    const parsedHour = params.hourOfDay !== undefined ? Number(params.hourOfDay) : null;
    setWeekdayIndex(
      parsedWeekday !== null && Number.isFinite(parsedWeekday) ? parsedWeekday : null,
    );
    setHourOfDay(
      parsedHour !== null && Number.isFinite(parsedHour) ? parsedHour : null,
    );
    setAnalyticsContextLabel(params.filterLabel?.trim() || null);
    setEventType('ALL');
  }, [
    params.filterLabel,
    params.filterNonce,
    params.fromTimestamp,
    params.hourOfDay,
    params.packageName,
    params.packageNames,
    params.toTimestamp,
    params.weekdayIndex,
    setCustomFromTimestamp,
    setCustomToTimestamp,
    setDateRange,
    setEventType,
    setHourOfDay,
    setSelectedPackage,
    setSelectedPackages,
    setWeekdayIndex,
  ]);

  const [selectedRecord, setSelectedRecord] = useState<NotificationRecord | null>(null);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const [customDateOpen, setCustomDateOpen] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [viewMode, setViewMode] = useState<HistoryViewMode>('timeline');
  const [expandedPackages, setExpandedPackages] = useState<Record<string, boolean>>({});

  const packageNames = useMemo(
    () => records.map((item) => item.packageName),
    [records],
  );
  const iconsByPackage = useAppIcons(packageNames);

  const hasChipFilters =
    selectedPackage !== 'all' ||
    selectedPackages.length > 0 ||
    dateRange !== 'all' ||
    eventType !== 'ALL' ||
    weekdayIndex !== null ||
    hourOfDay !== null;

  const hasActiveFilters =
    searchQuery.trim().length > 0 || hasChipFilters || sortOrder !== 'newest';

  const appGroups: AppNotificationGroup[] = useMemo(() => {
    const groups: AppNotificationGroup[] = [];
    const indexByPackage = new Map<string, number>();

    for (const item of records) {
      const idx = indexByPackage.get(item.packageName);
      if (idx === undefined) {
        indexByPackage.set(item.packageName, groups.length);
        groups.push({
          packageName: item.packageName,
          appName: item.appName,
          items: [item],
          leadTimestamp: item.postedAt,
        });
      } else {
        groups[idx].items.push(item);
      }
    }

    return groups;
  }, [records]);

  const togglePackageExpanded = (packageName: string) => {
    setExpandedPackages((prev) => ({
      ...prev,
      [packageName]: !prev[packageName],
    }));
  };

  const handlePullRefresh = async () => {
    setIsPullRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsPullRefreshing(false);
    }
  };

  const emptyComponent = isLoading ? undefined : (
    <EmptyState
      title={
        hasActiveFilters
          ? 'No matching notifications'
          : !isNativeLinked
            ? 'Native archive unavailable'
            : 'No archived notifications yet'
      }
      description={
        hasActiveFilters
          ? 'Adjust your search query, app filter, event type, or date range.'
          : !isNativeLinked
            ? 'Install the Android build so X NotiSave can access encrypted Room SQLite storage.'
            : status.hasNotificationAccess
              ? 'Notifications from all installed apps will be stored here automatically.'
              : 'Enable Android Notification Access in Settings to begin archiving notifications.'
      }
      actionLabel={hasActiveFilters ? 'Reset filters' : undefined}
      onAction={hasActiveFilters ? resetFilters : undefined}
    />
  );

  const footerComponent = isLoadingMore ? (
    <ActivityIndicator
      size="small"
      color={colors.accent}
      style={{ marginVertical: Spacing.md }}
    />
  ) : undefined;

  const listHeaderText = isLoading
    ? 'Loading notifications…'
    : viewMode === 'by_app'
      ? `${appGroups.length} ${appGroups.length === 1 ? 'app' : 'apps'} • ${records.length} ${records.length === 1 ? 'record' : 'records'}${hasMore ? ' (scroll for more)' : ''}`
      : `${records.length} ${records.length === 1 ? 'record' : 'records'} loaded${hasMore ? ' (scroll for more)' : ''}`;

  return (
    <ScreenContainer>
      <View style={styles.topArea}>
        <View style={styles.titleRow}>
          <Text style={[Typography.screenTitle, { color: colors.textPrimary }]}>
            Notification History
          </Text>

          <Pressable
            onPress={() => setSortOrder(sortOrder === 'newest' ? 'oldest' : 'newest')}
            style={[
              styles.sortBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="swap-vertical-outline" size={14} color={colors.textPrimary} />
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
              {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
            </Text>
          </Pressable>
        </View>

        {/* Search Bar + Icon-only View Toggle & Filter Toggle */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBar,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search title, text, sender, or app..."
              placeholderTextColor={colors.textMuted}
              style={[Typography.body, styles.searchInput, { color: colors.textPrimary }]}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() =>
              setViewMode((prev) => (prev === 'timeline' ? 'by_app' : 'timeline'))
            }
            accessibilityLabel={
              viewMode === 'timeline'
                ? 'Switch to app-grouped dropdown view'
                : 'Switch to chronological timeline view'
            }
            style={({ pressed }) => [
              styles.iconControlBtn,
              {
                backgroundColor:
                  viewMode === 'by_app' ? colors.accentSoft : colors.surface,
                borderColor: viewMode === 'by_app' ? colors.accent : colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            <Ionicons
              name={viewMode === 'by_app' ? 'apps-outline' : 'list-outline'}
              size={19}
              color={viewMode === 'by_app' ? colors.accent : colors.textPrimary}
            />
          </Pressable>

          <Pressable
            onPress={() => setFiltersExpanded((prev) => !prev)}
            accessibilityLabel={filtersExpanded ? 'Hide filters' : 'Show filters'}
            style={({ pressed }) => [
              styles.iconControlBtn,
              {
                backgroundColor:
                  filtersExpanded || hasChipFilters ? colors.accentSoft : colors.surface,
                borderColor:
                  filtersExpanded || hasChipFilters ? colors.accent : colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            <Ionicons
              name={filtersExpanded ? 'funnel' : 'funnel-outline'}
              size={18}
              color={
                filtersExpanded || hasChipFilters ? colors.accent : colors.textPrimary
              }
            />
            {!filtersExpanded && hasChipFilters ? (
              <View style={[styles.activeDot, { backgroundColor: colors.accent }]} />
            ) : null}
          </Pressable>
        </View>

        {/* Active Drill-Down / Deep-Link Context Strip */}
        {(selectedPackages.length > 1 ||
          weekdayIndex !== null ||
          hourOfDay !== null ||
          analyticsContextLabel) &&
        hasChipFilters ? (
          <View
            style={[
              styles.contextBanner,
              { backgroundColor: colors.accentSoft, borderColor: colors.border },
            ]}>
            <Text
              numberOfLines={1}
              style={[Typography.caption, { color: colors.textPrimary, flex: 1, fontWeight: '600' }]}>
              {analyticsContextLabel
                ? `Filtered: ${analyticsContextLabel}`
                : `${selectedPackages.length} selected apps`}
            </Text>
            <Pressable
              onPress={() => {
                setAnalyticsContextLabel(null);
                resetFilters();
              }}
              hitSlop={8}>
              <Text style={[Typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                Clear
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Collapsible 3 Filter Rows */}
        {filtersExpanded ? (
          <View style={styles.filtersContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}>
              {DATE_OPTIONS.map((option) => (
                <FilterChip
                  key={option.value}
                  label={option.label}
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

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}>
              {EVENT_OPTIONS.map((option) => (
                <FilterChip
                  key={option.value}
                  label={option.label}
                  selected={eventType === option.value}
                  onPress={() => setEventType(option.value)}
                />
              ))}
            </ScrollView>

            {apps.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}>
                <FilterChip
                  label="All Apps"
                  selected={selectedPackage === 'all' && selectedPackages.length === 0}
                  onPress={() => {
                    setSelectedPackage('all');
                    setSelectedPackages([]);
                  }}
                />
                {apps.map((app) => (
                  <FilterChip
                    key={app.packageName}
                    label={app.appName}
                    selected={
                      selectedPackage === app.packageName ||
                      selectedPackages.includes(app.packageName)
                    }
                    onPress={() => {
                      setSelectedPackages([]);
                      setSelectedPackage(app.packageName);
                    }}
                  />
                ))}
              </ScrollView>
            ) : null}
          </View>
        ) : null}
      </View>

      {viewMode === 'by_app' ? (
        <FlatList
          data={appGroups}
          keyExtractor={(item) => item.packageName}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl
              refreshing={isPullRefreshing}
              onRefresh={() => void handlePullRefresh()}
              tintColor={colors.accent}
            />
          }
          onEndReached={() => {
            if (hasMore) {
              void loadMore();
            }
          }}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            <Text
              style={[
                Typography.caption,
                { color: colors.textMuted, marginBottom: Spacing.xs },
              ]}>
              {listHeaderText}
            </Text>
          }
          ListFooterComponent={footerComponent}
          ListEmptyComponent={emptyComponent}
          renderItem={({ item }) => (
            <AppNotificationGroupCard
              group={item}
              iconUri={iconsByPackage[item.packageName]}
              appRedactPreviews={Boolean(appRedactMap[item.packageName])}
              expanded={Boolean(expandedPackages[item.packageName])}
              onToggleExpand={togglePackageExpanded}
              onPressNotification={setSelectedRecord}
            />
          )}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl
              refreshing={isPullRefreshing}
              onRefresh={() => void handlePullRefresh()}
              tintColor={colors.accent}
            />
          }
          onEndReached={() => {
            if (hasMore) {
              void loadMore();
            }
          }}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            <Text
              style={[
                Typography.caption,
                { color: colors.textMuted, marginBottom: Spacing.xs },
              ]}>
              {listHeaderText}
            </Text>
          }
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={[Typography.label, { color: colors.textSecondary }]}>
                {section.title.toUpperCase()}
              </Text>
            </View>
          )}
          ListFooterComponent={footerComponent}
          ListEmptyComponent={emptyComponent}
          renderItem={({ item }) => (
            <NotificationRow
              item={item}
              iconUri={iconsByPackage[item.packageName]}
              appRedactPreviews={Boolean(appRedactMap[item.packageName])}
              onPress={setSelectedRecord}
            />
          )}
        />
      )}

      <NotificationDetailModal
        record={selectedRecord}
        iconUri={selectedRecord ? iconsByPackage[selectedRecord.packageName] : null}
        onClose={() => setSelectedRecord(null)}
        onChanged={() => void refresh()}
      />

      <CustomDateRangeModal
        visible={customDateOpen}
        initialFromMs={customFromTimestamp}
        initialToMs={customToTimestamp}
        onApply={(fromMs, toMs) => {
          setCustomFromTimestamp(fromMs);
          setCustomToTimestamp(toMs);
          setDateRange(fromMs !== null || toMs !== null ? 'custom' : 'all');
        }}
        onClose={() => setCustomDateOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topArea: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
    gap: Spacing.xs + 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm,
    height: 44,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
  },
  iconControlBtn: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  activeDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  filtersContainer: {
    gap: Spacing.xs,
  },
  filterRow: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  listContent: {
    padding: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xxl,
  },
  sectionHeader: {
    paddingTop: Spacing.xs + 2,
    paddingBottom: Spacing.xs,
  },
  separator: {
    height: Spacing.xs,
  },
  contextBanner: {
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
});

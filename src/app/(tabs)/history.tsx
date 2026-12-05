import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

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
    resetFilters,
    refresh,
    loadMore,
  } = useNotificationArchive();

  const [selectedRecord, setSelectedRecord] = useState<NotificationRecord | null>(null);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const [customDateOpen, setCustomDateOpen] = useState(false);

  const packageNames = useMemo(
    () => records.map((item) => item.packageName),
    [records],
  );
  const iconsByPackage = useAppIcons(packageNames);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedPackage !== 'all' ||
    dateRange !== 'all' ||
    eventType !== 'ALL' ||
    sortOrder !== 'newest';

  const handlePullRefresh = async () => {
    setIsPullRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsPullRefreshing(false);
    }
  };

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

        {/* Search Input */}
        <View
          style={[
            styles.searchBar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search title, text, sender, conversation, or app..."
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

        {/* Date Filter Row */}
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

        {/* Event Type Filter Row */}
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

        {/* App Filter Row */}
        {apps.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}>
            <FilterChip
              label="All Apps"
              selected={selectedPackage === 'all'}
              onPress={() => setSelectedPackage('all')}
            />
            {apps.map((app) => (
              <FilterChip
                key={app.packageName}
                label={app.appName}
                selected={selectedPackage === app.packageName}
                onPress={() => setSelectedPackage(app.packageName)}
              />
            ))}
          </ScrollView>
        ) : null}
      </View>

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
            {isLoading
              ? 'Loading notifications…'
              : `${records.length} ${records.length === 1 ? 'record' : 'records'} loaded${hasMore ? ' (scroll for more)' : ''}`}
          </Text>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={[Typography.label, { color: colors.textSecondary }]}>
              {section.title.toUpperCase()}
            </Text>
          </View>
        )}
        ListFooterComponent={
          isLoadingMore ? (
            <ActivityIndicator
              size="small"
              color={colors.accent}
              style={{ marginVertical: Spacing.md }}
            />
          ) : undefined
        }
        ListEmptyComponent={
          isLoading ? undefined : (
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
          )
        }
        renderItem={({ item }) => (
          <NotificationRow
            item={item}
            iconUri={iconsByPackage[item.packageName]}
            appRedactPreviews={Boolean(appRedactMap[item.packageName])}
            onPress={setSelectedRecord}
          />
        )}
      />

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
  searchBar: {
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
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  separator: {
    height: Spacing.xs,
  },
});

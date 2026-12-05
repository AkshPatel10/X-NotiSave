import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppIconBadge } from '@/components/AppIconBadge';
import { useAppTheme } from '@/hooks/useAppTheme';
import { Radii, Spacing, Typography } from '@/theme/tokens';
import { MonitoredAppRecord } from '@/types/notification';

interface AnalyticsMultiAppModalProps {
  visible: boolean;
  apps: MonitoredAppRecord[];
  selectedPackages: string[];
  iconsByPackage: Record<string, string | null>;
  onApply: (packageNames: string[]) => void;
  onClose: () => void;
}

export function AnalyticsMultiAppModal({
  visible,
  apps,
  selectedPackages,
  iconsByPackage,
  onApply,
  onClose,
}: AnalyticsMultiAppModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible ? (
        <AnalyticsMultiAppSheet
          apps={apps}
          selectedPackages={selectedPackages}
          iconsByPackage={iconsByPackage}
          onApply={onApply}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function AnalyticsMultiAppSheet({
  apps,
  selectedPackages,
  iconsByPackage,
  onApply,
  onClose,
}: Omit<AnalyticsMultiAppModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const [search, setSearch] = useState('');
  const [draftSelected, setDraftSelected] = useState<string[]>(() => selectedPackages);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = apps.filter((item) => {
      if (!q) return true;
      return (
        item.appName.toLowerCase().includes(q) ||
        item.packageName.toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      if (b.notificationCount !== a.notificationCount) {
        return b.notificationCount - a.notificationCount;
      }
      return a.appName.localeCompare(b.appName);
    });
  }, [apps, search]);

  const selectedSet = useMemo(() => new Set(draftSelected), [draftSelected]);

  const togglePackage = (pkg: string) => {
    setDraftSelected((prev) =>
      prev.includes(pkg) ? prev.filter((item) => item !== pkg) : [...prev, pkg],
    );
  };

  const handleSelectAllFiltered = () => {
    const allFiltered = filteredApps.map((item) => item.packageName);
    if (allFiltered.length === 0) return;
    setDraftSelected((prev) => Array.from(new Set([...prev, ...allFiltered])));
  };

  const handleClear = () => {
    setDraftSelected([]);
  };

  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
        ]}>
        <View style={styles.header}>
          <View>
            <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>
              Filter Applications
            </Text>
            <Text style={[Typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
              {draftSelected.length === 0
                ? 'All apps included'
                : `${draftSelected.length} ${draftSelected.length === 1 ? 'app' : 'apps'} selected`}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="close" size={18} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View
          style={[
            styles.searchBar,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}>
          <Ionicons name="search-outline" size={16} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search app or package..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={[Typography.body, styles.searchInput, { color: colors.textPrimary }]}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.toolbarRow}>
          <Pressable
            onPress={handleSelectAllFiltered}
            style={[
              styles.smallAction,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}>
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
              Select All
            </Text>
          </Pressable>
          <Pressable
            onPress={handleClear}
            style={[
              styles.smallAction,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}>
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
              Clear (All Apps)
            </Text>
          </Pressable>
        </View>

        <FlatList
          data={filteredApps}
          keyExtractor={(item) => item.packageName}
          style={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Text
              style={[
                Typography.caption,
                { color: colors.textMuted, textAlign: 'center', paddingVertical: Spacing.lg },
              ]}>
              No matching applications found.
            </Text>
          }
          renderItem={({ item }) => {
            const isSelected = selectedSet.has(item.packageName);
            return (
              <Pressable
                onPress={() => togglePackage(item.packageName)}
                style={[
                  styles.appRow,
                  {
                    backgroundColor: isSelected ? colors.accentSoft : colors.surface,
                    borderColor: isSelected ? colors.accent : colors.border,
                  },
                ]}>
                <AppIconBadge
                  packageName={item.packageName}
                  appName={item.appName}
                  iconUri={iconsByPackage[item.packageName]}
                  size={32}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
                    {item.appName}
                  </Text>
                  <Text numberOfLines={1} style={[Typography.caption, { color: colors.textMuted }]}>
                    {item.notificationCount} saved
                    {item.isInstalled === false ? ' • Uninstalled' : ''}
                  </Text>
                </View>
                <Ionicons
                  name={isSelected ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={isSelected ? colors.accent : colors.textMuted}
                />
              </Pressable>
            );
          }}
        />

        <View style={styles.footerActions}>
          <Pressable
            onPress={onClose}
            style={[
              styles.footerBtn,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              onApply(draftSelected);
              onClose();
            }}
            style={[styles.footerBtn, { backgroundColor: colors.accent }]}>
            <Text style={[Typography.bodyMedium, { color: colors.accentText }]}>
              Apply Filter
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    maxHeight: '82%',
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
  },
  toolbarRow: {
    marginTop: Spacing.xs,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  smallAction: {
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
  },
  list: {
    marginTop: Spacing.sm,
    maxHeight: 340,
  },
  appRow: {
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  footerActions: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  footerBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: Radii.sm,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
});

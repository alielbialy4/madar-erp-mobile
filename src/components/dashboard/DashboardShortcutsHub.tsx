import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppSearchField } from '@/components/ui/AppSearchField';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText as Text } from '@/components/ui/AppText';
import { resolveSidebarIcon } from '@/constants/sidebarIcons';
import { buildDashboardShortcutGroups, filterDashboardShortcutGroups } from '@/navigation/buildDashboardShortcutGroups';
import { navigateSidebarAction } from '@/navigation/sidebarNavigation';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { useColors } from '@/hooks/useColors';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';

function shortcutColumns(width: number): number {
  if (width >= 1200) return 4;
  if (width >= 900) return 3;
  if (width >= 600) return 2;
  return 2;
}

type Props = {
  navigation: BottomTabNavigationProp<MainTabParamList>;
};

/**
 * MADAR Signature Editorial 2.0 — Quick Module Launcher.
 * Clean theme-aware reading surfaces, Signature Orange & Navy icon wells, and category filter pills.
 */
export function DashboardShortcutsHub({ navigation }: Props) {
  const c = useColors();
  const { t: tr } = useBranchSettingsLocale();
  const { width } = useWindowDimensions();
  const columns = shortcutColumns(width);
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const { can, hasFeature } = usePermissions();
  const [query, setQuery] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');

  const groups = useMemo(
    () =>
      buildDashboardShortcutGroups(
        Boolean(user?.is_super_admin),
        (perm) => can(perm),
        viewMode,
        (feature) => hasFeature(feature),
      ),
    [can, hasFeature, user?.is_super_admin, viewMode],
  );

  const filtered = useMemo(() => {
    const byQuery = filterDashboardShortcutGroups(groups, query);
    if (query.trim() || selectedGroupId === 'all') return byQuery;
    return byQuery.filter((g) => g.id === selectedGroupId);
  }, [groups, query, selectedGroupId]);

  if (groups.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={[styles.topRow, flexRow]}>
        <View style={styles.titleBlock}>
          <Text style={[styles.eyebrow, { color: c.primary }]} translate={false}>{tr('الوصول السريع', 'Quick Access')}</Text>
          <Text style={[styles.title, { color: c.text }]} translate={false}>{tr('وحدات النظام', 'System Modules')}</Text>
        </View>
        <View style={styles.searchWrap}>
          <AppSearchField compact value={query} onChangeText={setQuery} placeholder={tr('ابحث في الوحدات...', 'Search modules...')} />
        </View>
      </View>

      {!query.trim() && groups.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPills}>
          <Pressable
            onPress={() => setSelectedGroupId('all')}
            style={[
              styles.filterPill,
              {
                backgroundColor: selectedGroupId === 'all' ? c.signatureNavy : c.surface,
                borderColor: selectedGroupId === 'all' ? c.signatureNavy : c.border,
              },
            ]}
          >
            <Text style={[styles.filterPillText, { color: selectedGroupId === 'all' ? c.onPrimary : c.text }]} translate={false}>
              {tr('الكل', 'All')}
            </Text>
          </Pressable>
          {groups.map((g) => {
            const active = selectedGroupId === g.id;
            return (
              <Pressable
                key={g.id}
                onPress={() => setSelectedGroupId(g.id)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? c.primary : c.surface,
                    borderColor: active ? c.primary : c.border,
                  },
                ]}
              >
                <Text style={[styles.filterPillText, { color: active ? c.onPrimary : c.text }]}>
                  {g.title} ({g.items.length})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <View style={[styles.hubCard, { backgroundColor: c.surface, borderColor: c.border }]}>
        {filtered.length === 0 ? (
          <Text style={[styles.noResults, { color: c.textMuted }]}>لا توجد نتائج مطابقة.</Text>
        ) : (
          filtered.map((group, gIdx) => (
            <View
              key={group.id}
              style={[
                styles.group,
                gIdx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSubtle, paddingTop: spacing.md },
              ]}
            >
              <View style={[styles.groupHeader, flexRow]}>
                <Text style={[styles.groupTitle, { color: c.text }]}>{group.title}</Text>
                <View style={[styles.groupCount, { backgroundColor: c.softPrimary, borderColor: c.border }]}>
                  <Text style={[styles.groupCountText, { color: c.primary }]}>{group.items.length}</Text>
                </View>
              </View>
              <View style={styles.grid}>
                {group.items.map((item) => {
                  const iconName = resolveSidebarIcon(item.icon);
                  const colWidth = 100 / columns;
                  return (
                    <View
                      key={item.id}
                      style={{
                        width: `${colWidth}%` as `${number}%`,
                        padding: 4,
                      }}
                    >
                      <Pressable
                        onPress={() => navigateSidebarAction(navigation, item.nav)}
                        style={({ pressed }) => [
                          styles.shortcutCard,
                          flexRow,
                          {
                            borderColor: c.border,
                            backgroundColor: pressed ? c.surfaceHover : c.background,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={item.label}
                      >
                        <View style={[styles.shortcutIcon, { backgroundColor: c.softPrimary, borderColor: c.border }]}>
                          <AppIcon name={iconName} size={17} color={c.primary} weight="duotone" />
                        </View>
                        <Text style={[styles.shortcutLabel, { color: c.text }]} numberOfLines={1}>
                          {item.label}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
    width: '100%',
  },
  topRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  titleBlock: {
    gap: 2,
    flexShrink: 0,
  },
  eyebrow: {
    ...textStart,
    fontSize: 11,
    fontFamily: fonts.bold,
  },
  title: {
    ...textStart,
    fontSize: typography.sectionTitle,
    fontFamily: fonts.bold,
  },
  searchWrap: {
    flex: 1,
    minWidth: 160,
    maxWidth: 280,
  },
  filterPills: {
    ...flexRow,
    gap: spacing.xs,
    paddingVertical: 2,
  },
  filterPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  filterPillText: {
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  hubCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: spacing.md,
    gap: spacing.md,
  },
  noResults: {
    ...textStart,
    textAlign: 'center',
    paddingVertical: spacing.md,
    fontSize: typography.small,
    fontFamily: fonts.regular,
  },
  group: {
    gap: spacing.sm,
  },
  groupHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupTitle: {
    ...textStart,
    fontSize: typography.body,
    fontFamily: fonts.bold,
  },
  groupCount: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  groupCountText: {
    fontSize: typography.micro,
    fontFamily: fonts.bold,
  },
  grid: {
    ...flexRow,
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  shortcutCard: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    minHeight: 48,
  },
  shortcutIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  shortcutLabel: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
});

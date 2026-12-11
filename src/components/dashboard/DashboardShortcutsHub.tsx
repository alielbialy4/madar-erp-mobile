import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppSearchField } from '@/components/ui/AppSearchField';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText as Text } from '@/components/ui/AppText';
import { resolveSidebarIcon } from '@/constants/sidebarIcons';
import { buildDashboardShortcutGroups, filterDashboardShortcutGroups } from '@/navigation/buildDashboardShortcutGroups';
import { navigateSidebarAction } from '@/navigation/sidebarNavigation';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useLocaleStore } from '@/store/localeStore';
import { usePermissions } from '@/hooks/usePermissions';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { useTu } from '@/i18n/useTu';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { chevronForwardIcon } from '@/utils/rtl';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';

function shortcutColumns(width: number): number {
  if (width >= 1120) return 4;
  if (width >= 820) return 3;
  if (width < 350) return 1;
  return 2;
}

type Props = {
  navigation: BottomTabNavigationProp<MainTabParamList>;
};

export function DashboardShortcutsHub({ navigation }: Props) {
  const c = useColors();
  const tx = useTu();
  const { width } = useWindowDimensions();
  const columns = shortcutColumns(width);
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const language = useLocaleStore((s) => s.language);
  const { can, hasFeature } = usePermissions();
  const [query, setQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const groups = useMemo(
    () =>
      buildDashboardShortcutGroups(
        Boolean(user?.is_super_admin),
        (perm) => can(perm),
        viewMode,
        (feature) => hasFeature(feature),
        language,
      ),
    [can, hasFeature, language, user?.is_super_admin, viewMode],
  );

  const filtered = useMemo(() => filterDashboardShortcutGroups(groups, query), [groups, query]);

  if (groups.length === 0) return null;

  const basisPercent = columns === 4 ? '24%' : columns === 3 ? '32%' : columns === 1 ? '100%' : '48%';

  return (
    <View style={styles.section}>
      <View style={[styles.hubCard, { backgroundColor: c.surface, borderColor: c.borderSubtle }, elevation(c, 'sm')]}>
        <View style={[styles.topRow, { borderBottomColor: c.borderSubtle }]}>
          <View style={styles.titleBlock}>
            <Text style={[styles.title, { color: c.text }]}>{tx('dashboard.shortcuts.title')}</Text>
            <Text style={[styles.subtitle, { color: c.textMuted }]}>{tx('dashboard.shortcuts.description')}</Text>
          </View>
          <View style={styles.searchWrap}>
            <AppSearchField compact value={query} onChangeText={setQuery} />
          </View>
        </View>

        <View style={styles.groupsBody}>
          {filtered.length === 0 ? (
            <Text style={[styles.noResults, { color: c.textMuted }]}>{tx('لا توجد نتائج مطابقة.')}</Text>
          ) : (
            filtered.map((group, groupIndex) => {
              const isSearching = query.trim().length > 0;
              const isExpanded = isSearching || (expandedGroups[group.id] ?? groupIndex === 0);
              return (
              <View key={group.id} style={styles.group}>
                <Pressable
                  onPress={() =>
                    setExpandedGroups((prev) => ({
                      ...prev,
                      [group.id]: !(prev[group.id] ?? groupIndex === 0),
                    }))
                  }
                  accessibilityRole="button"
                  style={styles.groupHeader}
                >
                  <Text style={[styles.groupTitle, { color: c.textMuted }]}>{group.title}</Text>
                  <View style={[styles.groupCount, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                    <Text translate={false} style={[styles.groupCountText, { color: c.textMuted }]}>
                      {group.items.length}
                    </Text>
                  </View>
                  <MaterialIcons
                    name={isExpanded ? 'expand-less' : 'expand-more'}
                    size={18}
                    color={c.textCaption}
                    style={{ marginStart: 'auto' }}
                  />
                </Pressable>

                {isExpanded ? <View style={styles.grid}>
                  {group.items.map((item) => {
                    const iconName = resolveSidebarIcon(item.icon);
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => navigateSidebarAction(navigation, item.nav)}
                        style={({ pressed }) => [
                          styles.shortcutCard,
                          {
                            width: basisPercent as `${number}%`,
                            maxWidth: basisPercent as `${number}%`,
                            borderColor: pressed ? c.softPrimaryBorder : c.borderSubtle,
                            backgroundColor: pressed ? c.softPrimary : c.surfaceMuted,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={item.label}
                      >
                        <View
                          style={[
                            styles.shortcutIcon,
                            { borderColor: c.softPrimaryBorder, backgroundColor: c.softPrimary },
                          ]}
                        >
                          <AppIcon name={iconName} size={16} color={c.accent} weight="duotone" />
                        </View>
                        <Text style={[styles.shortcutLabel, { color: c.text }]} numberOfLines={2}>
                          {item.label}
                        </Text>
                        <MaterialIcons
                          name={chevronForwardIcon()}
                          size={15}
                          color={c.textCaption}
                          style={{ flexShrink: 0 }}
                        />
                      </Pressable>
                    );
                  })}
                </View> : null}
              </View>
            );
            })
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    width: '100%',
  },
  hubCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  topRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  titleBlock: {
    flexShrink: 1,
    gap: 2,
  },
  title: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  subtitle: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
  },
  searchWrap: {
    flex: 1,
    minWidth: 180,
    maxWidth: 300,
  },
  groupsBody: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  noResults: {
    textAlign: 'center',
    paddingVertical: spacing.lg,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
  group: {
    gap: spacing.sm,
  },
  groupHeader: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  groupTitle: {
    ...textStart,
    fontSize: 11.5,
    fontFamily: fonts.bold,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  groupCount: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  groupCountText: {
    fontSize: 10,
    fontFamily: fonts.bold,
  },
  grid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  shortcutCard: {
    ...flexRow,
    minWidth: 0,
    minHeight: 46,
    borderRadius: radius.button,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    gap: spacing.xs + 2,
    alignItems: 'center',
    overflow: 'hidden',
  },
  shortcutIcon: {
    width: 30,
    height: 30,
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
    flexShrink: 1,
    fontSize: 12.5,
    fontFamily: fonts.bold,
    lineHeight: 16,
  },
});

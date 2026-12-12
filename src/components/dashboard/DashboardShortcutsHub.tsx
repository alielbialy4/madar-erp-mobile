import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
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
import type { AppColors } from '@/constants/colors';
import { elevation } from '@/constants/elevation';
import { useTu } from '@/i18n/useTu';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { chevronForwardIcon } from '@/utils/rtl';
import { KPI_TONE_STYLES, type KpiTone } from './dashboardStyles';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';

const GROUP_TONES: readonly KpiTone[] = ['info', 'success', 'warning', 'accent', 'neutral'];

function shortcutColumns(width: number): number {
  if (width >= 1120) return 4;
  if (width >= 780) return 3;
  if (width < 360) return 1;
  return 2;
}

function resolveToneColors(c: AppColors, tone: KpiTone) {
  const def = KPI_TONE_STYLES[tone];
  return {
    bg: c[def.bg as keyof AppColors] as string,
    border: c[def.border as keyof AppColors] as string,
    icon: c[def.icon as keyof AppColors] as string,
  };
}

type Props = {
  navigation: BottomTabNavigationProp<MainTabParamList>;
};

export function DashboardShortcutsHub({ navigation }: Props) {
  const c = useColors();
  const tx = useTu();
  const { width } = useWindowDimensions();
  const columns = shortcutColumns(width);
  const twoColGroups = width >= 760;
  const compactHeader = width < 580;
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const language = useLocaleStore((s) => s.language);
  const { can, hasFeature } = usePermissions();
  const [query, setQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const langPrefix = (language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) =>
    langPrefix === 'fr' ? fr : langPrefix === 'en' ? en : ar;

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
  const totalShortcuts = useMemo(
    () => groups.reduce((sum, g) => sum + g.items.length, 0),
    [groups],
  );

  if (groups.length === 0) return null;

  const isSearching = query.trim().length > 0;
  const allExpanded =
    filtered.length > 0 &&
    filtered.every((group, idx) => expandedGroups[group.id] ?? idx === 0);

  const toggleAll = () => {
    const nextValue = !allExpanded;
    const nextMap: Record<string, boolean> = {};
    for (const g of groups) nextMap[g.id] = nextValue;
    setExpandedGroups(nextMap);
  };

  const itemBasis =
    columns === 4 ? '24%' : columns === 3 ? '32.2%' : columns === 1 ? '100%' : '48.6%';

  return (
    <View style={styles.section}>
      <View style={[styles.hubCard, { backgroundColor: c.surface, borderColor: c.borderSubtle }, elevation(c, 'sm')]}>
        <View style={[styles.topRow, { borderBottomColor: c.borderSubtle }]}>
          <View style={styles.headerLead}>
            <View
              style={[
                styles.headerIconWell,
                { backgroundColor: c.softPrimary, borderColor: c.accentBorder },
              ]}
            >
              <AppIcon name="bolt" size={20} color={c.accent} weight="duotone" />
            </View>
            <View style={styles.titleBlock}>
              <View style={styles.titleLine}>
                <Text style={[styles.title, { color: c.text }]}>{tx('dashboard.shortcuts.title')}</Text>
                <View style={[styles.totalPill, { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder }]}>
                  <Text numeric translate={false} style={[styles.totalPillText, { color: c.accent }]}>
                    {totalShortcuts}
                  </Text>
                </View>
              </View>
              <Text style={[styles.subtitle, { color: c.textMuted }]}>
                {tx('dashboard.shortcuts.description')}
              </Text>
            </View>
          </View>

          <View style={[styles.controlsRow, compactHeader && styles.controlsRowFull]}>
            <View style={[styles.searchWrap, compactHeader && styles.searchWrapFull]}>
              <AppSearchField
                compact
                value={query}
                onChangeText={setQuery}
                placeholder={L('ابحث في الاختصارات...', 'Search shortcuts...', 'Rechercher...')}
              />
            </View>
            {!isSearching && filtered.length > 1 ? (
              <Pressable
                onPress={toggleAll}
                accessibilityRole="button"
                accessibilityLabel={
                  allExpanded
                    ? L('طي الكل', 'Collapse all', 'Tout réduire')
                    : L('توسيع الكل', 'Expand all', 'Tout développer')
                }
                style={({ pressed }) => [
                  styles.toggleAllBtn,
                  {
                    backgroundColor: pressed ? c.softPrimary : c.surfaceMuted,
                    borderColor: pressed ? c.softPrimaryBorder : c.borderSubtle,
                  },
                ]}
              >
                <AppIcon
                  name={allExpanded ? 'expand-less' : 'expand-more'}
                  size={16}
                  color={c.textSecondary}
                />
                <Text style={[styles.toggleAllText, { color: c.textSecondary }]}>
                  {allExpanded
                    ? L('طي الكل', 'Collapse all', 'Tout réduire')
                    : L('توسيع الكل', 'Expand all', 'Tout développer')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.groupsBody}>
          {filtered.length === 0 ? (
            <View style={styles.noResultsBox}>
              <AppIcon name="search" size={22} color={c.textCaption} />
              <Text style={[styles.noResults, { color: c.textMuted }]}>
                {tx('لا توجد نتائج مطابقة.')}
              </Text>
            </View>
          ) : (
            <View style={styles.groupsBento}>
              {filtered.map((group, groupIndex) => {
                const isExpanded = isSearching || (expandedGroups[group.id] ?? groupIndex === 0);
                const groupTone = GROUP_TONES[groupIndex % GROUP_TONES.length];
                const toneColors = resolveToneColors(c, groupTone);
                const groupIcon = resolveSidebarIcon(group.icon);
                const previewItems = group.items.slice(0, 3).map((i) => i.label);
                const extraCount = Math.max(group.items.length - 3, 0);
                const previewText =
                  extraCount > 0
                    ? `${previewItems.join(' · ')} +${extraCount}`
                    : previewItems.join(' · ');

                return (
                  <View
                    key={group.id}
                    style={[
                      styles.groupCard,
                      isExpanded || !twoColGroups ? styles.groupCardFull : styles.groupCardHalf,
                      {
                        backgroundColor: isExpanded ? c.surface : c.surfaceMuted,
                        borderColor: isExpanded ? c.softPrimaryBorder : c.borderSubtle,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() =>
                        setExpandedGroups((prev) => ({
                          ...prev,
                          [group.id]: !(prev[group.id] ?? groupIndex === 0),
                        }))
                      }
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isExpanded }}
                      style={({ pressed }) => [
                        styles.groupHeader,
                        isExpanded && { borderBottomWidth: 1, borderBottomColor: c.borderSubtle },
                        pressed && { backgroundColor: c.softPrimary },
                      ]}
                    >
                      <View style={styles.groupHeaderStart}>
                        <View
                          style={[
                            styles.groupIconWell,
                            { backgroundColor: toneColors.bg, borderColor: toneColors.border },
                          ]}
                        >
                          <AppIcon name={groupIcon} size={18} color={toneColors.icon} weight="duotone" />
                        </View>
                        <View style={styles.groupCopy}>
                          <Text style={[styles.groupTitle, { color: c.text }]} numberOfLines={1}>
                            {group.title}
                          </Text>
                          {!isExpanded && previewText ? (
                            <Text style={[styles.groupPreview, { color: c.textMuted }]} numberOfLines={1}>
                              {previewText}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      <View style={styles.groupHeaderEnd}>
                        <View
                          style={[
                            styles.groupCount,
                            {
                              backgroundColor: isExpanded ? c.softPrimary : c.surface,
                              borderColor: isExpanded ? c.softPrimaryBorder : c.borderSubtle,
                            },
                          ]}
                        >
                          <Text
                            numeric
                            translate={false}
                            style={[
                              styles.groupCountText,
                              { color: isExpanded ? c.accent : c.textSecondary },
                            ]}
                          >
                            {group.items.length}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.chevronBtn,
                            {
                              backgroundColor: isExpanded ? c.softPrimary : c.surface,
                              borderColor: isExpanded ? c.softPrimaryBorder : c.borderSubtle,
                            },
                          ]}
                        >
                          <AppIcon
                            name={isExpanded ? 'expand-less' : 'expand-more'}
                            size={16}
                            color={isExpanded ? c.accent : c.textMuted}
                          />
                        </View>
                      </View>
                    </Pressable>

                    {isExpanded ? (
                      <View style={styles.grid}>
                        {group.items.map((item, itemIdx) => {
                          const effectiveCols =
                            columns > 1 && group.items.length < columns
                              ? Math.max(group.items.length, 2)
                              : columns;
                          const groupItemBasis =
                            effectiveCols === 4
                              ? '24%'
                              : effectiveCols === 3
                                ? '32.2%'
                                : effectiveCols === 1
                                  ? '100%'
                                  : '48.6%';
                          const iconName = resolveSidebarIcon(item.icon || group.icon);
                          const itemTone = GROUP_TONES[(groupIndex + itemIdx) % GROUP_TONES.length];
                          const itemColors = resolveToneColors(c, itemTone);
                          return (
                            <Pressable
                              key={item.id}
                              onPress={() => navigateSidebarAction(navigation, item.nav)}
                              style={({ pressed }) => [
                                styles.shortcutCard,
                                {
                                  width: groupItemBasis as `${number}%`,
                                  maxWidth: groupItemBasis as `${number}%`,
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
                                  { borderColor: itemColors.border, backgroundColor: itemColors.bg },
                                ]}
                              >
                                <AppIcon name={iconName} size={17} color={itemColors.icon} weight="duotone" />
                              </View>
                              <Text style={[styles.shortcutLabel, { color: c.text }]} numberOfLines={2}>
                                {item.label}
                              </Text>
                              <AppIcon name={chevronForwardIcon()} size={14} color={c.textCaption} />
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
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
    borderRadius: radius.xxl,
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
    paddingVertical: spacing.md + 2,
    borderBottomWidth: 1,
  },
  headerLead: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    flexShrink: 1,
    minWidth: 200,
  },
  headerIconWell: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleBlock: {
    flexShrink: 1,
    gap: 2,
  },
  titleLine: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.extraBold,
  },
  totalPill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  totalPillText: {
    fontSize: 11,
    fontFamily: fonts.bold,
  },
  subtitle: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
  },
  controlsRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  controlsRowFull: {
    width: '100%',
  },
  searchWrap: {
    minWidth: 232,
    maxWidth: 290,
  },
  searchWrapFull: {
    flex: 1,
    maxWidth: '100%',
    minWidth: 0,
  },
  toggleAllBtn: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    flexShrink: 0,
  },
  toggleAllText: {
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
  groupsBody: {
    padding: spacing.lg,
  },
  noResultsBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xl,
  },
  noResults: {
    textAlign: 'center',
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
  groupsBento: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  groupCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  groupCardFull: {
    width: '100%',
    flexBasis: '100%',
  },
  groupCardHalf: {
    flexGrow: 1,
    flexBasis: '48%',
    minWidth: 290,
  },
  groupHeader: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  groupHeaderStart: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm + 2,
    flex: 1,
    minWidth: 0,
  },
  groupIconWell: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  groupCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  groupTitle: {
    ...textStart,
    fontSize: 13.5,
    fontFamily: fonts.bold,
    lineHeight: 18,
  },
  groupPreview: {
    ...textStart,
    fontSize: 11.5,
    fontFamily: fonts.regular,
    lineHeight: 15,
  },
  groupHeaderEnd: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexShrink: 0,
  },
  groupCount: {
    borderRadius: radius.pill,
    borderWidth: 1,
    minWidth: 26,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupCountText: {
    fontSize: 11,
    fontFamily: fonts.bold,
  },
  chevronBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
    padding: spacing.md,
  },
  shortcutCard: {
    ...flexRow,
    minWidth: 0,
    minHeight: 52,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 3,
    gap: spacing.sm,
    alignItems: 'center',
    overflow: 'hidden',
  },
  shortcutIcon: {
    width: 34,
    height: 34,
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
    lineHeight: 17,
  },
});

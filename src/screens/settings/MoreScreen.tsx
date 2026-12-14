import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppChip, AppIcon, AppSearchField, AppText as Text } from '@/components/ui';
import { HubGrid } from '@/components/navigation/HubGrid';
import { buildMobileSidebarMenu } from '@/navigation/buildSidebarMenu';
import { buildMoreHubGroups } from '@/navigation/moreModuleHub';
import type { MoreHubGroupId, MoreHubItem } from '@/navigation/moreModuleHub';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import type { AppColors } from '@/constants/colors';
import { elevation } from '@/constants/elevation';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { useNavShell } from '@/navigation/NavShellContext';

type GroupFilter = 'all' | MoreHubGroupId;

function navigateFromMore(
  navigation: {
    navigate: (a: string, b?: object) => void;
    getParent?: () => { navigate: (a: string, b?: object) => void } | undefined;
  },
  action: SidebarNavAction,
) {
  if (action.kind === 'tab') {
    navigation.getParent?.()?.navigate(action.tab);
    return;
  }
  if (action.kind === 'products') {
    navigation.getParent?.()?.navigate('ProductsTab', { screen: action.screen, params: action.params });
    return;
  }
  if (action.kind === 'sales') {
    navigation.getParent?.()?.navigate('SalesTab', { screen: action.screen, params: action.params });
    return;
  }
  navigation.navigate(action.screen, action.params);
}

export function MoreScreen({
  navigation,
}: {
  navigation: {
    navigate: (a: string, b?: object) => void;
    getParent?: () => { navigate: (a: string, b?: object) => void } | undefined;
  };
}) {
  const c = useColors();
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const copy = useMemo(
    () =>
      lang.startsWith('fr')
        ? {
            eyebrow: 'Centre des opérations',
            title: 'Modules & Opérations',
            subtitle: 'Accédez directement à chaque module autorisé selon la succursale active.',
            availableStat: 'modules actifs',
            resultsStat: 'résultats',
            searchPlaceholder: 'Rechercher un module...',
            quickJump: 'Recherche rapide',
            fullMenu: 'Menu complet',
            all: 'Tous',
            emptyTitle: 'Aucun module correspondant',
            emptySub: 'Modifiez votre recherche ou affichez tous les groupes.',
          }
        : lang.startsWith('en')
          ? {
              eyebrow: 'Operations Hub',
              title: 'Modules & Operations',
              subtitle: 'Jump straight into any authorized module for the active branch context.',
              availableStat: 'available modules',
              resultsStat: 'matches',
              searchPlaceholder: 'Search modules...',
              quickJump: 'Quick Jump',
              fullMenu: 'Full Menu',
              all: 'All',
              emptyTitle: 'No matching modules',
              emptySub: 'Try another search term or view all module groups.',
            }
          : {
              eyebrow: 'مركز العمل',
              title: 'الوحدات والعمليات',
              subtitle: 'انتقل مباشرة إلى المهمة المطلوبة؛ الوحدات والصلاحيات تتبع سياق الفرع الحالي.',
              availableStat: 'وحدة متاحة',
              resultsStat: 'نتيجة مطابقة',
              searchPlaceholder: 'ابحث باسم العملية أو الوحدة...',
              quickJump: 'انتقال سريع',
              fullMenu: 'القائمة الجانبية',
              all: 'الكل',
              emptyTitle: 'لا توجد عملية مطابقة',
              emptySub: 'غيّر عبارة البحث أو اعرض كل مجموعات العمل.',
            },
    [lang],
  );

  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const columns = width >= 1040 ? 3 : width >= 640 ? 2 : 1;
  const styles = useMemo(() => createStyles(c, tablet), [c, tablet]);
  const { openDrawer, openCommandPalette } = useNavShell();

  const user = useAuthStore((state) => state.user);
  const viewMode = useBranchStore((state) => state.viewMode);
  const { can, hasFeature } = usePermissions();
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');

  const allGroups = useMemo(() => {
    const menu = buildMobileSidebarMenu(
      Boolean(user?.is_super_admin),
      (perm) => can(perm),
      viewMode,
      (feature) => hasFeature(feature),
      lang,
    );
    const built = buildMoreHubGroups(menu);
    const q = query.trim().toLowerCase();
    if (!q) return built;
    return built
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.description?.toLowerCase().includes(q) ?? false),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [can, hasFeature, lang, query, user?.is_super_admin, viewMode]);

  const visibleGroups =
    groupFilter === 'all' ? allGroups : allGroups.filter((group) => group.id === groupFilter);
  const totalModules = allGroups.reduce((sum, group) => sum + group.items.length, 0);

  const handleItemPress = (item: MoreHubItem) => {
    if (item.nav) navigateFromMore(navigation, item.nav);
  };

  return (
    <AppScreen
      title={copy.title}
      subtitle={copy.eyebrow}
      noHeader
      scroll
      contentStyle={styles.screen}
    >
      {/* Unified Inline Hub Header (No orphaned floating stat pill row) */}
      <View style={styles.heroHeader}>
        <View style={styles.heroLead}>
          <View style={[styles.heroIconWell, { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder }]}>
            <AppIcon name="apps" size={22} color={c.accent} weight="duotone" />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
            <View style={styles.titleRow}>
              <Text style={styles.pageTitle}>{copy.title}</Text>
              <AppBadge
                label={`${totalModules} ${query ? copy.resultsStat : copy.availableStat}`}
                tone="info"
              />
            </View>
            <Text style={styles.pageSubtitle} numberOfLines={2}>
              {copy.subtitle}
            </Text>
          </View>
        </View>
      </View>

      <View style={[styles.commandCard, elevation(c, 'sm')]}>
        <View style={tablet ? styles.finderTablet : styles.finder}>
          <View style={tablet ? styles.searchTablet : undefined}>
            <AppSearchField
              value={query}
              onChangeText={setQuery}
              placeholder={copy.searchPlaceholder}
              compact
            />
          </View>
          <View style={styles.quickActions}>
            <Pressable
              onPress={openCommandPalette}
              style={({ pressed }) => [
                styles.quickAction,
                pressed && { backgroundColor: c.surfaceMuted },
              ]}
              accessibilityRole="button"
            >
              <AppIcon name="bolt" size={16} color={c.accent} weight="fill" />
              <Text style={styles.quickActionLabel}>{copy.quickJump}</Text>
            </Pressable>
            {!tablet ? (
              <Pressable
                onPress={openDrawer}
                style={({ pressed }) => [
                  styles.quickAction,
                  pressed && { backgroundColor: c.surfaceMuted },
                ]}
                accessibilityRole="button"
              >
                <AppIcon name="menu-open" size={16} color={c.textMuted} />
                <Text style={styles.quickActionLabel}>{copy.fullMenu}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRail}
        >
          <AppChip
            label={`${copy.all} (${totalModules})`}
            active={groupFilter === 'all'}
            onPress={() => setGroupFilter('all')}
          />
          {allGroups.map((group) => (
            <AppChip
              key={group.id}
              label={`${group.title} (${group.items.length})`}
              active={groupFilter === group.id}
              onPress={() => setGroupFilter(group.id)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.groupsStack}>
        {visibleGroups.map((group, gIdx) => (
          <View key={group.id} style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleLine}>
                <Text style={styles.sectionTitle}>{group.title}</Text>
                <View style={styles.countBadge}>
                  <Text numeric translate={false} style={styles.sectionCount}>
                    {group.items.length}
                  </Text>
                </View>
              </View>
              {group.subtitle ? (
                <Text style={styles.sectionSubtitle} numberOfLines={1}>
                  {group.subtitle}
                </Text>
              ) : null}
            </View>
            <HubGrid
              items={group.items}
              columns={columns}
              toneSeed={gIdx}
              onItemPress={handleItemPress}
            />
          </View>
        ))}

        {visibleGroups.length === 0 ? (
          <View style={styles.empty}>
            <AppIcon name="search-off" size={28} color={c.textCaption} weight="duotone" />
            <Text style={styles.emptyTitle}>{copy.emptyTitle}</Text>
            <Text style={styles.emptyText}>{copy.emptySub}</Text>
          </View>
        ) : null}
      </View>
    </AppScreen>
  );
}

function createStyles(c: AppColors, tablet: boolean) {
  return StyleSheet.create({
    screen: {
      width: '100%',
      maxWidth: 1280,
      alignSelf: 'center',
      paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
      paddingTop: spacing.md,
      gap: spacing.lg,
    },
    heroHeader: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    heroLead: {
      ...flexRow,
      alignItems: 'flex-start',
      gap: spacing.md,
      flex: 1,
      minWidth: 0,
    },
    heroIconWell: {
      width: 44,
      height: 44,
      borderRadius: radius.xl,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      marginTop: 2,
    },
    heroCopy: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    eyebrow: {
      ...textStart,
      fontSize: typography.tiny,
      fontFamily: fonts.bold,
      color: c.accent,
      letterSpacing: 0.3,
    },
    titleRow: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    pageTitle: {
      ...textStart,
      fontSize: 22,
      fontFamily: fonts.extraBold,
      color: c.text,
      lineHeight: 28,
    },
    pageSubtitle: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.regular,
      color: c.textMuted,
      lineHeight: 20,
    },
    commandCard: {
      backgroundColor: c.surface,
      borderRadius: radius.xxl,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      padding: spacing.md,
      gap: spacing.sm + 2,
    },
    finder: { gap: spacing.sm },
    finderTablet: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.md,
    },
    searchTablet: {
      flex: 1,
    },
    quickActions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
    quickAction: {
      ...flexRow,
      minHeight: 40,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 1,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: radius.button,
      backgroundColor: c.surface,
    },
    quickActionLabel: {
      color: c.text,
      fontFamily: fonts.bold,
      fontSize: typography.controlLabel,
    },
    filterRail: { ...flexRow, gap: spacing.xs + 2 },
    groupsStack: {
      gap: spacing.xl,
      paddingBottom: spacing.md,
    },
    section: { gap: spacing.sm + 2 },
    sectionHeader: {
      gap: 2,
    },
    sectionTitleLine: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
    },
    sectionTitle: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontSize: typography.h4,
    },
    sectionSubtitle: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.regular,
      fontSize: typography.caption,
    },
    countBadge: {
      paddingHorizontal: 9,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: c.softPrimary,
      borderWidth: 1,
      borderColor: c.softPrimaryBorder,
    },
    sectionCount: {
      color: c.accent,
      fontFamily: fonts.bold,
      fontSize: typography.caption,
    },
    empty: {
      alignItems: 'center',
      gap: spacing.xs + 2,
      paddingVertical: spacing.xxxl,
      backgroundColor: c.surface,
      borderRadius: radius.xxl,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    emptyTitle: { color: c.text, fontFamily: fonts.bold, fontSize: typography.body },
    emptyText: { color: c.textMuted, fontFamily: fonts.regular, fontSize: typography.caption },
  });
}

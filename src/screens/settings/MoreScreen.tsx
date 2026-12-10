import React, { useMemo, useState } from 'react';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppChip, AppSearchField, AppText as Text } from '@/components/ui';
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
            availableStat: 'Modules actifs',
            resultsStat: 'Résultats',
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
              availableStat: 'Available modules',
              resultsStat: 'Matches',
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
            item.label.toLowerCase().includes(q) || (item.description?.toLowerCase().includes(q) ?? false),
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
    <AppScreen title={copy.title} subtitle={copy.eyebrow} noHeader scroll={false} contentStyle={styles.screen}>
      <View style={styles.frame}>
        <ModuleHeader
          eyebrow={copy.eyebrow}
          title={copy.title}
          subtitle={copy.subtitle}
          stats={[{ label: query ? copy.resultsStat : copy.availableStat, value: totalModules }]}
          compact
        />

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
                style={({ pressed }) => [styles.quickAction, pressed && { backgroundColor: c.surfaceMuted }]}
                accessibilityRole="button"
              >
                <MaterialIcons name="bolt" size={17} color={c.accent} />
                <Text style={styles.quickActionLabel}>{copy.quickJump}</Text>
              </Pressable>
              {!tablet ? (
                <Pressable
                  onPress={openDrawer}
                  style={({ pressed }) => [styles.quickAction, pressed && { backgroundColor: c.surfaceMuted }]}
                  accessibilityRole="button"
                >
                  <MaterialIcons name="menu-open" size={17} color={c.textMuted} />
                  <Text style={styles.quickActionLabel}>{copy.fullMenu}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRail}>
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

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {visibleGroups.map((group) => (
            <View key={group.id} style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionCopy}>
                  <Text style={styles.sectionTitle}>{group.title}</Text>
                  <Text style={styles.sectionSubtitle}>{group.subtitle}</Text>
                </View>
                <View style={styles.countBadge}>
                  <Text translate={false} style={styles.sectionCount}>
                    {group.items.length}
                  </Text>
                </View>
              </View>
              <HubGrid items={group.items} columns={columns} onItemPress={handleItemPress} />
            </View>
          ))}

          {visibleGroups.length === 0 ? (
            <View style={styles.empty}>
              <MaterialIcons name="search-off" size={28} color={c.textCaption} />
              <Text style={styles.emptyTitle}>{copy.emptyTitle}</Text>
              <Text style={styles.emptyText}>{copy.emptySub}</Text>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </AppScreen>
  );
}

function createStyles(c: AppColors, tablet: boolean) {
  return StyleSheet.create({
    screen: {
      padding: 0,
      gap: 0,
    },
    frame: {
      flex: 1,
      width: '100%',
      maxWidth: 1280,
      alignSelf: 'center',
      paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
      paddingTop: spacing.md,
      gap: spacing.md,
    },
    commandCard: {
      backgroundColor: c.surface,
      borderRadius: radius.card,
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
    quickActions: { ...flexRow, gap: spacing.sm },
    quickAction: {
      ...flexRow,
      minHeight: 38,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 1,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: radius.button,
      backgroundColor: c.surface,
    },
    quickActionLabel: { color: c.text, fontFamily: fonts.bold, fontSize: typography.controlLabel },
    filterRail: { ...flexRow, gap: spacing.xs + 2 },
    scroll: { flex: 1, minHeight: 0 },
    content: { paddingBottom: spacing.xxxl, paddingTop: spacing.xs, gap: spacing.xl },
    section: { gap: spacing.sm + 2 },
    sectionHeader: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    sectionCopy: { flex: 1, minWidth: 0, gap: 2 },
    sectionTitle: { ...textStart, color: c.text, fontFamily: fonts.extraBold, fontSize: typography.h4 },
    sectionSubtitle: { ...textStart, color: c.textMuted, fontFamily: fonts.regular, fontSize: typography.caption },
    countBadge: {
      paddingHorizontal: 9,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    sectionCount: { color: c.textMuted, fontFamily: fonts.bold, fontSize: typography.caption },
    empty: {
      alignItems: 'center',
      gap: spacing.xs + 2,
      paddingVertical: spacing.xxxl,
      backgroundColor: c.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    emptyTitle: { color: c.text, fontFamily: fonts.bold, fontSize: typography.body },
    emptyText: { color: c.textMuted, fontFamily: fonts.regular, fontSize: typography.caption },
  });
}

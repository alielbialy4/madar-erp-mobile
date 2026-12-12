import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppSearchField, AppText } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { usePermissions } from '@/hooks/usePermissions';
import { useLocaleStore } from '@/store/localeStore';
import { REPORT_GROUPS, listReportHubItems } from '@/reports/reportDefinitions';
import { localizeReportGroupTitle, localizeReportHubCopy } from '@/reports/reportHubLocalization';
import type { ReportGroupId, ReportId } from '@/reports/types';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { elevation } from '@/constants/elevation';
import { radius, rowHeight, spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { storageGet, storageKeys, storageSet } from '@/services/storage';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

const RECENT_KEY = storageKeys.reportsRecent;
type Nav = NativeStackNavigationProp<MoreStackParamList, 'Reports'>;
type HubItem = ReturnType<typeof listReportHubItems>[number];

export function ReportsScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const styles = useMemo(() => createStyles(c, tablet), [c, tablet]);
  const { can, canAll, hasFeature } = usePermissions();
  const language = useLocaleStore((s) => s.language);
  const canViewReportsFeature = hasFeature('reports');
  const canViewTargets = hasFeature('intelligence_targets');
  const canViewFinanceReports =
    can('view_reports') &&
    can(['view_account_balances', 'manage_financial_accounts', 'manage_treasuries', 'manage_expenses']) &&
    hasFeature('advanced_reports');
  const copy = useMemo(
    () =>
      language === 'fr'
        ? {
            title: 'Centre de rapports',
            eyebrow: 'Analyses financières et opérationnelles',
            subtitleCount: (count: number) => `${count} rapports disponibles selon vos autorisations`,
            searchPlaceholder: 'Rechercher un rapport ou une métrique...',
            recentlyOpened: 'Récemment consultés',
            specializedSection: 'Parcours analytiques spécialisés',
            overviewTitle: 'Vue d’ensemble exécutive',
            overviewSub: 'Synthèse multi-domaines (ventes, profits, achats, stocks, trésorerie, créances)',
            savedTitle: 'Rapports enregistrés',
            savedSub: 'Exécuter et modifier vos rapports personnalisés enregistrés',
            finAccountsTitle: 'Comptes financiers et flux de trésorerie',
            finAccountsSub: '20 rapports : soldes, encaissements, remboursements, transferts, rapprochements',
            rawMaterialsTitle: 'Rapports matières premières',
            rawMaterialsSub: 'Stocks, alertes de seuil, lots & péremption, et achats de matières',
            recipeTitle: 'Coût des recettes',
            recipeSub: 'Consommation, coût et marge, manquants et écarts attendus',
            targetsTitle: 'Objectifs de vente',
            targetsSub: 'Suivi et configuration des objectifs mensuels par succursale',
            legacyTitle: 'Rapports classiques',
            legacySub: 'Ventes, achats, clients, fournisseurs, paiements et stocks',
            allGroups: 'Tous',
            specializedShort: 'Spécialisés',
            lockedTitle: 'Les rapports ne sont pas activés dans votre forfait actuel',
            lockedText: 'Vérifiez votre abonnement ou contactez l’administrateur du compte.',
            noMatchesTitle: 'Aucun rapport correspondant',
            noMatchesText: 'Modifiez votre recherche ou vérifiez vos autorisations.',
          }
        : language === 'en'
          ? {
              title: 'Reports Hub',
              eyebrow: 'Financial & Operational Analytics',
              subtitleCount: (count: number) => `${count} reports available for your permissions and branch scope`,
              searchPlaceholder: 'Search by report name or output...',
              recentlyOpened: 'Recently opened',
              specializedSection: 'Specialized Analytical Tracks',
              overviewTitle: 'Executive Overview',
              overviewSub: 'Cross-domain KPIs, payment mix, trends, treasury, and aging in one view',
              savedTitle: 'Saved Reports',
              savedSub: 'Run and edit your previously saved custom reports',
              finAccountsTitle: 'Financial Accounts & Cash Flows',
              finAccountsSub: '20 canonical reports: balances, collections, refunds, transfers, reconciliation',
              rawMaterialsTitle: 'Raw Materials Reports',
              rawMaterialsSub: 'Stock levels, low-stock alerts, batch expiry, and material purchases',
              recipeTitle: 'Recipe Costing',
              recipeSub: 'Consumption, cost & margin, missing recipes, and expected variance',
              targetsTitle: 'Sales Targets',
              targetsSub: 'Track and configure monthly sales targets across branches',
              legacyTitle: 'Classic Reports',
              legacySub: 'Sales, purchases, customers, suppliers, payments, and inventory',
              allGroups: 'All',
              specializedShort: 'Specialized',
              lockedTitle: 'Reports are not enabled on your current plan',
              lockedText: 'Review your subscription plan or contact the account owner to enable reports.',
              noMatchesTitle: 'No matching reports',
              noMatchesText: 'Adjust your search query or verify report permissions.',
            }
          : {
              title: 'مركز التقارير',
              eyebrow: 'التحليلات المالية والتشغيلية',
              subtitleCount: (count: number) => `${count} تقريرًا متاحًا حسب صلاحياتك وسياق الفرع`,
              searchPlaceholder: 'ابحث باسم التقرير أو مخرجاته...',
              recentlyOpened: 'فُتح مؤخرًا',
              specializedSection: 'مسارات تحليلية متخصصة',
              overviewTitle: 'نظرة عامة التقارير',
              overviewSub: 'ملخص تنفيذي موحد للمبيعات والأرباح والمشتريات والمخزون والخزينة والذمم',
              savedTitle: 'التقارير المحفوظة',
              savedSub: 'تشغيل وتعديل التقارير المخصصة المحفوظة مسبقاً',
              finAccountsTitle: 'تقارير الحسابات المالية والتدفقات',
              finAccountsSub: '20 تقريراً مالياً: الأرصدة، التحصيل، المرتجعات، التحويلات، التسويات',
              rawMaterialsTitle: 'تقارير الخامات',
              rawMaterialsSub: 'أرصدة الخامات، تنبيهات الحد الأدنى، الصلاحية، والمشتريات',
              recipeTitle: 'تكلفة الوصفات',
              recipeSub: 'استهلاك، تكلفة وهامش، نواقص، فروق متوقعة',
              targetsTitle: 'أهداف المبيعات',
              targetsSub: 'متابعة وإدارة الأهداف الشهرية للمبيعات حسب الفرع',
              legacyTitle: 'التقارير الكلاسيكية',
              legacySub: 'مبيعات ومشتريات وعملاء وموردون ومدفوعات ومخزون',
              allGroups: 'الكل',
              specializedShort: 'المسارات المتخصصة',
              lockedTitle: 'ميزة التقارير غير مفعّلة في الباقة الحالية',
              lockedText: 'راجع إعدادات الباقة أو تواصل مع مسؤول الحساب لتفعيل التقارير.',
              noMatchesTitle: 'لا توجد تقارير مطابقة',
              noMatchesText: 'غيّر عبارة البحث أو راجع صلاحية عرض التقارير.',
            },
    [language],
  );
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<'all' | 'specialized' | ReportGroupId>('all');
  const [recent, setRecent] = useState<ReportId[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void storageGet<ReportId[]>(RECENT_KEY).then((ids) => setRecent(ids ?? []));
    }, []),
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listReportHubItems()
      .map((item) => {
        const localized = localizeReportHubCopy(item.id, item.title, item.description, language);
        return {
          ...item,
          displayTitle: localized.title,
          displayDescription: localized.description,
        };
      })
      .filter((item) => {
        if (!can(item.permission)) return false;
        if (!canAll(item.allOfPermissions)) return false;
        if (item.feature && !hasFeature(item.feature)) return false;
        if (!q) return true;
        return (
          item.displayTitle.toLowerCase().includes(q) ||
          item.displayDescription.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      });
  }, [can, canAll, hasFeature, language, query]);

  const openReport = (id: ReportId) => {
    const next = [id, ...recent.filter((recentId) => recentId !== id)].slice(0, 6);
    setRecent(next);
    void storageSet(RECENT_KEY, next);
    if (id === 'reports-overview') {
      navigation.navigate('ReportsOverview');
      return;
    }
    if (id === 'financial-accounts') {
      navigation.navigate('FinancialAccountsReport');
      return;
    }
    if (id === 'raw-materials') {
      navigation.navigate('RawMaterialsReport');
      return;
    }
    navigation.navigate('ReportViewer', { reportId: id });
  };

  const grouped = useMemo(() => {
    const map = new Map<ReportGroupId, typeof items>();
    for (const group of REPORT_GROUPS) map.set(group.id, []);
    for (const item of items) map.set(item.group, [...(map.get(item.group) ?? []), item]);
    return REPORT_GROUPS.map((group) => ({
      group: { ...group, displayTitle: localizeReportGroupTitle(group.id, group.title, language) },
      items: map.get(group.id) ?? [],
    })).filter(
      (entry) => entry.items.length > 0,
    );
  }, [items, language]);

  const recentItems = useMemo(
    () => recent.map((id) => items.find((item) => item.id === id)).filter(Boolean) as typeof items,
    [items, recent],
  );

  const specializedTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: {
      key: string;
      title: string;
      subtitle: string;
      icon: string;
      onPress: () => void;
      visible: boolean;
    }[] = [
      {
        key: 'overview',
        title: copy.overviewTitle,
        subtitle: copy.overviewSub,
        icon: 'insights',
        onPress: () => navigation.navigate('ReportsOverview'),
        visible: can('view_reports'),
      },
      {
        key: 'saved',
        title: copy.savedTitle,
        subtitle: copy.savedSub,
        icon: 'bookmark',
        onPress: () => openReport('saved-reports'),
        visible: can('view_reports'),
      },
      {
        key: 'financial-accounts',
        title: copy.finAccountsTitle,
        subtitle: copy.finAccountsSub,
        icon: 'account-balance',
        onPress: () => navigation.navigate('FinancialAccountsReport'),
        visible: canViewFinanceReports,
      },
      {
        key: 'raw-materials',
        title: copy.rawMaterialsTitle,
        subtitle: copy.rawMaterialsSub,
        icon: 'science',
        onPress: () => navigation.navigate('RawMaterialsReport'),
        visible: can('view_reports'),
      },
      {
        key: 'recipes',
        title: copy.recipeTitle,
        subtitle: copy.recipeSub,
        icon: 'restaurant',
        onPress: () => navigation.navigate('RecipeReports'),
        visible: can('view_reports'),
      },
      {
        key: 'targets',
        title: copy.targetsTitle,
        subtitle: copy.targetsSub,
        icon: 'track-changes',
        onPress: () => navigation.navigate('IntelligenceTargets'),
        visible: canViewTargets,
      },
      {
        key: 'legacy',
        title: copy.legacyTitle,
        subtitle: copy.legacySub,
        icon: 'history',
        onPress: () => navigation.navigate('LegacyReports'),
        visible: can('view_reports'),
      },
    ];
    return list.filter((track) => {
      if (!track.visible) return false;
      if (!q) return true;
      return track.title.toLowerCase().includes(q) || track.subtitle.toLowerCase().includes(q);
    });
  }, [can, canViewFinanceReports, canViewTargets, copy, navigation, query, recent]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void storageGet<ReportId[]>(RECENT_KEY)
      .then((ids) => setRecent(ids ?? []))
      .finally(() => setRefreshing(false));
  }, []);

  if (!canViewReportsFeature) {
    return (
      <AppScreen title={copy.title} onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}>
        <View style={styles.empty}>
          <AppIcon name="lock-outline" size={28} color={c.textCaption} weight="duotone" />
          <AppText translate={false} style={styles.emptyTitle}>{copy.lockedTitle}</AppText>
          <AppText translate={false} style={styles.emptyText}>{copy.lockedText}</AppText>
        </View>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      title={copy.title}
      noHeader
      refreshing={refreshing}
      onRefresh={onRefresh}
      scroll={false}
      contentStyle={styles.screen}
    >
      <View style={styles.frame}>
        <ModuleHeader
          eyebrow={copy.eyebrow}
          title={copy.title}
          subtitle={copy.subtitleCount(items.length)}
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
          onRefresh={onRefresh}
          refreshing={refreshing}
          compact
          actions={
            can('view_reports') ? (
              <View style={{ ...flexRow, gap: spacing.xs + 2, flexWrap: 'wrap' }}>
                <AppButton
                  title={copy.overviewTitle}
                  variant="primary"
                  size="sm"
                  leftIcon="insights"
                  onPress={() => navigation.navigate('ReportsOverview')}
                />
                <AppButton
                  title={copy.savedTitle}
                  variant="secondary"
                  size="sm"
                  leftIcon="bookmark"
                  onPress={() => openReport('saved-reports')}
                />
              </View>
            ) : undefined
          }
        />

        <View style={[styles.searchCard, elevation(c, 'sm')]}>
          <AppSearchField
            value={query}
            onChangeText={setQuery}
            placeholder={copy.searchPlaceholder}
            compact
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ ...flexRow, gap: spacing.xs + 2, paddingVertical: 2 }}
          >
            <AppChip
              label={`${copy.allGroups} (${items.length})`}
              active={selectedGroup === 'all'}
              onPress={() => setSelectedGroup('all')}
            />
            {specializedTracks.length > 0 ? (
              <AppChip
                label={`${copy.specializedShort} (${specializedTracks.length})`}
                active={selectedGroup === 'specialized'}
                onPress={() => setSelectedGroup('specialized')}
              />
            ) : null}
            {grouped.map(({ group, items: groupItems }) => (
              <AppChip
                key={group.id}
                label={`${group.displayTitle} (${groupItems.length})`}
                active={selectedGroup === group.id}
                onPress={() => setSelectedGroup(group.id)}
              />
            ))}
          </ScrollView>
          {recentItems.length ? (
            <View style={styles.recentBlock}>
              <AppText translate={false} style={styles.overline}>{copy.recentlyOpened}</AppText>
              <View style={styles.recentWrap}>
                {recentItems.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => openReport(item.id)}
                    style={({ pressed }) => [
                      styles.recentItem,
                      pressed && { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
                    ]}
                  >
                    <AppIcon name="history" size={14} color={c.accent} />
                    <AppText translate={false} style={styles.recentLabel} numberOfLines={1}>
                      {item.displayTitle}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {(selectedGroup === 'all' || selectedGroup === 'specialized') && specializedTracks.length > 0 ? (
            <MadarSection
              title={copy.specializedSection}
              action={<AppBadge label={String(specializedTracks.length)} tone="info" />}
            >
              <MadarSurface padded={false}>
                {specializedTracks.map((track, idx) => (
                  <DenseRow
                    key={track.key}
                    primary={track.title}
                    secondary={track.subtitle}
                    height={rowHeight.entity}
                    showDivider={idx < specializedTracks.length - 1}
                    leading={<RowIcon name={track.icon} />}
                    onPress={track.onPress}
                  />
                ))}
              </MadarSurface>
            </MadarSection>
          ) : null}

          {grouped
            .filter(({ group }) => selectedGroup === 'all' || selectedGroup === group.id)
            .map(({ group, items: groupItems }) => (
            <MadarSection
              key={group.id}
              title={group.displayTitle}
              action={<AppBadge label={String(groupItems.length)} tone="neutral" />}
            >
              <MadarSurface padded={false}>
                {groupItems.map((item, index) => (
                  <DenseRow
                    key={item.id}
                    primary={item.displayTitle}
                    secondary={item.displayDescription}
                    height={rowHeight.entity}
                    showDivider={index < groupItems.length - 1}
                    leading={<RowIcon name={item.icon} />}
                    onPress={() => openReport(item.id)}
                  />
                ))}
              </MadarSurface>
            </MadarSection>
          ))}

          {!items.length && !specializedTracks.length ? (
            <View style={styles.empty}>
              <AppIcon name="search-off" size={28} color={c.textCaption} weight="duotone" />
              <AppText translate={false} style={styles.emptyTitle}>{copy.noMatchesTitle}</AppText>
              <AppText translate={false} style={styles.emptyText}>{copy.noMatchesText}</AppText>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </AppScreen>
  );
}

function RowIcon({ name }: { name: string }) {
  const c = useColors();
  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: radius.button,
        borderWidth: 1,
        borderColor: c.softPrimaryBorder,
        backgroundColor: c.selectedSurface,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppIcon name={name} size={18} color={c.accent} weight="duotone" />
    </View>
  );
}

function createStyles(c: AppColors, tablet: boolean) {
  return StyleSheet.create({
    screen: { padding: 0, gap: 0 },
    frame: {
      flex: 1,
      width: '100%',
      maxWidth: 1280,
      alignSelf: 'center',
      paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
      paddingTop: spacing.md,
      gap: spacing.md,
    },
    searchCard: {
      padding: spacing.md,
      gap: spacing.sm + 2,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    overline: {
      ...textStart,
      color: c.textCaption,
      fontFamily: fonts.bold,
      fontSize: 10.5,
      letterSpacing: 0.4,
    },
    recentBlock: { gap: spacing.xs + 1 },
    recentWrap: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2 },
    recentItem: {
      ...flexRow,
      maxWidth: '48%',
      minHeight: 32,
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radius.button,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    recentLabel: {
      ...textStart,
      flexShrink: 1,
      color: c.text,
      fontFamily: fonts.medium,
      fontSize: typography.caption,
    },
    scroll: { flex: 1, minHeight: 0 },
    content: { paddingVertical: spacing.xs, paddingBottom: spacing.xxxl, gap: spacing.xl },
    empty: {
      minHeight: 220,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 2,
      backgroundColor: c.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    emptyTitle: { color: c.text, fontFamily: fonts.bold, fontSize: typography.body },
    emptyText: { color: c.textMuted, fontFamily: fonts.regular, fontSize: typography.caption },
  });
}

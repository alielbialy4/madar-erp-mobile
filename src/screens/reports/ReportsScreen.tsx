import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppSearchField, AppText } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { usePermissions } from '@/hooks/usePermissions';
import { useLocaleStore } from '@/store/localeStore';
import { REPORT_GROUPS, listReportHubItems } from '@/reports/reportDefinitions';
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
  const { can, hasFeature } = usePermissions();
  const language = useLocaleStore((s) => s.language);
  const canViewTargets = hasFeature('intelligence_targets');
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
            savedTitle: 'Rapports enregistrés',
            savedSub: 'Exécuter et modifier vos rapports personnalisés enregistrés',
            finAccountsTitle: 'Comptes financiers et flux de trésorerie',
            finAccountsSub: 'Soldes des comptes, encaissements, remboursements, transferts et flux',
            recipeTitle: 'Coût des recettes',
            recipeSub: 'Consommation, coût et marge, manquants et écarts attendus',
            targetsTitle: 'Objectifs de vente',
            targetsSub: 'Suivi et configuration des objectifs mensuels par succursale',
            legacyTitle: 'Rapports classiques',
            legacySub: 'Ventes, achats, clients, fournisseurs, paiements et stocks',
          }
        : language === 'en'
          ? {
              title: 'Reports Hub',
              eyebrow: 'Financial & Operational Analytics',
              subtitleCount: (count: number) => `${count} reports available for your permissions and branch scope`,
              searchPlaceholder: 'Search by report name or output...',
              recentlyOpened: 'Recently opened',
              specializedSection: 'Specialized Analytical Tracks',
              savedTitle: 'Saved Reports',
              savedSub: 'Run and edit your previously saved custom reports',
              finAccountsTitle: 'Financial Accounts & Cash Flows',
              finAccountsSub: 'Account balances, collections, refunds, transfers, and cash flow',
              recipeTitle: 'Recipe Costing',
              recipeSub: 'Consumption, cost & margin, missing recipes, and expected variance',
              targetsTitle: 'Sales Targets',
              targetsSub: 'Track and configure monthly sales targets across branches',
              legacyTitle: 'Classic Reports',
              legacySub: 'Sales, purchases, customers, suppliers, payments, and inventory',
            }
          : {
              title: 'مركز التقارير',
              eyebrow: 'التحليلات المالية والتشغيلية',
              subtitleCount: (count: number) => `${count} تقريرًا متاحًا حسب صلاحياتك وسياق الفرع`,
              searchPlaceholder: 'ابحث باسم التقرير أو مخرجاته...',
              recentlyOpened: 'فُتح مؤخرًا',
              specializedSection: 'مسارات تحليلية متخصصة',
              savedTitle: 'التقارير المحفوظة',
              savedSub: 'تشغيل وتعديل التقارير المخصصة المحفوظة مسبقاً',
              finAccountsTitle: 'تقارير الحسابات المالية والتدفقات',
              finAccountsSub: 'أرصدة الحسابات، التحصيلات، المرتجعات، التحويلات، والتدفق النقدي',
              recipeTitle: 'تكلفة الوصفات',
              recipeSub: 'استهلاك، تكلفة وهامش، نواقص، فروق متوقعة',
              targetsTitle: 'أهداف المبيعات',
              targetsSub: 'متابعة وإدارة الأهداف الشهرية للمبيعات حسب الفرع',
              legacyTitle: 'التقارير الكلاسيكية',
              legacySub: 'مبيعات ومشتريات وعملاء وموردون ومدفوعات ومخزون',
            },
    [language],
  );
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<ReportId[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void storageGet<ReportId[]>(RECENT_KEY).then((ids) => setRecent(ids ?? []));
    }, []),
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listReportHubItems().filter((item) => {
      if (!can(item.permission)) return false;
      if (item.feature && !hasFeature(item.feature)) return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
    });
  }, [can, hasFeature, query]);

  const openReport = (id: ReportId) => {
    const next = [id, ...recent.filter((recentId) => recentId !== id)].slice(0, 6);
    setRecent(next);
    void storageSet(RECENT_KEY, next);
    if (id === 'raw-materials') {
      navigation.navigate('RawMaterialsReport');
      return;
    }
    navigation.navigate('ReportViewer', { reportId: id });
  };

  const grouped = useMemo(() => {
    const map = new Map<ReportGroupId, HubItem[]>();
    for (const group of REPORT_GROUPS) map.set(group.id, []);
    for (const item of items) map.set(item.group, [...(map.get(item.group) ?? []), item]);
    return REPORT_GROUPS.map((group) => ({ group, items: map.get(group.id) ?? [] })).filter(
      (entry) => entry.items.length > 0,
    );
  }, [items]);

  const recentItems = useMemo(
    () => recent.map((id) => items.find((item) => item.id === id)).filter(Boolean) as HubItem[],
    [items, recent],
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void storageGet<ReportId[]>(RECENT_KEY)
      .then((ids) => setRecent(ids ?? []))
      .finally(() => setRefreshing(false));
  }, []);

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
        />

        <View style={[styles.searchCard, elevation(c, 'sm')]}>
          <AppSearchField
            value={query}
            onChangeText={setQuery}
            placeholder={copy.searchPlaceholder}
            compact
          />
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
                    <MaterialIcons name="history" size={14} color={c.accent} />
                    <AppText style={styles.recentLabel} numberOfLines={1}>
                      {item.title}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {!query.trim() ? (
            <MadarSection title={copy.specializedSection}>
              <MadarSurface padded={false}>
                <DenseRow
                  primary={copy.savedTitle}
                  secondary={copy.savedSub}
                  height={rowHeight.entity}
                  leading={<RowIcon name="bookmark" />}
                  onPress={() => openReport('saved-reports')}
                />
                <DenseRow
                  primary={copy.finAccountsTitle}
                  secondary={copy.finAccountsSub}
                  height={rowHeight.entity}
                  leading={<RowIcon name="account-balance" />}
                  onPress={() => openReport('financial-accounts')}
                />
                <DenseRow
                  primary={copy.recipeTitle}
                  secondary={copy.recipeSub}
                  height={rowHeight.entity}
                  leading={<RowIcon name="restaurant" />}
                  onPress={() => navigation.navigate('RecipeReports')}
                />
                {canViewTargets ? (
                  <DenseRow
                    primary={copy.targetsTitle}
                    secondary={copy.targetsSub}
                    height={rowHeight.entity}
                    leading={<RowIcon name="track-changes" />}
                    onPress={() => navigation.navigate('IntelligenceTargets')}
                  />
                ) : null}
                <DenseRow
                  primary={copy.legacyTitle}
                  secondary={copy.legacySub}
                  height={rowHeight.entity}
                  showDivider={false}
                  leading={<RowIcon name="history" />}
                  onPress={() => navigation.navigate('LegacyReports')}
                />
              </MadarSurface>
            </MadarSection>
          ) : null}

          {grouped.map(({ group, items: groupItems }) => (
            <MadarSection
              key={group.id}
              title={group.title}
              action={<AppBadge label={String(groupItems.length)} tone="neutral" />}
            >
              <MadarSurface padded={false}>
                {groupItems.map((item, index) => (
                  <DenseRow
                    key={item.id}
                    primary={item.title}
                    secondary={item.description}
                    height={rowHeight.entity}
                    showDivider={index < groupItems.length - 1}
                    leading={<RowIcon name={item.icon as keyof typeof MaterialIcons.glyphMap} />}
                    onPress={() => openReport(item.id)}
                  />
                ))}
              </MadarSurface>
            </MadarSection>
          ))}

          {!items.length ? (
            <View style={styles.empty}>
              <MaterialIcons name="search-off" size={28} color={c.textCaption} />
              <AppText style={styles.emptyTitle}>لا توجد تقارير مطابقة</AppText>
              <AppText style={styles.emptyText}>غيّر عبارة البحث أو راجع صلاحية عرض التقارير.</AppText>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </AppScreen>
  );
}

function RowIcon({ name }: { name: keyof typeof MaterialIcons.glyphMap }) {
  const c = useColors();
  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: radius.button,
        borderWidth: 1,
        borderColor: c.softPrimaryBorder,
        backgroundColor: c.softPrimary,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialIcons name={name} size={18} color={c.accent} />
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

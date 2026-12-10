import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppSearchField, AppText } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { usePermissions } from '@/hooks/usePermissions';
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
      title="مركز التقارير"
      noHeader
      refreshing={refreshing}
      onRefresh={onRefresh}
      scroll={false}
      contentStyle={styles.screen}
    >
      <View style={styles.frame}>
        <ModuleHeader
          eyebrow="التحليلات المالية والتشغيلية"
          title="مركز التقارير"
          subtitle={`${items.length} تقريرًا متاحًا حسب صلاحياتك وسياق الفرع`}
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
          onRefresh={onRefresh}
          refreshing={refreshing}
          compact
        />

        <View style={[styles.searchCard, elevation(c, 'sm')]}>
          <AppSearchField
            value={query}
            onChangeText={setQuery}
            placeholder="ابحث باسم التقرير أو مخرجاته..."
            compact
          />
          {recentItems.length ? (
            <View style={styles.recentBlock}>
              <AppText style={styles.overline}>فُتح مؤخرًا</AppText>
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
            <MadarSection title="مسارات تحليلية متخصصة">
              <MadarSurface padded={false}>
                <DenseRow
                  primary="التقارير المحفوظة"
                  secondary="تشغيل وتعديل التقارير المخصصة المحفوظة مسبقاً"
                  height={rowHeight.entity}
                  leading={<RowIcon name="bookmark" />}
                  onPress={() => openReport('saved-reports')}
                />
                <DenseRow
                  primary="تقارير الحسابات المالية والتدفقات"
                  secondary="أرصدة الحسابات، التحصيلات، المرتجعات، التحويلات، والتدفق النقدي"
                  height={rowHeight.entity}
                  leading={<RowIcon name="account-balance" />}
                  onPress={() => openReport('financial-accounts')}
                />
                <DenseRow
                  primary="تكلفة الوصفات"
                  secondary="استهلاك، تكلفة وهامش، نواقص، فروق متوقعة"
                  height={rowHeight.entity}
                  leading={<RowIcon name="restaurant" />}
                  onPress={() => navigation.navigate('RecipeReports')}
                />
                <DenseRow
                  primary="التقارير الكلاسيكية"
                  secondary="مبيعات ومشتريات وعملاء وموردون ومدفوعات ومخزون"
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

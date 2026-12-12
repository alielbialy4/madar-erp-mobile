import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppButton, AppIcon } from '@/components/ui';
import { AppErrorState } from '@/components/feedback';
import { AttentionBand, MadarSection, MetricBlock } from '@/components/madar';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { Text } from '@/components/ui/AppText';
import { useAuthStore } from '@/store/authStore';
import { hasPermission, hasRole } from '@/utils/permissions';
import { DashboardHero } from './DashboardHero';
import { DashboardScopePill } from './DashboardScopePill';
import { RevenueTrendChart } from './RevenueTrendChart';
import { DashboardListCard } from './DashboardListCard';
import { DashboardDataTable, StockStatusBadge } from './DashboardDataTable';
import { DashboardShiftPanel } from './DashboardShiftPanel';
import { DashboardDiningPanel } from './DashboardDiningPanel';
import { DashboardSkeleton } from './DashboardSkeleton';
import { createDashboardStyles } from './dashboardStyles';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useLocaleStore } from '@/store/localeStore';
import { useBranchStore } from '@/store/branchStore';
import { dateText, money, numberText } from '@/utils/format';
import { paymentTypeBadgeTone, paymentTypeIcon, paymentTypeLabel } from '@/utils/paymentLabels';
import { flexRow, textStart } from '@/constants/layout';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';
import type { DashboardHomeData } from '@/api/dashboard';
import { DashboardHomeParityPanel } from './DashboardHomeParityPanel';

export type BranchOperationalPayload = Record<string, unknown> & {
  error?: string;
  branch?: { name?: string; code?: string; status?: string };
  current_shift?: Record<string, unknown> | null;
  kpis?: Record<string, unknown>;
  dining?: Record<string, unknown>;
  low_stock?: Record<string, unknown>[];
  recent_sales?: Record<string, unknown>[];
  revenue_trend?: { days?: string[]; revenue?: number[] };
};

type Shell = {
  lastUpdatedLabel: string;
  isLoading: boolean;
  onRefresh: () => void;
};

type Props = {
  data: BranchOperationalPayload | null;
  homeData: DashboardHomeData | null;
  dateRange: { from: string; to: string };
  allTime: boolean;
  onChangeFrom: (value: string) => void;
  onChangeTo: (value: string) => void;
  onApplyPreset?: (range: { from: string; to: string }) => void;
  onToggleAllTime: () => void;
  loading: boolean;
  error: string | null;
  shell: Shell;
  navigation: BottomTabNavigationProp<MainTabParamList>;
  onRetry: () => void;
};

export function BranchDashboardView({
  data,
  homeData,
  dateRange,
  allTime,
  onChangeFrom,
  onChangeTo,
  onApplyPreset,
  onToggleAllTime,
  loading,
  error,
  shell,
  navigation,
  onRetry,
}: Props) {
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const { hasFeature } = usePermissions();
  const inventoryEnabled = hasFeature('inventory');
  const normalizedRoles = (user?.roles ?? []).map((r) =>
    String(typeof r === 'string' ? r : (r as { name?: string })?.name ?? '').toLowerCase(),
  );
  const hasInventoryRoleKeyword = normalizedRoles.some((r) =>
    /inventory|warehouse|stock|purchas|storekeeper/.test(r),
  );
  const isInventorySpecialist =
    inventoryEnabled &&
    !user?.is_super_admin &&
    !hasRole(user, ['owner']) &&
    (hasInventoryRoleKeyword ||
      (hasPermission(user, ['manage_inventory', 'manage_purchases']) &&
        !hasPermission(user, 'process_sales')));
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const language = useLocaleStore((s) => s.language);
  const copy =
    language === 'en'
      ? {
          eyebrow: 'Branch Overview',
          title: 'Operations Dashboard',
          subtitle: 'Real-time branch KPIs, active shift status, dining occupancy, and operational alerts.',
          loadingSub: 'Loading branch metrics…',
          activeBranch: 'Active Branch',
          inactiveBranch: 'Inactive',
          openShift: 'Shift Open',
          noShift: 'No Open Shift',
          noShiftDetail: 'Open a register shift before processing POS sales.',
          lowStockAlert: 'low-stock items',
          lowStockDetail: 'Review minimum stock thresholds before stockout.',
          hallBusy: 'High dining occupancy',
          tablesActive: 'active tables',
          pulse: "Today's Pulse",
          todayRev: "Today's Revenue",
          opsAvg: 'ops · avg',
          todaySales: "Today's Sales",
          monthRev: 'Monthly Revenue',
        }
      : language === 'fr'
        ? {
            eyebrow: 'Aperçu succursale',
            title: 'Tableau de bord opérationnel',
            subtitle: 'Indicateurs en temps réel, quart actif, salle et alertes opérationnelles.',
            loadingSub: 'Chargement des indicateurs…',
            activeBranch: 'Succursale active',
            inactiveBranch: 'Inactive',
            openShift: 'Quart ouvert',
            noShift: 'Aucun quart ouvert',
            noShiftDetail: 'Ouvrez un quart avant les ventes en caisse.',
            lowStockAlert: 'articles en stock bas',
            lowStockDetail: 'Vérifiez les seuils de réapprovisionnement.',
            hallBusy: 'Salle presque pleine',
            tablesActive: 'tables actives',
            pulse: 'Activité du jour',
            todayRev: 'Revenus du jour',
            opsAvg: 'ventes · moy.',
            todaySales: 'Ventes du jour',
            monthRev: 'Revenus du mois',
          }
        : {
            eyebrow: 'تشغيل الفرع',
            title: 'لوحة التحكم التشغيلية',
            subtitle: 'متابعة أداء الفرع والمبيعات والوردية الحالية والتنبيهات التشغيلية.',
            loadingSub: 'جاري تحميل مؤشرات الفرع…',
            activeBranch: 'فرع نشط',
            inactiveBranch: 'غير نشط',
            openShift: 'وردية مفتوحة',
            noShift: 'لا وردية مفتوحة',
            noShiftDetail: 'افتح وردية قبل متابعة عمليات نقاط البيع.',
            lowStockAlert: 'منتج بمخزون منخفض',
            lowStockDetail: 'راجع حدود التنبيه قبل نفاد المخزون.',
            hallBusy: 'قاعة شبه ممتلئة',
            tablesActive: 'طاولة نشطة',
            pulse: 'نبض اليوم',
            todayRev: 'إيرادات اليوم',
            opsAvg: 'عملية · متوسط',
            todaySales: 'مبيعات اليوم',
            monthRev: 'إيرادات الشهر',
          };

  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  const ds = useMemo(() => createDashboardStyles(c), [c]);

  if (loading && !data && !homeData) {
    return (
      <View style={ds.page}>
        <DashboardHero
          eyebrow={copy.eyebrow}
          title={copy.title}
          subtitle={copy.loadingSub}
          lastUpdatedLabel={shell.lastUpdatedLabel}
          isLoading
          onRefresh={shell.onRefresh}
        />
        <DashboardSkeleton variant="branch" />
      </View>
    );
  }

  if (error && !data && !homeData) {
    return <AppErrorState message={error} onRetry={onRetry} />;
  }

  const d = data ?? {};
  if (d.error && !homeData) {
    const msg = d.error === 'Branch not found' ? 'الفرع غير موجود' : String(d.error);
    return <AppErrorState message={msg} onRetry={onRetry} />;
  }

  const branch = d.branch ?? {};
  const shift = d.current_shift;
  const firstHomeOpenShift = homeData?.operational?.open_shifts?.[0]
    ? (homeData.operational.open_shifts[0] as unknown as Record<string, unknown>)
    : null;
  const effectiveShift = shift ?? firstHomeOpenShift;
  const openShiftsFromHome =
    (homeData?.operational?.open_shifts?.length ?? 0) ||
    Number(homeData?.operational?.alerts?.open_shifts ?? 0);
  const hasOpenShift = Boolean(effectiveShift) || openShiftsFromHome > 0;
  const activeBranchMeta = activeBranch as { code?: string | null; is_active?: boolean; status?: string } | null;
  const resolvedBranchName = branch.name ?? activeBranch?.name;
  const resolvedBranchCode = branch.code ?? activeBranchMeta?.code ?? undefined;
  const isBranchActive = branch.status
    ? branch.status === 'active'
    : activeBranchMeta?.is_active !== false && activeBranchMeta?.status !== 'inactive';
  const kpis = d.kpis ?? {};
  const dining = d.dining ?? {};
  const lowStock = d.low_stock ?? [];
  const recentSales = d.recent_sales ?? [];
  const trend = d.revenue_trend ?? {};
  const salesCount = Number(kpis.today_sales ?? 0) || 0;
  const revenue = Number(kpis.today_revenue ?? 0) || 0;
  const avgOrder = salesCount ? revenue / salesCount : 0;
  const monthRev = Number(kpis.month_revenue ?? 0);
  const activeTables = Number((dining as { active_tables?: number }).active_tables ?? 0);
  const totalTables = Number((dining as { total_tables?: number }).total_tables ?? 0);
  const hasHomeParity = Boolean(homeData?.sales?.kpis);

  const scopeBadges = (
    <>
      {resolvedBranchName ? (
        <DashboardScopePill
          variant="hero"
          label={`${resolvedBranchName}${resolvedBranchCode ? ` · ${resolvedBranchCode}` : ''}`}
          dotColor={c.accent}
        />
      ) : null}
      <DashboardScopePill
        variant="hero"
        label={isBranchActive ? copy.activeBranch : copy.inactiveBranch}
        dotColor={isBranchActive ? c.success : c.danger}
      />
      <DashboardScopePill
        variant="hero"
        label={hasOpenShift ? copy.openShift : copy.noShift}
        dotColor={hasOpenShift ? c.success : c.warning}
      />
    </>
  );

  const navigateShifts = () => navigation.navigate('MoreTab', { screen: 'ShiftManagement' });
  const navigateProducts = () => navigation.navigate('ProductsTab');

  const attentionItems = [
    !hasOpenShift
      ? {
          id: 'no-shift',
          title: copy.noShift,
          detail: copy.noShiftDetail,
          tone: 'warning' as const,
          onPress: navigateShifts,
        }
      : null,
    inventoryEnabled && lowStock.length > 0
      ? {
          id: 'low-stock',
          title: `${numberText(lowStock.length)} ${copy.lowStockAlert}`,
          detail: copy.lowStockDetail,
          tone: 'warning' as const,
          onPress: navigateProducts,
        }
      : null,
    totalTables > 0 && activeTables / totalTables >= 0.85
      ? {
          id: 'dining-pressure',
          title: copy.hallBusy,
          detail: `${numberText(activeTables)} / ${numberText(totalTables)} ${copy.tablesActive}`,
          tone: 'info' as const,
        }
      : null,
  ].filter(Boolean) as {
    id: string;
    title: string;
    detail?: string;
    tone?: 'warning' | 'danger' | 'info';
    onPress?: () => void;
  }[];

  return (
    <View style={ds.page}>
      <DashboardHero
        eyebrow={copy.eyebrow}
        title={copy.title}
        subtitle={copy.subtitle}
        scopeBadges={scopeBadges}
        lastUpdatedLabel={shell.lastUpdatedLabel}
        isLoading={shell.isLoading}
        onRefresh={shell.onRefresh}
      />

      <AttentionBand items={attentionItems} />

      {isInventorySpecialist ? (
        <SurfaceProvider tier="light">
          <View
              style={[
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: spacing.md,
                  padding: spacing.lg,
                  borderRadius: radius.xxl,
                  borderWidth: 1,
                  backgroundColor: c.surface,
                  borderColor: c.borderSubtle,
                },
                elevation(c, 'sm'),
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1, minWidth: 220 }}>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    backgroundColor: c.softPrimary,
                    borderColor: c.softPrimaryBorder,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="inventory-2" size={20} color={c.accent} weight="duotone" />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ ...textStart, fontSize: typography.cardTitle, fontFamily: fonts.extraBold, color: c.text }}>
                    {language === 'en'
                      ? 'Inventory & Warehouse Operations'
                      : language === 'fr'
                        ? 'Opérations de stock & entrepôts'
                        : 'عمليات المخزون والمستودعات السريعة'}
                  </Text>
                  <Text style={{ ...textStart, fontSize: typography.caption, fontFamily: fonts.regular, color: c.textMuted }}>
                    {language === 'en'
                      ? 'Manage stock counts, warehouse transfers, adjustments, and purchase receipts.'
                      : language === 'fr'
                        ? 'Gérez les inventaires, transferts, ajustements et réceptions.'
                        : 'وصول مباشر للجرد المخزني والتحويلات والتسويات والمستودعات.'}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
                <AppButton
                  title={language === 'en' ? 'Inventory Hub' : language === 'fr' ? 'Centre de stock' : 'مركز المخزون'}
                  variant="primary"
                  size="sm"
                  leftIcon="inventory-2"
                  onPress={() => navigation.navigate('MoreTab', { screen: 'Inventory' })}
                />
                <AppButton
                  title={language === 'en' ? 'Stock Counts' : language === 'fr' ? 'Inventaires' : 'الجرد المخزني'}
                  variant="secondary"
                  size="sm"
                  onPress={() => navigation.navigate('MoreTab', { screen: 'StockCountsList' })}
                />
                <AppButton
                  title={language === 'en' ? 'Transfers' : language === 'fr' ? 'Transferts' : 'التحويلات'}
                  variant="secondary"
                  size="sm"
                  onPress={() => navigation.navigate('MoreTab', { screen: 'StockTransfersList' })}
                />
                {hasPermission(user, 'manage_purchases') ? (
                  <AppButton
                    title={language === 'en' ? 'Purchases' : language === 'fr' ? 'Achats' : 'فواتير الشراء'}
                    variant="secondary"
                    size="sm"
                    onPress={() => navigation.navigate('MoreTab', { screen: 'Purchases' })}
                  />
                ) : null}
                <AppButton
                  title={language === 'en' ? 'Warehouses' : language === 'fr' ? 'Entrepôts' : 'المستودعات'}
                  variant="secondary"
                  size="sm"
                  onPress={() => navigation.navigate('MoreTab', { screen: 'Warehouses' })}
                />
              </View>
            </View>
          </SurfaceProvider>
      ) : null}

      <DashboardHomeParityPanel
        data={homeData}
        dateRange={dateRange}
        allTime={allTime}
        onChangeFrom={onChangeFrom}
        onChangeTo={onChangeTo}
        onApplyPreset={onApplyPreset}
        onToggleAllTime={onToggleAllTime}
        navigation={navigation}
      />

      {/* Active Shift & Dining Hall Operational Panels */}
      {isTablet && totalTables > 0 ? (
        <View style={styles.opsGridTablet}>
          <View style={styles.opsCell}>
            <DashboardShiftPanel shift={effectiveShift} onOpenShift={navigateShifts} onManageShifts={navigateShifts} />
          </View>
          <View style={styles.opsCell}>
            <DashboardDiningPanel dining={dining as { active_tables?: number; total_tables?: number }} />
          </View>
        </View>
      ) : (
        <View style={styles.opsStack}>
          <DashboardShiftPanel shift={effectiveShift} onOpenShift={navigateShifts} onManageShifts={navigateShifts} />
          {totalTables > 0 ? (
            <DashboardDiningPanel dining={dining as { active_tables?: number; total_tables?: number }} />
          ) : null}
        </View>
      )}

      {/* Fallback operational widgets only when DashboardHomeData is unavailable */}
      {!hasHomeParity ? (
        <>
          <MadarSection title={copy.pulse}>
            <MetricBlock
              label={copy.todayRev}
              value={money(revenue)}
              hint={`${numberText(salesCount)} ${copy.opsAvg} ${money(avgOrder)}`}
              level="A"
              tone="positive"
            />
            <View style={styles.secondaryRow}>
              <MetricBlock
                label={copy.todaySales}
                value={numberText(salesCount)}
                level="C"
                style={styles.secondaryMetric}
              />
              <MetricBlock
                label={copy.monthRev}
                value={money(monthRev)}
                level="C"
                style={styles.secondaryMetric}
              />
            </View>
          </MadarSection>

          <RevenueTrendChart
            days={trend.days ?? []}
            revenue={(trend.revenue ?? []).map((n) => Number(n ?? 0))}
            title="اتجاه الإيرادات"
            hint="آخر 14 يومًا على مستوى الفرع."
            badge="14 يوم"
            variant="line"
            compact
          />

          <View style={isTablet ? ds.dataGridTablet : styles.opsStack}>
            <View style={isTablet ? ds.dataGridCell : undefined}>
              <DashboardListCard
                title="آخر المبيعات"
                hint="أحدث العمليات على الفرع"
                sectionIcon="receipt"
                badge={`${recentSales.length} سجل`}
                headerAction={
                  <AppButton
                    title={language === 'fr' ? 'Toutes' : language === 'en' ? 'All Sales' : 'كل الفواتير'}
                    variant="secondary"
                    size="sm"
                    onPress={() => navigation.navigate('SalesTab')}
                  />
                }
                summaryFooter={
                  recentSales.length > 0
                    ? (() => {
                        const listedTotal = recentSales.reduce((acc, s) => acc + Number(s.total ?? 0), 0);
                        return [
                          {
                            label: `الإجمالي (${numberText(recentSales.length)} فواتير)`,
                            value: money(listedTotal),
                          },
                          {
                            label: 'متوسط الفاتورة',
                            value: money(listedTotal / recentSales.length),
                          },
                        ];
                      })()
                    : undefined
                }
                items={recentSales.map((s, i) => {
                  const pt = s.payment_type ? String(s.payment_type) : undefined;
                  const ts = s.sale_date ? String(s.sale_date) : s.created_at ? String(s.created_at) : undefined;
                  const tone = paymentTypeBadgeTone(pt);
                  return {
                    id: String(s.id ?? i),
                    title: s.invoice_number ? `\u2066${String(s.invoice_number)}\u2069` : `#${String(s.id ?? i)}`,
                    inlineBadge: pt ? paymentTypeLabel(pt) : undefined,
                    inlineBadgeTone: tone,
                    subtitle: [String(s.customer_name ?? 'عميل نقدي'), s.branch_name ? String(s.branch_name) : null]
                      .filter(Boolean)
                      .join(' · '),
                    detail: ts ? dateText(ts) : undefined,
                    amount: Number(s.total ?? 0),
                    currency: language === 'ar' ? 'ج.م' : 'EGP',
                    badge: s.status === 'completed' ? 'مكتملة' : 'معلقة',
                    badgeTone: s.status === 'completed' ? 'success' : 'warning',
                    icon: paymentTypeIcon(pt),
                    iconTone: tone === 'success' ? 'success' : tone === 'warning' ? 'warning' : 'info',
                    onPress: s.id
                      ? () => navigation.navigate('SalesTab', { screen: 'SaleDetail', params: { id: Number(s.id) } })
                      : undefined,
                  };
                })}
                emptyMessage="لا توجد مبيعات حديثة."
              />
            </View>
            {inventoryEnabled ? (
              <View style={isTablet ? ds.dataGridCell : undefined}>
                <DashboardDataTable
                  title="مخزون منخفض"
                  hint="منتجات تحت حد التنبيه"
                  badge={`${lowStock.length}`}
                  badgeTone="warning"
                  columns={[
                    { key: 'name', label: 'المنتج', flex: 1.2 },
                    { key: 'qty', label: 'الكمية', align: 'center', width: 80 },
                    { key: 'threshold', label: 'الحد', align: 'center', width: 80 },
                    { key: 'status', label: 'الحالة', align: 'center', width: 88 },
                  ]}
                  rows={
                    lowStock.length > 0
                      ? lowStock.map((p) => {
                          const qty = Number(p.stock_quantity ?? 0);
                          return {
                            name: String(p.name ?? '—'),
                            qty: numberText(qty),
                            threshold: numberText(p.min_stock_alert ?? 0),
                            status: <StockStatusBadge quantity={qty} outOfStock={Boolean(p.out_of_stock)} />,
                          };
                        })
                      : [{ name: '—', qty: '—', threshold: '—', status: 'لا تنبيهات' }]
                  }
                  emptyMessage="لا توجد منتجات منخفضة."
                />
              </View>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  opsGridTablet: {
    ...flexRow,
    gap: spacing.lg,
    alignItems: 'stretch',
  },
  opsCell: {
    flex: 1,
    minWidth: 0,
  },
  opsStack: {
    gap: spacing.lg,
  },
  secondaryRow: {
    ...flexRow,
    gap: spacing.md,
  },
  secondaryMetric: {
    flex: 1,
  },
});

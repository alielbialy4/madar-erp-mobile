import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  DELIVERY_FINANCE_ALERT_TYPE_LABELS,
  DELIVERY_FINANCE_SEVERITY_LABELS,
  deliveryFinanceAPI,
} from '@/api/deliveryFinance';
import { AppBottomSheet, AppScreen, HeroActionChip, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppIcon, AppSelect } from '@/components/ui';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import {
  DenseRow,
  FinancialRow,
  MadarSection,
  MadarSurface,
  MetricBlock,
  QuickActionBar,
} from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { asText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import type { ListParams } from '@/types/api';

export function DeliveryFinanceDashboardScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const fourCol = width >= 1100;
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global';

  const [branchId, setBranchId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [alerts, setAlerts] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const queryParams = useMemo<ListParams>(() => {
    const effectiveBranch = isGlobalView ? branchId : activeBranch?.id ?? '';
    return {
      ...(effectiveBranch ? { branch_id: effectiveBranch } : {}),
      ...(dateFrom ? { date_from: dateFrom } : {}),
      ...(dateTo ? { date_to: dateTo } : {}),
    };
  }, [activeBranch?.id, branchId, dateFrom, dateTo, isGlobalView]);

  const activeFilterCount = useMemo(
    () => [isGlobalView ? branchId : '', dateFrom, dateTo].filter(Boolean).length,
    [branchId, dateFrom, dateTo, isGlobalView],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, alertsRes] = await Promise.all([
        deliveryFinanceAPI.dashboard(queryParams),
        deliveryFinanceAPI.alerts(queryParams),
      ]);
      setData(extractData(dashRes) as Record<string, unknown> | null);
      const alertData = extractData(alertsRes) as { alerts?: Record<string, unknown>[] } | undefined;
      setAlerts(Array.isArray(alertData?.alerts) ? alertData.alerts : []);
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [queryParams]);

  useEffect(() => {
    void load();
  }, [load]);

  const kpis = (data?.kpis as Record<string, unknown>) ?? {};
  const topDriver = (data?.top_driver as Record<string, unknown> | null) ?? null;
  const topBranch = (data?.top_branch as Record<string, unknown> | null) ?? null;

  return (
    <>
      <AppScreen title="مالية التوصيل" noHeader onRefresh={() => void load()} refreshing={loading}>
        <ModuleHeader
          eyebrow={isGlobalView ? 'مالية التوصيل · كل الفروع' : activeBranch?.name ?? 'مالية التوصيل'}
          title="لوحة مالية التوصيل"
          subtitle="رقابة عهد المندوبين (COD)، التسويات اليومية، والمخاطر المتأخرة"
          compact
          onBack={navigation.goBack}
          onRefresh={() => void load()}
          refreshing={loading}
          actions={
            <>
              <HeroActionChip
                label={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
                icon="filter-list"
                onPress={() => setFiltersOpen(true)}
              />
              <HeroActionChip
                label="تسوية مندوب"
                icon="account-balance-wallet"
                variant="primary"
                onPress={() => navigation.navigate('DriverSettlements')}
              />
            </>
          }
          stats={[
            { label: 'مندوبون بعهدة', value: numberText(Number(kpis.outstanding_drivers_count ?? 0)) },
            { label: 'طلبات معلّقة', value: numberText(Number(kpis.outstanding_deliveries_count ?? 0)) },
            { label: 'تنبيهات نشطة', value: numberText(alerts.length), tone: alerts.length > 0 ? 'warning' : 'default' },
          ]}
        />

        {loading && !data ? <AppLoadingState /> : null}
        {error ? <AppErrorState message={error} onRetry={load} /> : null}

        {data ? (
          <View style={{ gap: spacing.md }}>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              <MetricBlock
                label="إجمالي العهد المستحقة"
                value={Number(kpis.outstanding_total_due ?? 0)}
                currency="ج.م"
                icon="account-balance-wallet"
                hint={`${numberText(Number(kpis.outstanding_deliveries_count ?? 0))} طلب · ${numberText(Number(kpis.outstanding_drivers_count ?? 0))} مندوب`}
                level="B"
                tone="warning"
                style={{ flexGrow: 1, flexBasis: fourCol ? '23%' : '47%', minWidth: 190 }}
              />
              <MetricBlock
                label="المحصّل اليوم"
                value={Number(kpis.today_settled_amount ?? 0)}
                currency="ج.م"
                icon="payments"
                hint={`${numberText(Number(kpis.today_settlements_count ?? 0))} تسوية`}
                level="B"
                tone="positive"
                style={{ flexGrow: 1, flexBasis: fourCol ? '23%' : '47%', minWidth: 190 }}
              />
              <MetricBlock
                label="عهد متأخرة"
                value={Number(kpis.overdue_total_due ?? 0)}
                currency="ج.م"
                icon="schedule"
                hint={`${numberText(Number(kpis.overdue_deliveries_count ?? 0))} طلب متأخر`}
                level="B"
                tone="negative"
                style={{ flexGrow: 1, flexBasis: fourCol ? '23%' : '47%', minWidth: 190 }}
              />
              <MetricBlock
                label="عهد عالية المخاطر"
                value={Number(kpis.high_risk_total_due ?? 0)}
                currency="ج.م"
                icon="gpp-maybe"
                hint={`فشل تحصيل COD: ${numberText(Number(kpis.failed_cod_count ?? 0))}`}
                level="B"
                tone={Number(kpis.high_risk_total_due ?? 0) > 0 ? 'negative' : 'info'}
                style={{ flexGrow: 1, flexBasis: fourCol ? '23%' : '47%', minWidth: 190 }}
              />
            </View>

            <MadarSurface>
              <QuickActionBar
                actions={[
                  {
                    id: 'liabilities',
                    label: 'عهد والتزامات السائقين',
                    icon: 'account-balance-wallet',
                    onPress: () => navigation.navigate('DeliveryFinanceLiabilities'),
                  },
                  {
                    id: 'settlements',
                    label: 'سجل التسويات المالية',
                    icon: 'receipt-long',
                    onPress: () => navigation.navigate('DeliveryFinanceSettlements'),
                  },
                  {
                    id: 'alerts',
                    label: 'التنبيهات الرقابية',
                    icon: 'warning-amber',
                    onPress: () => navigation.navigate('DeliveryFinanceAlerts'),
                  },
                  {
                    id: 'settle_now',
                    label: 'تسوية مندوب الآن',
                    icon: 'payments',
                    tone: 'accent',
                    onPress: () => navigation.navigate('DriverSettlements'),
                  },
                ]}
              />
            </MadarSurface>

            {topDriver?.driver_id ? (
              <MadarSection title="أعلى مندوب عهدة حالياً">
                <MadarSurface padded={false}>
                  <FinancialRow
                    leading={
                      <View style={[styles.iconWell, { backgroundColor: c.softWarning, borderColor: c.softWarningBorder }]}>
                        <AppIcon name="delivery-dining" size={18} color={c.warning} weight="duotone" />
                      </View>
                    }
                    primary={asText(topDriver.driver_name, 'مندوب')}
                    secondary={`${numberText(Number(topDriver.deliveries_count ?? 0))} طلب غير مسوّى`}
                    amount={Number(topDriver.total_due ?? 0)}
                    currency="ج.م"
                    amountTone="negative"
                    onPress={() =>
                      navigation.navigate('DeliveryFinanceDriverDetail', {
                        driverId: String(topDriver.driver_id),
                        name: asText(topDriver.driver_name, 'مندوب'),
                      })
                    }
                    showDivider={false}
                  />
                </MadarSurface>
              </MadarSection>
            ) : null}

            {topBranch?.branch_name ? (
              <MadarSection title="أعلى فرع عهدة قائمة">
                <MadarSurface padded={false}>
                  <FinancialRow
                    leading={
                      <View style={[styles.iconWell, { backgroundColor: c.softInfo, borderColor: c.softInfoBorder }]}>
                        <AppIcon name="storefront" size={18} color={c.info} weight="duotone" />
                      </View>
                    }
                    primary={asText(topBranch.branch_name, 'فرع')}
                    secondary={`${numberText(Number(topBranch.deliveries_count ?? 0))} طلب غير مسوّى`}
                    amount={Number(topBranch.total_due ?? 0)}
                    currency="ج.م"
                    showDivider={false}
                  />
                </MadarSurface>
              </MadarSection>
            ) : null}

            <MadarSection title="أحدث التنبيهات الرقابية">
              <MadarSurface padded={false}>
                {alerts.length === 0 ? (
                  <AppEmptyState
                    title="لا توجد تنبيهات مالية نشطة"
                    message="جميع عهد السائقين والتسويات ضمن الحدود الطبيعية."
                  />
                ) : (
                  alerts.slice(0, 5).map((row, idx) => {
                    const sev = String(row.severity ?? 'medium');
                    const typeKey = String(row.type ?? '');
                    return (
                      <DenseRow
                        key={String(row.id ?? `${typeKey}-${idx}`)}
                        leading={
                          <View
                            style={[
                              styles.iconWell,
                              {
                                backgroundColor: sev === 'high' ? c.softDanger : c.softWarning,
                                borderColor: sev === 'high' ? c.softDangerBorder : c.softWarningBorder,
                              },
                            ]}
                          >
                            <AppIcon
                              name="warning-amber"
                              size={18}
                              color={sev === 'high' ? c.danger : c.warning}
                              weight="duotone"
                            />
                          </View>
                        }
                        primary={asText(row.title, DELIVERY_FINANCE_ALERT_TYPE_LABELS[typeKey] ?? 'تنبيه رقابي')}
                        secondary={asText(row.message, '')}
                        trailing={
                          <AppBadge
                            label={DELIVERY_FINANCE_SEVERITY_LABELS[sev] ?? sev}
                            tone={sev === 'high' ? 'danger' : sev === 'medium' ? 'warning' : 'info'}
                          />
                        }
                        onPress={() => navigation.navigate('DeliveryFinanceAlerts')}
                        showDivider={idx < Math.min(alerts.length, 5) - 1}
                      />
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>
          </View>
        ) : null}
      </AppScreen>

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية لوحة مالية التوصيل"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح الفلاتر"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                setBranchId('');
                setDateFrom('');
                setDateTo('');
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 2 }} onPress={() => setFiltersOpen(false)} />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          {isGlobalView ? (
            <AppSelect
              label="الفرع"
              value={branchId}
              options={[
                { label: 'كل الفروع', value: '' },
                ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
              ]}
              onChange={setBranchId}
            />
          ) : null}
          <AppDateRangePicker
            title="الفترة"
            fromDate={dateFrom}
            toDate={dateTo}
            onChangeFrom={setDateFrom}
            onChangeTo={setDateTo}
            onApplyRange={(from, to) => {
              setDateFrom(from);
              setDateTo(to);
            }}
          />
        </View>
      </AppBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

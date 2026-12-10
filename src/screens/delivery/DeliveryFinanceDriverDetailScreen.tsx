import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  DELIVERY_FINANCE_RISK_LABELS,
  deliveryFinanceAPI,
  type DeliveryFinanceDriverDetail,
} from '@/api/deliveryFinance';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppDateRangePicker } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { asText, dateText, money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';

function rowValue(row: Record<string, unknown> | null | undefined, key: string) {
  return row && key in row ? row[key] : undefined;
}

export function DeliveryFinanceDriverDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const driverId = String(route.params?.driverId ?? '');
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const isGlobalView = viewMode === 'global';

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [item, setItem] = useState<DeliveryFinanceDriverDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const queryParams = useMemo(
    () => ({
      ...(!isGlobalView && activeBranch?.id ? { branch_id: activeBranch.id } : {}),
      ...(dateFrom ? { date_from: dateFrom } : {}),
      ...(dateTo ? { date_to: dateTo } : {}),
    }),
    [activeBranch?.id, dateFrom, dateTo, isGlobalView],
  );

  const load = useCallback(async () => {
    if (!driverId) return;
    setLoading(true);
    try {
      const res = await deliveryFinanceAPI.driverDetail(driverId, queryParams);
      setItem((extractData(res) as DeliveryFinanceDriverDetail | undefined) ?? null);
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [driverId, queryParams]);

  useEffect(() => {
    void load();
  }, [load]);

  const outstanding = item?.outstanding ?? {};
  const performance = item?.performance ?? {};
  const settlements = item?.recent_settlements ?? [];
  const deliveries = item?.outstanding_deliveries ?? [];
  const alerts = item?.alerts ?? [];
  const risk = String(item?.risk_level ?? 'none');
  const title = item?.driver?.name ?? route.params?.name ?? 'الملف المالي للسائق';

  return (
    <AppScreen title={title} noHeader onRefresh={() => void load()} refreshing={loading}>
      <ModuleHeader
        eyebrow="مالية التوصيل · ملف السائق"
        title={title}
        subtitle={
          [item?.driver?.phone, item?.driver?.branch_name, item?.driver?.is_active === false ? 'متوقف' : 'نشط']
            .filter(Boolean)
            .join(' · ') || 'عهدة السائق وسجل التسويات والتنبيهات'
        }
        compact
        onBack={navigation.goBack}
        onRefresh={() => void load()}
        refreshing={loading}
        stats={[
          {
            label: 'المخاطرة',
            value: DELIVERY_FINANCE_RISK_LABELS[risk] ?? risk,
            tone: risk === 'high' ? 'danger' : risk === 'medium' ? 'warning' : 'default',
          },
          { label: 'طلبات قائمة', value: String(rowValue(outstanding, 'count') ?? deliveries.length) },
          { label: 'طلبات مسلّمة', value: String(rowValue(performance, 'delivered_count') ?? 0) },
        ]}
      />

      <MadarSurface style={{ marginBottom: spacing.md }}>
        <AppDateRangePicker
          title="تصفية الفترة"
          fromDate={dateFrom}
          toDate={dateTo}
          onChangeFrom={setDateFrom}
          onChangeTo={setDateTo}
          onApplyRange={(from, to) => {
            setDateFrom(from);
            setDateTo(to);
          }}
        />
      </MadarSurface>

      {loading && !item ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}

      {item ? (
        <View style={{ gap: spacing.md }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            <MetricBlock
              label="صافي المطلوب من السائق"
              value={money(
                rowValue(outstanding, 'total_due_from_driver') ??
                  rowValue(outstanding, 'net_due_from_driver') ??
                  0,
              )}
              level="B"
              tone="warning"
              style={{ flex: 1, minWidth: 140 }}
            />
            <MetricBlock
              label="طلبات قائمة"
              value={String(rowValue(outstanding, 'count') ?? deliveries.length)}
              level="B"
              tone="info"
              style={{ flex: 1, minWidth: 140 }}
            />
            <MetricBlock
              label="طلبات مسلّمة"
              value={String(rowValue(performance, 'delivered_count') ?? 0)}
              level="B"
              tone="positive"
              style={{ flex: 1, minWidth: 140 }}
            />
          </View>

          <MadarSection title="الطلبات غير المسوّاة">
            <MadarSurface padded={false}>
              {deliveries.length === 0 ? (
                <AppEmptyState title="لا توجد عهدة قائمة" />
              ) : (
                deliveries.slice(0, 20).map((row, index) => (
                  <DenseRow
                    key={String(row.id ?? index)}
                    primary={asText(row.order_number ?? row.invoice_number ?? row.id, 'طلب')}
                    secondary={`${dateText(asText(row.delivered_at ?? row.created_at, ''))} · ${asText(row.customer_name, 'عميل')}`}
                    trailing={
                      <AppBadge
                        label={money(
                          row.amount_due_from_driver ?? row.cod_amount ?? row.collected_amount ?? row.total ?? 0,
                        )}
                        tone="warning"
                      />
                    }
                    showDivider={index < Math.min(deliveries.length, 20) - 1}
                  />
                ))
              )}
            </MadarSurface>
          </MadarSection>

          <MadarSection title="آخر التسويات">
            <MadarSurface padded={false}>
              {settlements.length === 0 ? (
                <AppEmptyState title="لا توجد تسويات في النطاق" />
              ) : (
                settlements.slice(0, 10).map((row, index) => (
                  <DenseRow
                    key={String(row.id ?? index)}
                    primary={asText(row.settlement_code ?? row.reference_no ?? row.id, 'تسوية')}
                    secondary={dateText(asText(row.settled_at ?? row.created_at, ''))}
                    trailing={
                      <AppBadge
                        label={money(row.amount_received ?? row.amount ?? row.total_amount ?? 0)}
                        tone="success"
                      />
                    }
                    showDivider={index < Math.min(settlements.length, 10) - 1}
                  />
                ))
              )}
            </MadarSurface>
          </MadarSection>

          <MadarSection title="التنبيهات">
            <MadarSurface padded={false}>
              {alerts.length === 0 ? (
                <AppEmptyState title="لا توجد تنبيهات حالية" />
              ) : (
                alerts.slice(0, 10).map((row, index) => (
                  <DenseRow
                    key={String(row.id ?? index)}
                    primary={asText(row.title ?? row.type, 'تنبيه')}
                    secondary={asText(row.message ?? row.description, '')}
                    trailing={<AppBadge label={dateText(asText(row.created_at, ''))} tone="default" />}
                    showDivider={index < Math.min(alerts.length, 10) - 1}
                  />
                ))
              )}
            </MadarSurface>
          </MadarSection>
        </View>
      ) : null}
    </AppScreen>
  );
}

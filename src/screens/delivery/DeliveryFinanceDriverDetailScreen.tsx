import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  DELIVERY_FINANCE_ALERT_TYPE_LABELS,
  DELIVERY_FINANCE_RISK_LABELS,
  DELIVERY_FINANCE_SEVERITY_LABELS,
  deliveryFinanceAPI,
  type DeliveryFinanceDriverDetail,
} from '@/api/deliveryFinance';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker } from '@/components/ui';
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
  const title = item?.driver?.name ?? route.params?.name ?? 'الملف المالي للمندوب';

  return (
    <AppScreen title={title} noHeader onRefresh={() => void load()} refreshing={loading}>
      <ModuleHeader
        eyebrow="مالية التوصيل · ملف المندوب"
        title={title}
        subtitle={
          [item?.driver?.phone, item?.driver?.branch_name, item?.driver?.is_active === false ? 'متوقف' : 'نشط']
            .filter(Boolean)
            .join(' · ') || 'عهدة المندوب وسجل التسويات والتنبيهات'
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

      <MadarSurface style={{ marginBottom: spacing.md, gap: spacing.sm }}>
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
        {dateFrom || dateTo ? (
          <AppButton
            title="مسح نطاق التاريخ"
            size="sm"
            variant="outline"
            onPress={() => {
              setDateFrom('');
              setDateTo('');
            }}
          />
        ) : null}
      </MadarSurface>

      {loading && !item ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}

      {item ? (
        <View style={{ gap: spacing.md }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            <MetricBlock
              label="صافي المطلوب من المندوب"
              value={money(
                rowValue(outstanding, 'total_due_from_driver') ??
                  rowValue(outstanding, 'net_due_from_driver') ??
                  0,
              )}
              level="B"
              tone="warning"
              style={{ flexGrow: 1, flexBasis: '47%', minWidth: 190 }}
            />
            <MetricBlock
              label="طلبات قائمة"
              value={String(rowValue(outstanding, 'count') ?? deliveries.length)}
              level="B"
              tone="info"
              style={{ flexGrow: 1, flexBasis: '47%', minWidth: 160 }}
            />
            <MetricBlock
              label="طلبات مسلّمة"
              value={String(rowValue(performance, 'delivered_count') ?? 0)}
              hint={
                rowValue(performance, 'avg_settlement_hours') != null
                  ? `متوسط التسوية ${String(Math.round(Number(rowValue(performance, 'avg_settlement_hours') ?? 0)))} س`
                  : undefined
              }
              level="B"
              tone="positive"
              style={{ flexGrow: 1, flexBasis: '47%', minWidth: 160 }}
            />
          </View>

          <MadarSection title={`الطلبات غير المسوّاة (${deliveries.length})`}>
            <MadarSurface padded={false}>
              {deliveries.length === 0 ? (
                <AppEmptyState title="لا توجد عهدة قائمة" />
              ) : (
                deliveries.map((row, index) => (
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
                    onPress={
                      row.id
                        ? () => navigation.navigate('DeliveryDetail', { id: String(row.id) })
                        : undefined
                    }
                    showDivider={index < deliveries.length - 1}
                  />
                ))
              )}
            </MadarSurface>
          </MadarSection>

          <MadarSection title={`آخر التسويات (${settlements.length})`}>
            <MadarSurface padded={false}>
              {settlements.length === 0 ? (
                <AppEmptyState title="لا توجد تسويات في النطاق" />
              ) : (
                settlements.map((row, index) => (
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
                    showDivider={index < settlements.length - 1}
                  />
                ))
              )}
            </MadarSurface>
          </MadarSection>

          <MadarSection title={`التنبيهات (${alerts.length})`}>
            <MadarSurface padded={false}>
              {alerts.length === 0 ? (
                <AppEmptyState title="لا توجد تنبيهات حالية" />
              ) : (
                alerts.map((row, index) => {
                  const sev = String(row.severity ?? 'medium');
                  const typeKey = String(row.type ?? '');
                  const createdLabel = row.created_at ? dateText(asText(row.created_at, '')) : '';
                  return (
                    <DenseRow
                      key={String(row.id ?? index)}
                      primary={asText(row.title, DELIVERY_FINANCE_ALERT_TYPE_LABELS[typeKey] ?? 'تنبيه')}
                      secondary={[asText(row.message ?? row.description, ''), createdLabel].filter(Boolean).join(' · ')}
                      trailing={
                        <AppBadge
                          label={DELIVERY_FINANCE_SEVERITY_LABELS[sev] ?? sev}
                          tone={sev === 'high' ? 'danger' : sev === 'medium' ? 'warning' : 'info'}
                        />
                      }
                      showDivider={index < alerts.length - 1}
                    />
                  );
                })
              )}
            </MadarSurface>
          </MadarSection>
        </View>
      ) : null}
    </AppScreen>
  );
}

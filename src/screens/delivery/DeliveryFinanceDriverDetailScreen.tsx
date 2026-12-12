import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  DELIVERY_FINANCE_ALERT_TYPE_LABELS,
  DELIVERY_FINANCE_RISK_LABELS,
  DELIVERY_FINANCE_SEVERITY_LABELS,
  deliveryFinanceAPI,
  type DeliveryFinanceDriverDetail,
} from '@/api/deliveryFinance';
import { AppBottomSheet, AppScreen, HeroActionChip, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppIcon } from '@/components/ui';
import { DenseRow, FinancialRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppBanner, AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { asText, dateText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';

function rowValue(row: Record<string, unknown> | null | undefined, key: string) {
  return row && key in row ? row[key] : undefined;
}

export function DeliveryFinanceDriverDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const c = useColors();
  const driverId = String(route.params?.driverId ?? '');
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const isGlobalView = viewMode === 'global';

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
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
  const netDueAmount = Number(
    rowValue(outstanding, 'total_due_from_driver') ??
      rowValue(outstanding, 'net_due_from_driver') ??
      0,
  );
  const outstandingCount = Number(rowValue(outstanding, 'count') ?? deliveries.length);
  const deliveredCount = Number(rowValue(performance, 'delivered_count') ?? 0);
  const hasDateFilter = Boolean(dateFrom || dateTo);

  return (
    <>
      <AppScreen title={title} noHeader onRefresh={() => void load()} refreshing={loading}>
        <ModuleHeader
          eyebrow="مالية التوصيل · ملف المندوب"
          title={title}
          subtitle={
            [
              item?.driver?.phone ? `\u2066${item.driver.phone}\u2069` : null,
              item?.driver?.branch_name,
              item?.driver?.is_active === false ? 'متوقف' : 'نشط',
            ]
              .filter(Boolean)
              .join(' · ') || 'عهدة المندوب وسجل التسويات والتنبيهات'
          }
          compact
          onBack={navigation.goBack}
          onRefresh={() => void load()}
          refreshing={loading}
          actions={
            <>
              <HeroActionChip
                label={hasDateFilter ? 'الفترة (مفعّلة)' : 'تصفية الفترة'}
                icon="date-range"
                onPress={() => setDateSheetOpen(true)}
              />
              <HeroActionChip
                label="تسوية المندوب"
                icon="account-balance-wallet"
                variant="primary"
                onPress={() => navigation.navigate('DriverSettlements')}
              />
            </>
          }
          stats={[
            {
              label: 'مستوى المخاطرة',
              value: DELIVERY_FINANCE_RISK_LABELS[risk] ?? risk,
              tone: risk === 'high' ? 'danger' : risk === 'medium' ? 'warning' : 'default',
            },
            {
              label: 'طلبات غير مسوّاة',
              value: numberText(outstandingCount),
              tone: outstandingCount > 0 ? 'warning' : 'default',
            },
            {
              label: 'تنبيهات نشطة',
              value: numberText(alerts.length),
              tone: alerts.length > 0 ? 'danger' : 'default',
            },
          ]}
        />

        {hasDateFilter ? (
          <AppBanner
            tone="info"
            icon="date-range"
            message={`نطاق العرض المحدد: \u2066${dateFrom || '—'} → ${dateTo || '—'}\u2069`}
            onDismiss={() => {
              setDateFrom('');
              setDateTo('');
            }}
          />
        ) : null}

        {loading && !item ? <AppLoadingState /> : null}
        {error ? <AppErrorState message={error} onRetry={load} /> : null}

        {item ? (
          <View style={{ gap: spacing.md }}>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              <MetricBlock
                label="صافي المطلوب من المندوب"
                value={netDueAmount}
                currency="ج.م"
                icon="account-balance-wallet"
                hint={`${numberText(outstandingCount)} طلب في العهدة`}
                level="B"
                tone={netDueAmount > 0 ? 'warning' : 'positive'}
                style={{ flexGrow: 1, flexBasis: '31%', minWidth: 180 }}
              />
              <MetricBlock
                label="طلبات مسلّمة في النطاق"
                value={numberText(deliveredCount)}
                icon="check-circle"
                hint={
                  rowValue(performance, 'avg_settlement_hours') != null
                    ? `متوسط التسوية ${numberText(Math.round(Number(rowValue(performance, 'avg_settlement_hours') ?? 0)))} س`
                    : 'سجل الأداء التراكمي'
                }
                level="B"
                tone="positive"
                style={{ flexGrow: 1, flexBasis: '31%', minWidth: 180 }}
              />
              <MetricBlock
                label="آخر التسويات المسجلة"
                value={numberText(settlements.length)}
                icon="receipt-long"
                hint="التوريدات المعتمدة للدرج أو الخزنة"
                level="B"
                tone="info"
                style={{ flexGrow: 1, flexBasis: '31%', minWidth: 180 }}
              />
            </View>

            <MadarSection title={`الطلبات غير المسوّاة (${numberText(deliveries.length)})`}>
              <MadarSurface padded={false}>
                {deliveries.length === 0 ? (
                  <AppEmptyState
                    title="لا توجد عهدة قائمة"
                    message="جميع طلبات المندوب في هذا النطاق مسوّاة بالكامل."
                  />
                ) : (
                  deliveries.map((row, index) => {
                    const orderCode = asText(row.order_number ?? row.invoice_number ?? row.id, 'طلب');
                    const codeDisplay = orderCode.startsWith('#') ? `\u2066\u200E${orderCode}\u2069` : `\u2066${orderCode}\u2069`;
                    return (
                      <FinancialRow
                        key={String(row.id ?? index)}
                        leading={
                          <View style={[styles.iconWell, { backgroundColor: c.softWarning, borderColor: c.softWarningBorder }]}>
                            <AppIcon name="local-shipping" size={18} color={c.warning} weight="duotone" />
                          </View>
                        }
                        primary={`طلب ${codeDisplay}`}
                        secondary={`${dateText(asText(row.delivered_at ?? row.created_at, ''))} · ${asText(row.customer_name, 'عميل')}`}
                        amount={Number(row.amount_due_from_driver ?? row.cod_amount ?? row.collected_amount ?? row.total ?? 0)}
                        currency="ج.م"
                        amountTone="negative"
                        onPress={
                          row.id
                            ? () => navigation.navigate('DeliveryDetail', { id: String(row.id) })
                            : undefined
                        }
                        showDivider={index < deliveries.length - 1}
                      />
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title={`آخر التسويات (${numberText(settlements.length)})`}>
              <MadarSurface padded={false}>
                {settlements.length === 0 ? (
                  <AppEmptyState
                    title="لا توجد تسويات في النطاق"
                    message="ستظهر هنا إيصالات التوريد النقدي المسجلة للمندوب."
                  />
                ) : (
                  settlements.map((row, index) => {
                    const rawCode = asText(row.settlement_code ?? row.reference_no ?? row.id, 'تسوية');
                    const codeDisplay = rawCode.startsWith('#') ? `\u2066\u200E${rawCode}\u2069` : `\u2066${rawCode}\u2069`;
                    return (
                      <FinancialRow
                        key={String(row.id ?? index)}
                        leading={
                          <View style={[styles.iconWell, { backgroundColor: c.softSuccess, borderColor: c.softSuccessBorder }]}>
                            <AppIcon name="receipt-long" size={18} color={c.success} weight="duotone" />
                          </View>
                        }
                        primary={codeDisplay}
                        secondary={dateText(asText(row.settled_at ?? row.created_at, ''))}
                        amount={Number(row.amount_received ?? row.amount ?? row.total_amount ?? 0)}
                        currency="ج.م"
                        amountTone="positive"
                        showDivider={index < settlements.length - 1}
                      />
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title={`التنبيهات (${numberText(alerts.length)})`}>
              <MadarSurface padded={false}>
                {alerts.length === 0 ? (
                  <AppEmptyState
                    title="لا توجد تنبيهات حالية"
                    message="السجل الرقابي للمندوب خالٍ من التنبيهات المفتوحة."
                  />
                ) : (
                  alerts.map((row, index) => {
                    const sev = String(row.severity ?? 'medium');
                    const typeKey = String(row.type ?? '');
                    const createdLabel = row.created_at ? dateText(asText(row.created_at, '')) : '';
                    return (
                      <DenseRow
                        key={String(row.id ?? index)}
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
                        primary={asText(row.title, DELIVERY_FINANCE_ALERT_TYPE_LABELS[typeKey] ?? 'تنبيه')}
                        secondary={[asText(row.message ?? row.description, ''), createdLabel].filter(Boolean).join(' · ')}
                        trailing={
                          <AppBadge
                            label={DELIVERY_FINANCE_SEVERITY_LABELS[sev] ?? sev}
                            tone={sev === 'high' ? 'danger' : sev === 'medium' ? 'warning' : 'info'}
                            dot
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

      <AppBottomSheet
        visible={dateSheetOpen}
        onClose={() => setDateSheetOpen(false)}
        title="تصفية الفترة الزمنية"
        subtitle="تحديد نطاق عرض التسويات والأداء المالي للمندوب"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح النطاق"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                setDateFrom('');
                setDateTo('');
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 2 }} onPress={() => setDateSheetOpen(false)} />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          <AppDateRangePicker
            title="نطاق التاريخ"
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

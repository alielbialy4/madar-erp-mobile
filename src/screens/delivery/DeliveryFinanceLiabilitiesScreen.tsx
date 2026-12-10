import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { DELIVERY_FINANCE_RISK_LABELS, deliveryFinanceAPI } from '@/api/deliveryFinance';
import { driversAPI } from '@/api/drivers';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppSelect } from '@/components/ui';
import { FinancialRow } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { extractArray, extractData } from '@/utils/data';
import { asText, money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import type { ListParams } from '@/types/api';

export function DeliveryFinanceLiabilitiesScreen({ navigation }: { navigation: any }) {
  const toast = useToast();
  const { can } = usePermissions();
  const canExport = can(['export_data', 'access_admin_routes']);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global';

  const [branchId, setBranchId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [drivers, setDrivers] = useState<{ label: string; value: string }[]>([
    { label: 'كل السائقين', value: '' },
  ]);

  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [totals, setTotals] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    driversAPI
      .getActive({ per_page: 200 })
      .then((res) => {
        const list = extractArray<Record<string, unknown>>(res);
        setDrivers([
          { label: 'كل السائقين', value: '' },
          ...list.map((d) => ({ label: String(d.name ?? d.id), value: String(d.id) })),
        ]);
      })
      .catch(() => {});
  }, []);

  const queryParams = useMemo<ListParams>(() => {
    const effectiveBranch = isGlobalView ? branchId : activeBranch?.id ?? '';
    return {
      ...(effectiveBranch ? { branch_id: effectiveBranch } : {}),
      ...(driverId ? { driver_id: driverId } : {}),
      ...(dateFrom ? { date_from: dateFrom } : {}),
      ...(dateTo ? { date_to: dateTo } : {}),
    };
  }, [activeBranch?.id, branchId, dateFrom, dateTo, driverId, isGlobalView]);

  const activeFilterCount = useMemo(
    () => [isGlobalView ? branchId : '', driverId, dateFrom, dateTo].filter(Boolean).length,
    [branchId, dateFrom, dateTo, driverId, isGlobalView],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deliveryFinanceAPI.liabilities(queryParams);
      const data = extractData(res) as
        | { rows?: Record<string, unknown>[]; totals?: Record<string, unknown> }
        | undefined;
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setTotals(data?.totals ?? {});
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

  const handleExport = async () => {
    if (exporting || rows.length === 0) return;
    setExporting(true);
    try {
      const blob = await deliveryFinanceAPI.downloadLiabilitiesCsv(queryParams);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `driver_liabilities_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      }
      toast.success('تم تصدير التزامات التوصيل (CSV)');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <ListScreenLayout
        title="التزامات التوصيل"
        subtitle="العهد النقدية غير المسوّاة على السائقين ومستوى المخاطر"
        noHeader
        onBack={navigation.goBack}
        onRefresh={() => void load()}
        refreshing={loading}
        filters={
          <View style={{ ...flexRow, gap: spacing.xs }}>
            <AppButton
              title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
              variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
              size="sm"
              onPress={() => setFiltersOpen(true)}
            />
            {canExport ? (
              <AppButton
                title="تصدير CSV"
                variant="outline"
                size="sm"
                loading={exporting}
                disabled={rows.length === 0}
                onPress={() => void handleExport()}
              />
            ) : null}
          </View>
        }
        hero={{
          eyebrow: 'مالية التوصيل',
          title: 'التزامات السائقين',
          subtitle: 'صافي المبالغ المطلوب توريدها من كل سائق والطلبات المعلّقة',
          stats: [
            { label: 'إجمالي المطلوب', value: money(totals.total_due ?? 0), tone: 'warning' },
            { label: 'السائقون', value: numberText(Number(totals.drivers_count ?? rows.length)) },
            { label: 'الطلبات', value: numberText(Number(totals.deliveries_count ?? 0)) },
          ],
          compact: true,
        }}
      >
        {loading && rows.length === 0 ? <AppLoadingState /> : null}
        {error ? <AppErrorState message={error} onRetry={load} /> : null}
        {!loading && !error && rows.length === 0 ? (
          <AppEmptyState
            title="لا توجد التزامات قائمة على السائقين"
            message="جميع طلبات التوصيل في النطاق المحدد مسوّاة."
          />
        ) : null}
        {rows.map((row, i) => {
          const risk = String(row.risk_level ?? 'none');
          const riskTone =
            risk === 'high' ? 'danger' : risk === 'medium' ? 'warning' : risk === 'low' ? 'info' : 'default';
          return (
            <FinancialRow
              key={String(row.driver_id ?? i)}
              primary={asText(row.driver_name, 'سائق')}
              secondary={[
                `${numberText(Number(row.deliveries_count ?? 0))} طلب`,
                row.branch_name ? String(row.branch_name) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              meta={`محصّل ${money(row.total_collected ?? 0)} · مستحق السائق ${money(row.driver_earning ?? 0)}`}
              amount={Number(row.net_due_from_driver ?? row.remaining_to_collect ?? 0)}
              currency="ج.م"
              amountTone="negative"
              status={<AppBadge label={DELIVERY_FINANCE_RISK_LABELS[risk] ?? risk} tone={riskTone} />}
              onPress={
                row.driver_id
                  ? () =>
                      navigation.navigate('DeliveryFinanceDriverDetail', {
                        driverId: String(row.driver_id),
                        name: asText(row.driver_name, 'سائق'),
                      })
                  : undefined
              }
            />
          );
        })}
      </ListScreenLayout>

      <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="تصفية التزامات السائقين">
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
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
          <AppSelect label="السائق" value={driverId} options={drivers} onChange={setDriverId} />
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
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح الفلاتر"
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => {
                setBranchId('');
                setDriverId('');
                setDateFrom('');
                setDateTo('');
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
          </View>
        </View>
      </AppBottomSheet>
    </>
  );
}

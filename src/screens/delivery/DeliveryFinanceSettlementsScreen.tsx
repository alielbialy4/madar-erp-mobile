import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { deliveryFinanceAPI } from '@/api/deliveryFinance';
import { driversAPI } from '@/api/drivers';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FinancialRow } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { extractArray, extractData } from '@/utils/data';
import { asText, dateText, money, normalizeCurrencyLabel, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import type { ListParams } from '@/types/api';

export function DeliveryFinanceSettlementsScreen({ navigation }: { navigation: any }) {
  const toast = useToast();
  const { can } = usePermissions();
  const canExport = can('export_data');
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global';

  const [branchId, setBranchId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [drivers, setDrivers] = useState<{ label: string; value: string }[]>([
    { label: 'كل المندوبين', value: '' },
  ]);

  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [totals, setTotals] = useState<Record<string, unknown>>({});
  const [pagination, setPagination] = useState<{ current_page: number; last_page: number }>({
    current_page: 1,
    last_page: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    driversAPI
      .getActive({ per_page: 200 })
      .then((res) => {
        const list = extractArray<Record<string, unknown>>(res);
        setDrivers([
          { label: 'كل المندوبين', value: '' },
          ...list.map((d) => ({ label: String(d.name ?? d.id), value: String(d.id) })),
        ]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setPage(1);
  }, [branchId, driverId, dateFrom, dateTo, onlyDifferences]);

  const queryParams = useMemo<ListParams>(() => {
    const effectiveBranch = isGlobalView ? branchId : activeBranch?.id ?? '';
    return {
      page,
      per_page: 20,
      ...(effectiveBranch ? { branch_id: effectiveBranch } : {}),
      ...(driverId ? { driver_id: driverId } : {}),
      ...(dateFrom ? { date_from: dateFrom } : {}),
      ...(dateTo ? { date_to: dateTo } : {}),
      ...(onlyDifferences ? { only_differences: true } : {}),
    };
  }, [activeBranch?.id, branchId, dateFrom, dateTo, driverId, isGlobalView, onlyDifferences, page]);

  const activeFilterCount = useMemo(
    () =>
      [isGlobalView ? branchId : '', driverId, dateFrom, dateTo, onlyDifferences ? '1' : ''].filter(
        Boolean,
      ).length,
    [branchId, dateFrom, dateTo, driverId, isGlobalView, onlyDifferences],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deliveryFinanceAPI.settlements(queryParams);
      const data = extractData(res) as
        | {
            items?: Record<string, unknown>[];
            rows?: Record<string, unknown>[];
            totals?: Record<string, unknown>;
            pagination?: { current_page?: number; last_page?: number };
          }
        | undefined;
      const list = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.rows)
          ? data.rows
          : [];
      setRows(list);
      setTotals(data?.totals ?? {});
      setPagination({
        current_page: Number(data?.pagination?.current_page ?? 1),
        last_page: Number(data?.pagination?.last_page ?? 1),
      });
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
      const { page: _p, per_page: _pp, ...exportParams } = queryParams;
      await deliveryFinanceAPI.downloadSettlementsCsvToDevice(exportParams);
      toast.success('تم تصدير سجل التسويات (CSV)');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <ListScreenLayout
        title="سجل تسويات التوصيل"
        subtitle="التسويات المسجلة للسائقين، جهات الإيداع، والفروقات"
        noHeader
        onBack={navigation.goBack}
        onRefresh={() => void load()}
        refreshing={loading}
        filters={
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
            <AppButton
              title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
              variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
              size="sm"
              onPress={() => setFiltersOpen(true)}
            />
            <AppChip
              label="بفروقات فقط"
              active={onlyDifferences}
              onPress={() => setOnlyDifferences((v) => !v)}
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
          title: 'سجل تسويات المندوبين',
          subtitle: 'مراجعة المبالغ المستلمة مقارنةً بالمستحقات وجهة الإيداع',
          stats: [
            { label: 'إجمالي المستلم', value: money(totals.total_amount_received ?? 0), tone: 'success' },
            { label: 'الفروقات', value: money(totals.total_difference ?? 0), tone: Number(totals.total_difference ?? 0) !== 0 ? 'warning' : 'default' },
            { label: 'التسويات', value: numberText(Number(totals.count ?? rows.length)) },
          ],
          compact: true,
        }}
      >
        {loading && rows.length === 0 ? <AppLoadingState /> : null}
        {error ? <AppErrorState message={error} onRetry={load} /> : null}
        {!loading && !error && rows.length === 0 ? (
          <AppEmptyState
            title="لا توجد تسويات مطابقة"
            message="لم تُسجّل تسويات سائقين ضمن الفلاتر المحددة."
          />
        ) : null}
        {rows.map((row, i) => {
          const diff = Number(row.difference ?? 0);
          const hasDiff = Boolean(row.has_difference) || Math.abs(diff) > 0.009;
          const destType = String(row.deposit_destination_type ?? '');
          const destTypeLabel =
            destType === 'register_drawer' ? 'درج كاشير' : destType === 'vault' ? 'خزنة' : 'درج / خزنة';
          const dest = asText(row.deposit_destination_name ?? row.vault_name, destTypeLabel);
          const rawDelay = row.settlement_delay;
          const delayHours = Number(
            row.settlement_delay_hours ??
              (rawDelay && typeof rawDelay === 'object' ? (rawDelay as { avg_hours?: unknown }).avg_hours : rawDelay) ??
              0,
          );
          return (
            <FinancialRow
              key={String(row.id ?? i)}
              primary={`${asText(row.driver_name, 'مندوب')} · ${asText(row.settlement_code, `#${asText(row.id)}`)}`}
              secondary={`${destTypeLabel}: ${dest} · ${numberText(Number(row.deliveries_count ?? 0))} طلب`}
              meta={[
                dateText(asText(row.settled_at ?? row.created_at, '')),
                delayHours > 0 ? `تأخير ${numberText(Math.round(delayHours))} س` : null,
                hasDiff ? `فرق ${money(diff)}` : 'مطابق',
              ].filter(Boolean).join(' · ')}
              amount={Number(row.amount_received ?? row.total_collected ?? 0)}
              currency={normalizeCurrencyLabel((row.currency as string | null | undefined) ?? undefined)}
              amountTone="positive"
              status={
                <View style={{ ...flexRow, gap: spacing.xs }}>
                  {destType ? (
                    <AppBadge
                      label={destTypeLabel}
                      tone={destType === 'register_drawer' ? 'info' : 'neutral'}
                    />
                  ) : null}
                  <AppBadge
                    label={hasDiff ? `فرق ${money(diff)}` : 'مطابق'}
                    tone={hasDiff ? 'warning' : 'success'}
                  />
                </View>
              }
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

        {pagination.last_page > 1 ? (
          <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', padding: spacing.md }}>
            <Text>صفحة {numberText(pagination.current_page)} من {numberText(pagination.last_page)}</Text>
            <View style={{ ...flexRow, gap: spacing.sm }}>
              <AppButton
                title="السابق"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
              />
              <AppButton
                title="التالي"
                variant="outline"
                size="sm"
                disabled={page >= pagination.last_page}
                onPress={() => setPage((p) => p + 1)}
              />
            </View>
          </View>
        ) : null}
      </ListScreenLayout>

      <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="تصفية سجل التسويات">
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
          <AppSelect label="المندوب" value={driverId} options={drivers} onChange={setDriverId} />
          <AppDateRangePicker
            title="فترة التسوية"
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
                setOnlyDifferences(false);
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
          </View>
        </View>
      </AppBottomSheet>
    </>
  );
}

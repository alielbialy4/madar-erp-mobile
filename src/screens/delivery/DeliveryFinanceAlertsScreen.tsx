import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import {
  DELIVERY_FINANCE_ALERT_TYPE_LABELS,
  DELIVERY_FINANCE_SEVERITY_LABELS,
  deliveryFinanceAPI,
} from '@/api/deliveryFinance';
import { driversAPI } from '@/api/drivers';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppSelect } from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { extractArray, extractData } from '@/utils/data';
import { asText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import type { ListParams } from '@/types/api';

const SEVERITY_OPTIONS = [
  { label: 'كل المستويات', value: '' },
  { label: 'عالي', value: 'high' },
  { label: 'متوسط', value: 'medium' },
  { label: 'منخفض', value: 'low' },
];

const ALERT_TYPE_OPTIONS = [
  { label: 'كل الأنواع', value: '' },
  ...Object.entries(DELIVERY_FINANCE_ALERT_TYPE_LABELS).map(([value, label]) => ({ label, value })),
];

export function DeliveryFinanceAlertsScreen({ navigation }: { navigation: any }) {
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
  const [severity, setSeverity] = useState('');
  const [type, setType] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [drivers, setDrivers] = useState<{ label: string; value: string }[]>([
    { label: 'كل السائقين', value: '' },
  ]);

  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [summary, setSummary] = useState<Record<string, unknown>>({});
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
      ...(severity ? { severity } : {}),
      ...(type ? { type } : {}),
    };
  }, [activeBranch?.id, branchId, dateFrom, dateTo, driverId, isGlobalView, severity, type]);

  const activeFilterCount = useMemo(
    () => [isGlobalView ? branchId : '', driverId, dateFrom, dateTo, severity, type].filter(Boolean).length,
    [branchId, dateFrom, dateTo, driverId, isGlobalView, severity, type],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deliveryFinanceAPI.alerts(queryParams);
      const data = extractData(res) as
        | { alerts?: Record<string, unknown>[]; summary?: Record<string, unknown> }
        | undefined;
      setRows(Array.isArray(data?.alerts) ? data.alerts : []);
      setSummary(data?.summary ?? {});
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
      const blob = await deliveryFinanceAPI.downloadAlertsCsv(queryParams);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `delivery_finance_alerts_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      }
      toast.success('تم تصدير التنبيهات (CSV)');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <ListScreenLayout
        title="تنبيهات مالية التوصيل"
        subtitle="مخاطر التحصيل، العهد المتأخرة، وفروقات التسويات"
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
          title: 'التنبيهات الرقابية',
          subtitle: 'متابعة الحالات الحرجة لعهد السائقين والتسويات',
          stats: [
            { label: 'إجمالي التنبيهات', value: numberText(Number(summary.total ?? rows.length)) },
            { label: 'عالي الخطورة', value: numberText(Number(summary.high ?? 0)), tone: Number(summary.high ?? 0) > 0 ? 'danger' : 'default' },
            { label: 'متوسط', value: numberText(Number(summary.medium ?? 0)), tone: Number(summary.medium ?? 0) > 0 ? 'warning' : 'default' },
          ],
          compact: true,
        }}
      >
        {loading && rows.length === 0 ? <AppLoadingState /> : null}
        {error ? <AppErrorState message={error} onRetry={load} /> : null}
        {!loading && !error && rows.length === 0 ? (
          <AppEmptyState
            title="لا توجد تنبيهات مطابقة"
            message="جميع المؤشرات الرقابية للتوصيل سليمة ضمن الفلاتر المحددة."
          />
        ) : rows.length > 0 ? (
          <MadarSurface padded={false}>
            {rows.map((row, i) => {
              const sev = String(row.severity ?? 'medium');
              const typeKey = String(row.type ?? '');
              return (
                <DenseRow
                  key={String(row.id ?? `${typeKey}-${i}`)}
                  primary={asText(row.title, DELIVERY_FINANCE_ALERT_TYPE_LABELS[typeKey] ?? 'تنبيه')}
                  secondary={asText(row.message, '')}
                  trailing={
                    <AppBadge
                      label={DELIVERY_FINANCE_SEVERITY_LABELS[sev] ?? sev}
                      tone={sev === 'high' ? 'danger' : sev === 'medium' ? 'warning' : 'info'}
                    />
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
                  showDivider={i < rows.length - 1}
                />
              );
            })}
          </MadarSurface>
        ) : null}
      </ListScreenLayout>

      <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="تصفية تنبيهات مالية التوصيل">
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
          <AppSelect label="مستوى الخطورة" value={severity} options={SEVERITY_OPTIONS} onChange={setSeverity} />
          <AppSelect label="نوع التنبيه" value={type} options={ALERT_TYPE_OPTIONS} onChange={setType} />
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
                setSeverity('');
                setType('');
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

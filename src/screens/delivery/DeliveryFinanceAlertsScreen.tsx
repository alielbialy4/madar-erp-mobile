import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  DELIVERY_FINANCE_ALERT_TYPE_LABELS,
  DELIVERY_FINANCE_SEVERITY_LABELS,
  deliveryFinanceAPI,
} from '@/api/deliveryFinance';
import { driversAPI } from '@/api/drivers';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppSelect } from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { extractArray, extractData } from '@/utils/data';
import { asText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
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
  const c = useColors();
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState('');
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
  const [severity, setSeverity] = useState('');
  const [type, setType] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [drivers, setDrivers] = useState<{ label: string; value: string }[]>([
    { label: 'كل المندوبين', value: '' },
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
          { label: 'كل المندوبين', value: '' },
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
      await deliveryFinanceAPI.downloadAlertsCsvToDevice(queryParams);
      toast.success('تم تصدير التنبيهات (CSV)');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => {
      const typeKey = String(row.type ?? '');
      const title = asText(row.title, DELIVERY_FINANCE_ALERT_TYPE_LABELS[typeKey] ?? '').toLowerCase();
      const msg = asText(row.message, '').toLowerCase();
      const driverObj = row.driver as { name?: string } | undefined;
      const driverName = asText(row.driver_name ?? driverObj?.name, '').toLowerCase();
      return title.includes(q) || msg.includes(q) || driverName.includes(q);
    });
  }, [rows, searchQuery]);

  return (
    <>
      <ListScreenLayout
        title="تنبيهات مالية التوصيل"
        subtitle="مخاطر التحصيل، العهد المتأخرة، وفروقات التسويات"
        noHeader
        onBack={navigation.goBack}
        commandsInlineOnPhone
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="بحث في التنبيهات أو اسم المندوب..."
        onRefresh={() => void load()}
        refreshing={loading}
        filters={
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
            <AppChip label="الكل" active={!severity} onPress={() => setSeverity('')} />
            <AppChip label="عالي الخطورة" active={severity === 'high'} onPress={() => setSeverity('high')} />
            <AppChip label="متوسط" active={severity === 'medium'} onPress={() => setSeverity('medium')} />
            <AppChip label="منخفض" active={severity === 'low'} onPress={() => setSeverity('low')} />
            <AppButton
              title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
              variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
              leftIcon="filter-list"
              size="sm"
              onPress={() => setFiltersOpen(true)}
            />
            {canExport ? (
              <AppButton
                title="تصدير CSV"
                variant="secondary"
                leftIcon="download"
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
        <ResourceList
          data={filteredRows}
          loading={loading}
          refreshing={loading}
          error={error}
          onRefresh={() => void load()}
          emptyTitle="لا توجد تنبيهات مطابقة"
          emptyMessage="جميع المؤشرات الرقابية للتوصيل سليمة ضمن الفلاتر المحددة."
          keyExtractor={(row, i) => String(row.id ?? `${String(row.type ?? '')}-${i}`)}
          renderItem={({ item: row }) => {
            const sev = String(row.severity ?? 'medium');
            const typeKey = String(row.type ?? '');
            const driverObj = row.driver as { id?: string | number; name?: string } | undefined;
            const targetDriverId = row.driver_id ?? driverObj?.id;
            const targetDriverName = asText(row.driver_name ?? driverObj?.name, 'مندوب');
            const isHigh = sev === 'high';
            return (
              <MadarSurface padded={false}>
                <DenseRow
                  leading={
                    <View
                      style={[
                        styles.iconWell,
                        {
                          backgroundColor: isHigh ? c.softDanger : sev === 'medium' ? c.softWarning : c.softInfo,
                          borderColor: isHigh ? c.softDangerBorder : sev === 'medium' ? c.softWarningBorder : c.softInfoBorder,
                        },
                      ]}
                    >
                      <AppIcon
                        name={isHigh ? 'gpp-maybe' : 'warning-amber'}
                        size={18}
                        color={isHigh ? c.danger : sev === 'medium' ? c.warning : c.info}
                        weight="duotone"
                      />
                    </View>
                  }
                  primary={asText(row.title, DELIVERY_FINANCE_ALERT_TYPE_LABELS[typeKey] ?? 'تنبيه')}
                  secondary={[targetDriverId ? targetDriverName : null, asText(row.message, '')].filter(Boolean).join(' · ')}
                  trailing={
                    <AppBadge
                      label={DELIVERY_FINANCE_SEVERITY_LABELS[sev] ?? sev}
                      tone={isHigh ? 'danger' : sev === 'medium' ? 'warning' : 'info'}
                      dot
                    />
                  }
                  onPress={
                    targetDriverId
                      ? () =>
                          navigation.navigate('DeliveryFinanceDriverDetail', {
                            driverId: String(targetDriverId),
                            name: targetDriverName,
                          })
                      : undefined
                  }
                  showDivider={false}
                />
              </MadarSurface>
            );
          }}
        />
      </ListScreenLayout>

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية تنبيهات مالية التوصيل"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح الفلاتر"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                setBranchId('');
                setDriverId('');
                setSeverity('');
                setType('');
                setDateFrom('');
                setDateTo('');
                setSearchQuery('');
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
          <AppSelect label="المندوب" value={driverId} options={drivers} onChange={setDriverId} />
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
        </View>
      </AppBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

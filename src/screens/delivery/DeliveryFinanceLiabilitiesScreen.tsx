import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  DELIVERY_FINANCE_RISK_LABELS,
  DELIVERY_FINANCE_RISK_REASON_LABELS,
  deliveryFinanceAPI,
} from '@/api/deliveryFinance';
import { driversAPI } from '@/api/drivers';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppSelect } from '@/components/ui';
import { FinancialRow, MadarSurface } from '@/components/madar';
import { useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { extractArray, extractData } from '@/utils/data';
import { asText, money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import type { ListParams } from '@/types/api';

export function DeliveryFinanceLiabilitiesScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [drivers, setDrivers] = useState<{ label: string; value: string }[]>([
    { label: 'كل المندوبين', value: '' },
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
      await deliveryFinanceAPI.downloadLiabilitiesCsvToDevice(queryParams);
      toast.success('تم تصدير التزامات التوصيل (CSV)');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (riskFilter && String(row.risk_level ?? 'none') !== riskFilter) return false;
      if (!q) return true;
      const name = asText(row.driver_name, '').toLowerCase();
      const branch = asText(row.branch_name, '').toLowerCase();
      return name.includes(q) || branch.includes(q);
    });
  }, [riskFilter, rows, searchQuery]);

  return (
    <>
      <ListScreenLayout
        title="التزامات التوصيل"
        subtitle="العهد النقدية غير المسوّاة على السائقين ومستوى المخاطر"
        noHeader
        onBack={navigation.goBack}
        commandsInlineOnPhone
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="بحث باسم المندوب أو الفرع..."
        onRefresh={() => void load()}
        refreshing={loading}
        filters={
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
            <AppChip label="الكل" active={!riskFilter} onPress={() => setRiskFilter('')} />
            <AppChip label="عالي المخاطر" active={riskFilter === 'high'} onPress={() => setRiskFilter('high')} />
            <AppChip label="متوسط" active={riskFilter === 'medium'} onPress={() => setRiskFilter('medium')} />
            <AppChip label="منخفض" active={riskFilter === 'low'} onPress={() => setRiskFilter('low')} />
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
          title: 'التزامات المندوبين',
          subtitle: 'صافي المبالغ المطلوب توريدها من كل مندوب والطلبات المعلّقة',
          stats: [
            { label: 'إجمالي المطلوب', value: money(totals.total_due ?? 0), tone: 'warning' },
            { label: 'السائقون', value: numberText(Number(totals.drivers_count ?? rows.length)) },
            { label: 'الطلبات', value: numberText(Number(totals.deliveries_count ?? 0)) },
          ],
          actions: (
            <AppButton
              title="تسوية مندوب"
              leftIcon="account-balance-wallet"
              size="sm"
              onPress={() => navigation.navigate('DriverSettlements')}
            />
          ),
          compact: true,
        }}
      >
        <ResourceList
          data={filteredRows}
          loading={loading}
          refreshing={loading}
          error={error}
          onRefresh={() => void load()}
          emptyTitle="لا توجد التزامات قائمة على المندوبين"
          emptyMessage="جميع طلبات التوصيل في النطاق المحدد مسوّاة بالكامل."
          keyExtractor={(row, i) => `${String(row.driver_id ?? i)}:${String(row.branch_id ?? '')}`}
          renderItem={({ item: row }) => {
            const risk = String(row.risk_level ?? 'none');
            const riskTone =
              risk === 'high' ? 'danger' : risk === 'medium' ? 'warning' : risk === 'low' ? 'info' : 'neutral';
            const oldestHours = Number(row.oldest_unsettled_hours ?? 0);
            const reasons = Array.isArray(row.risk_reasons)
              ? (row.risk_reasons as unknown[])
                  .map((r) => String(r ?? '').trim())
                  .filter(Boolean)
                  .map((r) => DELIVERY_FINANCE_RISK_REASON_LABELS[r] ?? r)
              : [];
            const wellBg =
              risk === 'high' ? c.softDanger : risk === 'medium' ? c.softWarning : c.softPrimary;
            const wellBorder =
              risk === 'high' ? c.softDangerBorder : risk === 'medium' ? c.softWarningBorder : c.softPrimaryBorder;
            const wellColor =
              risk === 'high' ? c.danger : risk === 'medium' ? c.warning : c.primary;

            return (
              <MadarSurface padded={false}>
                <FinancialRow
                  leading={
                    <View style={[styles.iconWell, { backgroundColor: wellBg, borderColor: wellBorder }]}>
                      <AppIcon name="account-balance-wallet" size={18} color={wellColor} weight="duotone" />
                    </View>
                  }
                  primary={asText(row.driver_name, 'مندوب')}
                  secondary={[
                    `${numberText(Number(row.deliveries_count ?? 0))} طلب`,
                    row.branch_name ? String(row.branch_name) : null,
                    oldestHours > 0 ? `أقدم عهدة ${numberText(Math.round(oldestHours))} س` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={[
                    row.total_expected != null ? `متوقع ${money(row.total_expected)}` : null,
                    `محصّل ${money(row.total_collected ?? 0)}`,
                    `أجر المندوب ${money(row.driver_earning ?? 0)}`,
                    row.remaining_to_collect != null && Number(row.remaining_to_collect) > 0
                      ? `قيد التحصيل ${money(row.remaining_to_collect)}`
                      : null,
                    reasons.length > 0 ? reasons.join('، ') : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  amount={Number(row.net_due_from_driver ?? row.remaining_to_collect ?? 0)}
                  currency="ج.م"
                  amountTone="negative"
                  showDivider={false}
                  status={<AppBadge label={DELIVERY_FINANCE_RISK_LABELS[risk] ?? risk} tone={riskTone} dot />}
                  onPress={
                    row.driver_id
                      ? () =>
                          navigation.navigate('DeliveryFinanceDriverDetail', {
                            driverId: String(row.driver_id),
                            name: asText(row.driver_name, 'مندوب'),
                          })
                      : undefined
                  }
                />
              </MadarSurface>
            );
          }}
        />
      </ListScreenLayout>

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية التزامات السائقين"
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
                setDateFrom('');
                setDateTo('');
                setRiskFilter('');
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

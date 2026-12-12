import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { ListParams } from '@/types/api';
import { AppBottomSheet, HeroActionChip, ListScreenLayout } from '@/components/layout';
import { AppButton, AppChip, AppDateRangePicker, AppIcon, AppSegmentedControl, AppSelect } from '@/components/ui';
import { OperationalRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useAsyncResource } from '@/hooks/useAsyncResource';
import { useListResource } from '@/hooks/useListResource';
import { useBranchStore } from '@/store/branchStore';
import {
  deliveriesAPI,
  type DeliveryTrackingItem,
  type DeliveryTrackingResponse,
} from '@/api/deliveries';
import { driversAPI } from '@/api/drivers';
import { deliveryZonesAPI } from '@/api/deliveryZones';
import { extractArray } from '@/utils/data';
import { deliveryStatusLabel, deliveryStatusTone } from '@/utils/deliveryStatus';
import { asText, dateText, money, numberText } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

type DeliveryView = 'active' | 'history';

const activeStatuses = [
  { label: 'كل الحالات النشطة', value: '' },
  { label: 'بانتظار التعيين', value: 'pending' },
  { label: 'تم التعيين', value: 'assigned' },
  { label: 'تم الاستلام', value: 'picked_up' },
  { label: 'في الطريق', value: 'in_transit' },
];

const historyStatuses = [
  { label: 'كل السجل', value: '' },
  { label: 'تم التوصيل', value: 'delivered' },
  { label: 'فشل', value: 'failed' },
  { label: 'مرتجع', value: 'returned' },
  { label: 'ملغى', value: 'cancelled' },
];

const COLLECTION_STATUS_OPTS = [
  { label: 'كل حالات التحصيل', value: '' },
  { label: 'بانتظار التحصيل', value: 'pending' },
  { label: 'محصّل بالكامل', value: 'collected' },
  { label: 'تحصيل جزئي', value: 'partial_collected' },
  { label: 'تمت التسوية', value: 'settled' },
  { label: 'غير مطلوب', value: 'not_required' },
  { label: 'فشل التحصيل', value: 'failed' },
];

const HISTORY_SORT_OPTS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الأقدم أولاً', value: 'created_at:asc' },
  { label: 'رسوم التوصيل (الأعلى)', value: 'delivery_fee:desc' },
];

export function DeliveryScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global' || !activeBranch?.id;

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [driverId, setDriverId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [collectionMethod, setCollectionMethod] = useState('');
  const [collectionStatus, setCollectionStatus] = useState('');
  const [branchFilterId, setBranchFilterId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [drivers, setDrivers] = useState<{ label: string; value: string }[]>([{ label: 'كل المندوبين', value: '' }]);
  const [zones, setZones] = useState<{ label: string; value: string }[]>([{ label: 'كل المناطق', value: '' }]);
  const [view, setView] = useState<DeliveryView>('active');
  const debounced = useDebouncedValue(query);

  useEffect(() => {
    const scopeBranchId = !isGlobalView && activeBranch?.id ? String(activeBranch.id) : branchFilterId;
    void driversAPI.getActive({ per_page: 100 }).then((res) => {
      const list = extractArray<Record<string, unknown>>(res).filter(
        (d) => !scopeBranchId || !d.branch_id || String(d.branch_id) === scopeBranchId,
      );
      setDrivers([{ label: 'كل المندوبين', value: '' }, ...list.map((d) => ({ label: String(d.name), value: String(d.id) }))]);
    }).catch(() => {});
    void deliveryZonesAPI.getAll({ per_page: 100 }).then((res) => {
      const list = extractArray<Record<string, unknown>>(res).filter(
        (z) => !scopeBranchId || !z.branch_id || String(z.branch_id) === scopeBranchId,
      );
      setZones([{ label: 'كل المناطق', value: '' }, ...list.map((z) => ({ label: String(z.name), value: String(z.id) }))]);
    }).catch(() => {});
  }, [activeBranch?.id, branchFilterId, isGlobalView]);

  const commonFilterParams = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(status ? { status } : {}),
      ...(driverId ? { driver_id: driverId } : {}),
      ...(zoneId ? { delivery_zone_id: zoneId } : {}),
      ...(collectionMethod ? { collection_method: collectionMethod } : {}),
      ...(collectionStatus ? { collection_status: collectionStatus } : {}),
      ...(isGlobalView && branchFilterId ? { branch_id: branchFilterId } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
      ...(unassignedOnly ? { unassigned: 1 } : {}),
    }),
    [branchFilterId, collectionMethod, collectionStatus, debounced, driverId, fromDate, isGlobalView, status, toDate, unassignedOnly, zoneId],
  );

  const trackingParams: ListParams = useMemo(
    () => ({
      ...commonFilterParams,
      include_completed: 30,
    }),
    [commonFilterParams],
  );
  const loader = useCallback(() => deliveriesAPI.tracking(trackingParams), [trackingParams]);
  const { data, loading: trackingLoading, refreshing: trackingRefreshing, error: trackingError, refresh: refreshTracking } =
    useAsyncResource<DeliveryTrackingResponse>(loader);

  const historyParams = useMemo<ListParams>(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      per_page: 25,
      sort_by,
      sort_dir: sort_dir as 'asc' | 'desc',
      ...commonFilterParams,
      ...(!status ? { status_in: 'delivered,failed,returned,cancelled' } : {}),
    };
  }, [commonFilterParams, sortChoice, status]);

  const historyList = useListResource<DeliveryTrackingItem>(
    deliveriesAPI.getAll as never,
    historyParams,
  );

  useFocusEffect(
    useCallback(() => {
      if (view === 'active') void refreshTracking();
      else void historyList.refresh();
      const timer = setInterval(() => {
        if (view === 'active') void refreshTracking();
      }, 25000);
      return () => clearInterval(timer);
    }, [refreshTracking, view]),
  );

  const activeRows = useMemo(() => {
    const lanes = data?.lanes;
    if (!lanes) return [];
    const merged = [...lanes.pending, ...lanes.assigned, ...lanes.picked_up, ...lanes.in_transit];
    return unassignedOnly ? merged.filter((r) => !r.driver?.name && !r.driver_id) : merged;
  }, [data?.lanes, unassignedOnly]);

  const historyRows = useMemo(() => {
    if (historyList.items.length > 0 || status || fromDate || toDate) {
      return historyList.items;
    }
    return data?.completed_recent ?? [];
  }, [data?.completed_recent, fromDate, historyList.items, status, toDate]);

  const rows = view === 'active' ? activeRows : historyRows;
  const summary = data?.summary;

  const activeFilterCount = useMemo(
    () =>
      [
        status,
        driverId,
        zoneId,
        collectionMethod,
        collectionStatus,
        isGlobalView ? branchFilterId : '',
        fromDate,
        toDate,
        unassignedOnly ? '1' : '',
        view === 'history' && sortChoice !== 'created_at:desc' ? sortChoice : '',
      ].filter(Boolean).length,
    [branchFilterId, collectionMethod, collectionStatus, driverId, fromDate, isGlobalView, sortChoice, status, toDate, unassignedOnly, view, zoneId],
  );

  const clearFilters = () => {
    setQuery('');
    setStatus('');
    setDriverId('');
    setZoneId('');
    setCollectionMethod('');
    setCollectionStatus('');
    setBranchFilterId('');
    setFromDate('');
    setToDate('');
    setUnassignedOnly(false);
    setSortChoice('created_at:desc');
  };

  const setDeliveryView = (next: DeliveryView) => {
    setView(next);
    setStatus('');
  };

  const refreshActiveView = () => {
    void refreshTracking();
    if (view === 'history') void historyList.refresh();
  };

  return (
    <>
      <ListScreenLayout
        title="متابعة التوصيل"
        subtitle="تشغيل حي، تحصيل، وسجل التسليم"
        noHeader
        commandsInlineOnPhone
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="فاتورة، عميل، هاتف أو عنوان..."
        onRefresh={refreshActiveView}
        refreshing={view === 'active' ? trackingRefreshing : historyList.refreshing}
        filters={
          <View style={[flexRow, { gap: spacing.xs, flexWrap: 'wrap', alignItems: 'center' }]}>
            <View style={{ minWidth: 196 }}>
              <AppSegmentedControl
                value={view}
                onChange={setDeliveryView}
                options={[
                  { label: `النشط (${numberText(summary?.active_total ?? 0)})`, value: 'active' },
                  { label: 'السجل', value: 'history' },
                ]}
              />
            </View>
            <AppChip
              label="بدون مندوب"
              active={unassignedOnly}
              onPress={() => setUnassignedOnly((v) => !v)}
            />
            <AppButton
              title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
              size="sm"
              leftIcon="filter-list"
              variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
              onPress={() => setFiltersOpen(true)}
            />
            {activeFilterCount > 0 || query.trim() ? (
              <AppButton title="مسح" size="sm" variant="ghost" onPress={clearFilters} />
            ) : null}
          </View>
        }
        hero={{
          eyebrow: 'مركز التشغيل',
          title: 'التوصيل المباشر',
          subtitle: 'الأولوية للطلبات المتأخرة وما هو في الطريق الآن',
          stats: [
            { label: 'نشط الآن', value: summary?.active_total ?? 0 },
            { label: 'متأخر +15د', value: summary?.overdue_pending ?? 0, tone: (summary?.overdue_pending ?? 0) > 0 ? 'danger' : 'default' },
            { label: 'في الطريق', value: (summary?.picked_up ?? 0) + (summary?.in_transit ?? 0), tone: 'warning' },
            { label: 'تحصيل اليوم', value: money(summary?.total_collected_today ?? 0), tone: 'success' },
          ],
          actions: (
            <>
              <HeroActionChip label="التسويات" icon="account-balance-wallet" variant="primary" onPress={() => navigation.navigate('DriverSettlements')} />
              <HeroActionChip label="السائقون" icon="people" onPress={() => navigation.navigate('DriversList')} />
              <HeroActionChip label="المناطق" icon="map" onPress={() => navigation.navigate('DeliveryZonesList')} />
              <HeroActionChip label="المالية" icon="account-balance" onPress={() => navigation.navigate('DeliveryFinanceDashboard')} />
            </>
          ),
          compact: true,
        }}
      >
        <ResourceList<DeliveryTrackingItem>
          data={rows}
          loading={view === 'active' ? trackingLoading : historyList.loading}
          refreshing={view === 'active' ? trackingRefreshing : historyList.refreshing}
          error={view === 'active' ? trackingError : historyList.error}
          onRefresh={refreshActiveView}
          onEndReached={view === 'history' ? historyList.loadMore : undefined}
          emptyTitle={view === 'active' ? 'لا توجد طلبات توصيل نشطة' : 'لا توجد نتائج في سجل التوصيل'}
          keyExtractor={(item, index) => String(item.id ?? index)}
          renderItem={({ item }) => {
            const customer = asText(item.sale?.customer?.name, 'بيع مباشر');
            const driver = asText(item.driver?.name, 'بدون مندوب');
            const zone = asText(item.delivery_zone?.name, 'بدون منطقة');
            const wait = Number(item.wait_minutes ?? 0);
            const fee = Number(item.delivery_fee ?? 0);
            const collection = item.collection_method === 'driver' && Number(item.amount_to_collect ?? 0) > 0
              ? `تحصيل ${money(item.amount_to_collect ?? 0)}`
              : null;
            const tone = deliveryStatusTone(item.status);
            const iconBg =
              tone === 'success'
                ? c.softSuccess
                : tone === 'danger'
                  ? c.softDanger
                  : tone === 'warning'
                    ? c.softWarning
                    : c.softPrimary;
            const iconBorder =
              tone === 'success'
                ? c.softSuccessBorder
                : tone === 'danger'
                  ? c.softDangerBorder
                  : tone === 'warning'
                    ? c.softWarningBorder
                    : c.softPrimaryBorder;
            const iconColor =
              tone === 'success'
                ? c.success
                : tone === 'danger'
                  ? c.danger
                  : tone === 'warning'
                    ? c.warning
                    : c.primary;
            const invoiceLabel = asText(item.sale?.invoice_number ?? item.sale_id ?? item.id);
            return (
              <OperationalRow
                leading={
                  <View
                    style={[
                      styles.iconWell,
                      { backgroundColor: iconBg, borderColor: iconBorder },
                    ]}
                  >
                    <AppIcon name="local-shipping" size={18} color={iconColor} weight="duotone" />
                  </View>
                }
                primary={`فاتورة \u2066${invoiceLabel}\u2069`}
                secondary={`${customer} · ${driver}`}
                meta={[
                  zone,
                  fee > 0 ? `توصيل ${money(fee)}` : null,
                  wait > 0 ? `انتظار ${numberText(wait)} د` : dateText(asText(item.created_at, '')),
                  collection,
                ].filter(Boolean).join(' · ')}
                amount={item.sale?.total ?? item.amount_to_collect ?? item.delivery_fee ?? 0}
                currency="ج.م"
                statusLabel={deliveryStatusLabel(item.status)}
                statusTone={tone}
                onPress={() => navigation.navigate('DeliveryDetail', { id: String(item.id) })}
              />
            );
          }}
        />
      </ListScreenLayout>

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية طلبات التوصيل"
        size="form"
        footer={
          <View style={[flexRow, { gap: spacing.sm }]}>
            <AppButton title="مسح الفلاتر" variant="secondary" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق" onPress={() => setFiltersOpen(false)} style={{ flex: 2 }} />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          {isGlobalView ? (
            <AppSelect
              label="الفرع"
              value={branchFilterId}
              options={[
                { label: 'كل الفروع', value: '' },
                ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
              ]}
              onChange={setBranchFilterId}
            />
          ) : null}
          <AppSelect
            label="الحالة"
            value={status}
            onChange={(value) => setStatus(value ?? '')}
            options={view === 'active' ? activeStatuses : historyStatuses}
          />
          <AppSelect
            label="المندوب"
            value={driverId}
            onChange={(value) => setDriverId(value ?? '')}
            options={drivers}
          />
          <AppSelect
            label="المنطقة"
            value={zoneId}
            onChange={(value) => setZoneId(value ?? '')}
            options={zones}
          />
          <AppSelect
            label="طريقة التحصيل"
            value={collectionMethod}
            onChange={(value) => setCollectionMethod(value ?? '')}
            options={[
              { label: 'الكل', value: '' },
              { label: 'تحصيل مع المندوب', value: 'driver' },
              { label: 'نقطة البيع', value: 'cashier' },
            ]}
          />
          <AppSelect
            label="حالة التحصيل"
            value={collectionStatus}
            onChange={(value) => setCollectionStatus(value ?? '')}
            options={COLLECTION_STATUS_OPTS}
          />
          {view === 'history' ? (
            <AppSelect
              label="الترتيب"
              value={sortChoice}
              onChange={(value) => setSortChoice(value || 'created_at:desc')}
              options={HISTORY_SORT_OPTS}
            />
          ) : null}
          <AppDateRangePicker
            title="الفترة"
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
        </View>
      </AppBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  filters: { gap: spacing.sm },
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

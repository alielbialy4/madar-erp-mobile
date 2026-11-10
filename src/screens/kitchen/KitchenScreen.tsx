import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { kitchenAPI } from '@/api/kitchen';
import { kitchenStationsAPI } from '@/api/kitchenStations';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppSelect } from '@/components/ui';
import { OperationalRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import type { KitchenOrder } from '@/types/api';
import { extractArray, extractData } from '@/utils/data';
import { dateText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { kitchenWorkflowStatus } from '@/utils/kitchenWorkflow';

const STATUS_COLUMNS = [
  { key: '', label: 'الكل (حي)' },
  { key: 'pending', label: 'انتظار' },
  { key: 'preparing', label: 'تحضير' },
  { key: 'ready', label: 'جاهز' },
  { key: 'served', label: 'مُقدَّم' },
];

const POLL_MS = 5000;

export function KitchenScreen({ navigation }: { navigation: any }) {
  const focused = useIsFocused();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [stationId, setStationId] = useState('');
  const [query, setQuery] = useState('');
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const [stations, setStations] = useState<{ label: string; value: string }[]>([]);
  const [bulkAction, setBulkAction] = useState<'pending_to_preparing' | 'preparing_to_ready' | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const debounced = useDebouncedValue(query);
  const params = useMemo(
    () => ({
      ...(status ? { status } : {}),
      ...(stationId ? { station_id: stationId } : {}),
      ...(debounced ? { search: debounced } : {}),
      per_page: 100,
    }),
    [debounced, stationId, status],
  );
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<KitchenOrder & Record<string, unknown>>(
    kitchenAPI.getOrders,
    params,
  );

  const reloadStats = useCallback(() => {
    void kitchenAPI.getStats().then((res) => setStats(extractData(res) as Record<string, unknown> | null));
  }, []);

  useEffect(() => {
    reloadStats();
    void kitchenStationsAPI.active().then((res) => {
      const list = extractArray<Record<string, unknown>>(res);
      setStations([{ label: 'كل المحطات', value: '' }, ...list.map((s) => ({ label: String(s.name), value: String(s.id) }))]);
    });
  }, [reloadStats]);

  // Web KDS polls every 5s while the display is active.
  useEffect(() => {
    if (!focused) return;
    const timer = setInterval(() => {
      void refresh();
      reloadStats();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [focused, refresh, reloadStats]);

  const runBulk = async () => {
    if (!bulkAction) return;
    const fromStatus = bulkAction === 'pending_to_preparing' ? 'pending' : 'preparing';
    const toStatus = bulkAction === 'pending_to_preparing' ? 'preparing' : 'ready';
    const ids = items
      .filter((order) => kitchenWorkflowStatus(order) === fromStatus)
      .map((order) => Number(order.id))
      .filter((id) => Number.isFinite(id) && id > 0);
    if (ids.length === 0) {
      toast.success('لا توجد طلبات مطابقة لهذا الإجراء الجماعي');
      setBulkAction(null);
      return;
    }
    setBulkBusy(true);
    try {
      await kitchenAPI.bulkUpdateStatus(ids, toStatus);
      toast.success(`تم تحديث ${ids.length} طلب`);
      setBulkAction(null);
      await refresh();
      reloadStats();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <ListScreenLayout
      title="شاشة المطبخ"
      subtitle="KDS — تحديث كل ٥ ثوانٍ"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم الفاتورة..."
      onRefresh={() => {
        void refresh();
        reloadStats();
      }}
      refreshing={refreshing}
      filters={
        <>
          <AppSelect label="الحالة" value={status || null} onChange={(v) => setStatus(v ?? '')} options={STATUS_COLUMNS.map((c) => ({ label: c.label, value: c.key }))} />
          {stations.length > 1 ? (
            <AppSelect label="المحطة" value={stationId || null} onChange={(v) => setStationId(v ?? '')} options={stations} />
          ) : null}
        </>
      }
      hero={{
        eyebrow: 'KDS',
        title: 'شاشة المطبخ',
        subtitle: 'تحديث تلقائي · إجراءات جماعية · محطات',
        stats: stats
          ? [
              { label: 'انتظار', value: numberText(stats.pending ?? 0) },
              { label: 'تحضير', value: numberText(stats.preparing ?? 0) },
              { label: 'جاهز', value: numberText(stats.ready ?? 0) },
            ]
          : [{ label: 'الطلبات', value: items.length }],
        actions: (
          <>
            <AppButton title="بدء الكل (انتظار)" variant="secondary" size="sm" onPress={() => setBulkAction('pending_to_preparing')} />
            <AppButton title="جاهز الكل (تحضير)" variant="secondary" size="sm" onPress={() => setBulkAction('preparing_to_ready')} />
            <AppButton title="محطات" variant="secondary" size="sm" onPress={() => navigation.navigate('KitchenStationsList')} />
            <AppButton title="طباعة" variant="secondary" size="sm" onPress={() => navigation.navigate('KitchenPrintJobs')} />
          </>
        ),
        compact: true,
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد طلبات مطبخ"
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <OperationalRow
            primary={item.invoice_number || `طلب ${item.id}`}
            secondary={`${dateText(item.created_at)} · ${item.order_type ?? '—'} · ${(item.dining_table as Record<string, unknown>)?.name ?? ''}`}
            meta={`${numberText(item.items?.length ?? 0)} صنف`}
            elapsed={item.is_overdue ? `متأخر ${numberText(item.wait_time ?? 0)} د` : `${numberText(item.wait_time ?? 0)} د`}
            statusLabel={String(item.kitchen_status ?? item.status ?? 'pending')}
            statusTone={item.is_overdue ? 'danger' : item.kitchen_status === 'ready' ? 'success' : 'warning'}
            onPress={() => navigation.navigate('KitchenOrder', { id: item.id })}
          />
        )}
      />
      <ConfirmDialog
        visible={bulkAction !== null}
        title="إجراء جماعي"
        message={
          bulkAction === 'pending_to_preparing'
            ? 'بدء تحضير كل طلبات الانتظار الظاهرة؟'
            : 'تعيين كل طلبات التحضير الظاهرة كجاهزة؟'
        }
        confirmLabel="تنفيذ"
        onConfirm={() => void runBulk()}
        onCancel={() => setBulkAction(null)}
        loading={bulkBusy}
      />
    </ListScreenLayout>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { kitchenAPI } from '@/api/kitchen';
import { kitchenStationsAPI } from '@/api/kitchenStations';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, AppSkeletonKitchenTickets, useToast } from '@/components/feedback';
import { AppButton, AppChip, AppSelect } from '@/components/ui';
import { OperationalRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { storageGet, storageSet } from '@/services/storage';
import { hapticSuccess } from '@/utils/haptics';
import type { KitchenOrder } from '@/types/api';
import { extractArray, extractData } from '@/utils/data';
import { dateText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';

const STATUS_COLUMNS = [
  { key: '', label: 'النشطة والجاهزة' },
  { key: 'pending', label: 'انتظار' },
  { key: 'preparing', label: 'تحضير' },
  { key: 'ready', label: 'جاهز' },
  { key: 'served', label: 'تم التقديم' },
];

const STATUS_AR: Record<string, string> = {
  pending: 'انتظار',
  preparing: 'قيد التحضير',
  ready: 'جاهز',
  served: 'تم التقديم',
};

const ORDER_TYPE_AR: Record<string, string> = {
  dine_in: 'صالة',
  takeaway: 'تيك أواي',
  delivery: 'توصيل',
};

export function KitchenScreen({ navigation }: { navigation: any }) {
  const isFocused = useIsFocused();
  const toast = useToast();
  const { can } = usePermissions();
  const canManageKitchen = can(['manage_kitchen', 'access_admin_routes']);
  const [status, setStatus] = useState('');
  const [stationId, setStationId] = useState('');
  const [query, setQuery] = useState('');
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const [stations, setStations] = useState<{ label: string; value: string }[]>([
    { label: 'كل المحطات', value: '' },
    { label: 'المحطة العامة', value: 'general' },
  ]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const seenPendingIdsRef = useRef<Set<number> | null>(null);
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

  const loadMeta = useCallback(async () => {
    try {
      const [statsRes, stRes] = await Promise.all([
        kitchenAPI.getStats(),
        kitchenStationsAPI.active(),
      ]);
      setStats(extractData(statsRes) as Record<string, unknown> | null);
      const list = extractArray<Record<string, unknown>>(stRes);
      setStations([
        { label: 'كل المحطات', value: '' },
        { label: 'المحطة العامة', value: 'general' },
        ...list.map((s) => ({ label: String(s.name), value: String(s.id) })),
      ]);
    } catch {
      /* non-fatal */
    }
  }, []);

  useEffect(() => {
    void storageGet<boolean>('madar.kds.alert_enabled')
      .then((val) => {
        if (typeof val === 'boolean') setSoundEnabled(val);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const pendingIds = items
      .filter((o) => String(o.kitchen_status ?? o.status ?? '') === 'pending')
      .map((o) => Number(o.id))
      .filter((id) => Number.isFinite(id) && id > 0);
    if (seenPendingIdsRef.current === null) {
      seenPendingIdsRef.current = new Set(pendingIds);
      return;
    }
    const freshCount = pendingIds.filter((id) => !seenPendingIdsRef.current!.has(id)).length;
    seenPendingIdsRef.current = new Set(pendingIds);
    if (freshCount > 0 && soundEnabled && isFocused) {
      void hapticSuccess();
      toast.show(`وصل ${numberText(freshCount)} طلب جديد إلى شاشة المطبخ`, 'info');
    }
  }, [isFocused, items, soundEnabled, toast]);

  useEffect(() => {
    if (!isFocused) return;
    void refresh();
    void loadMeta();
    const timer = setInterval(() => {
      void refresh();
      void loadMeta();
    }, 5000);
    return () => clearInterval(timer);
  }, [isFocused, loadMeta, refresh]);

  const toggleSoundAlert = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      void storageSet('madar.kds.alert_enabled', next).catch(() => {});
      return next;
    });
  };

  const bulkAdvance = async (fromStatus: string, toStatus: string) => {
    const ids = items
      .filter((o) => String(o.kitchen_status ?? o.status ?? '') === fromStatus)
      .map((o) => Number(o.id))
      .filter((id) => Number.isFinite(id) && id > 0);
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      await kitchenAPI.bulkUpdateStatus(ids, toStatus);
      toast.success('تم تحديث الطلبات');
      await Promise.all([refresh(), loadMeta()]);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <ListScreenLayout
      title="شاشة المطبخ"
      subtitle="KDS — تحديث الحالة والمحطات تلقائياً"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم الفاتورة..."
      onRefresh={() => {
        void loadMeta();
        return refresh();
      }}
      refreshing={refreshing}
      filters={
        <>
          <AppSelect
            label="الحالة"
            value={status || null}
            onChange={(v) => setStatus(v ?? '')}
            options={STATUS_COLUMNS.map((c) => ({ label: c.label, value: c.key }))}
          />
          <AppSelect
            label="المحطة"
            value={stationId || null}
            onChange={(v) => setStationId(v ?? '')}
            options={stations}
          />
          <AppChip
            label={soundEnabled ? 'تنبيه الطلبات: مفعل' : 'تنبيه الطلبات: صامت'}
            active={soundEnabled}
            onPress={toggleSoundAlert}
          />
          {canManageKitchen && status === 'pending' && items.length > 0 ? (
            <View style={{ paddingTop: 4 }}>
              <AppButton
                title="بدء تحضير الكل"
                size="sm"
                loading={bulkBusy}
                onPress={() => void bulkAdvance('pending', 'preparing')}
              />
            </View>
          ) : canManageKitchen && status === 'preparing' && items.length > 0 ? (
            <View style={{ paddingTop: 4 }}>
              <AppButton
                title="تجهيز الكل"
                size="sm"
                loading={bulkBusy}
                onPress={() => void bulkAdvance('preparing', 'ready')}
              />
            </View>
          ) : null}
        </>
      }
      hero={{
        eyebrow: 'KDS',
        title: 'شاشة المطبخ',
        subtitle: 'KDS — تحديث مباشر للحالات والمحطات',
        stats: stats
          ? [
              { label: 'انتظار', value: numberText(stats.pending ?? 0) },
              { label: 'تحضير', value: numberText(stats.preparing ?? 0) },
              { label: 'جاهز', value: numberText(stats.ready ?? 0) },
            ]
          : [{ label: 'الطلبات', value: items.length }],
        actions: (
          <>
            <AppButton title="محطات" variant="secondary" onPress={() => navigation.navigate('KitchenStationsList')} />
            <AppButton title="طابور الطباعة" variant="secondary" onPress={() => navigation.navigate('KitchenPrintJobs')} />
          </>
        ),
        compact: true,
      }}
    >
      {!canManageKitchen ? (
        <AppBanner tone="info" message="وضع القراءة فقط — تحديث حالات التحضير يتطلب صلاحية إدارة المطبخ." />
      ) : null}
      {loading && items.length === 0 ? (
        <AppSkeletonKitchenTickets count={4} />
      ) : (
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد طلبات مطبخ"
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => {
          const itemSt = String(item.kitchen_status ?? item.status ?? 'pending');
          const tableName = (item.dining_table as Record<string, unknown>)?.name;
          const itemsPreview = (item.items ?? [])
            .slice(0, 3)
            .map((line: Record<string, unknown>) => {
              const p = (line.product as Record<string, unknown>)?.name ?? 'صنف';
              const q = Number(line.quantity ?? 1);
              return `${numberText(q)}× ${p}`;
            })
            .join(' · ');
          const extraNote = item.kitchen_notes || item.notes ? ` · ملاحظة: ${item.kitchen_notes || item.notes}` : '';
          return (
            <OperationalRow
              primary={item.invoice_number || `طلب رقم ${item.id}`}
              secondary={`${dateText(item.created_at)} · ${ORDER_TYPE_AR[String(item.order_type ?? '')] ?? (item.order_type ?? '—')}${tableName ? ` · ${tableName}` : ''}`}
              meta={itemsPreview ? `${itemsPreview}${extraNote}` : `${numberText(item.items?.length ?? 0)} صنف`}
              elapsed={item.is_overdue ? `متأخر ${numberText(item.wait_time ?? 0)} د` : `${numberText(item.wait_time ?? 0)} د`}
              statusLabel={STATUS_AR[itemSt] ?? itemSt}
              statusTone={
                item.is_overdue
                  ? 'danger'
                  : itemSt === 'ready' || itemSt === 'served'
                    ? 'success'
                    : itemSt === 'preparing'
                      ? 'info'
                      : 'warning'
              }
              onPress={() => navigation.navigate('KitchenOrder', { id: item.id, initialOrder: item })}
            />
          );
        }}
      />
      )}
    </ListScreenLayout>
  );
}

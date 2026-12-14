import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { kitchenAPI } from '@/api/kitchen';
import { kitchenStationsAPI } from '@/api/kitchenStations';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { OperationalRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import type { KitchenOrder } from '@/types/api';
import { extractArray, extractData } from '@/utils/data';
import { dateText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { kitchenWorkflowStatus } from '@/utils/kitchenWorkflow';

function kdsOrderTypeLabel(type?: unknown): string {
  const s = String(type ?? '').toLowerCase();
  if (s === 'dine_in') return 'صالة';
  if (s === 'takeaway') return 'تيك أواي';
  if (s === 'delivery') return 'توصيل';
  return s || '—';
}

function kdsStatusLabel(status?: unknown): string {
  const s = String(status ?? '').toLowerCase();
  if (s === 'pending' || s === 'queued') return 'قيد الانتظار';
  if (s === 'preparing') return 'قيد التحضير';
  if (s === 'ready') return 'جاهز للتقديم';
  if (s === 'served' || s === 'completed') return 'تم التسليم';
  return s || 'قيد الانتظار';
}

const STATUS_COLUMNS = [
  { key: '', label: 'الكل (حي)' },
  { key: 'pending', label: 'انتظار' },
  { key: 'preparing', label: 'تحضير' },
  { key: 'ready', label: 'جاهز' },
  { key: 'served', label: 'مُقدَّم' },
];

const POLL_MS = 5000;

export function KitchenScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const isTabletKanban = width >= 900 && status === '';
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
      {isTabletKanban && !loading && !error && items.length > 0 ? (
        <View style={styles.kanbanRow}>
          {(
            [
              { key: 'pending', title: 'قيد الانتظار', accent: c.primary },
              { key: 'preparing', title: 'قيد التحضير', accent: c.warning },
              { key: 'ready', title: 'جاهز للتقديم', accent: c.success },
            ] as const
          ).map((col) => {
            const colOrders = items.filter((o) => kitchenWorkflowStatus(o) === col.key);
            return (
              <View key={col.key} style={[styles.kanbanCol, { backgroundColor: c.surface, borderColor: c.border }]}>
                <View style={[styles.kanbanColHead, { borderBottomColor: c.borderSubtle }]}>
                  <View style={[styles.kanbanDot, { backgroundColor: col.accent }]} />
                  <Text style={[styles.kanbanColTitle, { color: c.text }]}>{col.title}</Text>
                  <AppBadge label={numberText(colOrders.length)} tone={col.key === 'ready' ? 'success' : col.key === 'preparing' ? 'warning' : 'info'} />
                </View>
                <View style={styles.kanbanList}>
                  {colOrders.map((item) => (
                    <Pressable
                      key={String(item.id)}
                      onPress={() => navigation.navigate('KitchenOrder', { id: item.id })}
                      style={({ pressed }) => [
                        styles.kanbanCard,
                        {
                          backgroundColor: c.background,
                          borderColor: item.is_overdue ? c.danger : c.border,
                          opacity: pressed ? 0.9 : 1,
                        },
                      ]}
                    >
                      <View style={styles.kanbanCardTop}>
                        <Text style={[styles.kanbanOrderNo, { color: c.text }]}>
                          {item.invoice_number || `#${item.id}`}
                        </Text>
                        <AppBadge
                          label={item.is_overdue ? `متأخر ${numberText(Math.round(Number(item.wait_time ?? 0)))} د` : `${numberText(Math.round(Number(item.wait_time ?? 0)))} د`}
                          tone={item.is_overdue ? 'danger' : 'neutral'}
                        />
                      </View>
                      <Text style={{ ...textStart, fontSize: 12, color: c.textMuted }}>
                        {kdsOrderTypeLabel(item.order_type)}
                        {(item.dining_table as Record<string, unknown>)?.name ? ` · ${(item.dining_table as Record<string, unknown>)?.name}` : ''}
                        {` · ${numberText(item.items?.length ?? 0)} صنف`}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            );
          })}
        </View>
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
          renderItem={({ item }) => (
            <OperationalRow
              primary={item.invoice_number || `طلب ${item.id}`}
              secondary={`${dateText(item.created_at)} · ${kdsOrderTypeLabel(item.order_type)} · ${(item.dining_table as Record<string, unknown>)?.name ?? ''}`}
              meta={`${numberText(item.items?.length ?? 0)} صنف`}
              elapsed={item.is_overdue ? `متأخر ${numberText(Math.round(Number(item.wait_time ?? 0)))} د` : `${numberText(Math.round(Number(item.wait_time ?? 0)))} د`}
              statusLabel={kdsStatusLabel(item.kitchen_status ?? item.status)}
              statusTone={item.is_overdue ? 'danger' : item.kitchen_status === 'ready' ? 'success' : 'warning'}
              onPress={() => navigation.navigate('KitchenOrder', { id: item.id })}
            />
          )}
        />
      )}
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

const styles = StyleSheet.create({
  kanbanRow: {
    ...flexRow,
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  kanbanCol: {
    flex: 1,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  kanbanColHead: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderBottomWidth: 1,
  },
  kanbanDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  kanbanColTitle: {
    ...textStart,
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 14,
  },
  kanbanList: {
    padding: spacing.sm,
    gap: spacing.sm,
  },
  kanbanCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.xs,
  },
  kanbanCardTop: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  kanbanOrderNo: {
    fontFamily: fonts.bold,
    fontSize: 14,
  },
});

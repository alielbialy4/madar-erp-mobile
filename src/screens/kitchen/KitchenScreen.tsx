import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { kitchenAPI } from '@/api/kitchen';
import { kitchenStationsAPI } from '@/api/kitchenStations';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, AppSkeletonKitchenTickets, useToast } from '@/components/feedback';
import { AppBadge, AppButton, AppChip, AppIcon, AppSelect, AppText } from '@/components/ui';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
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
  const c = useColors();
  const { width } = useWindowDimensions();
  const kdsColumns = width >= 1220 ? 3 : width >= 820 ? 2 : 1;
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
  const [advancingId, setAdvancingId] = useState<number | null>(null);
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

  const advanceSingle = async (orderId: number, nextStatus: string) => {
    setAdvancingId(orderId);
    try {
      await kitchenAPI.updateStatus(orderId, nextStatus);
      void hapticSuccess();
      await Promise.all([refresh(), loadMeta()]);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setAdvancingId(null);
    }
  };

  return (
    <ListScreenLayout
      title="شاشة المطبخ"
      subtitle="KDS — تحديث الحالة والمحطات تلقائياً"
      noHeader
      commandsInlineOnPhone
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم الفاتورة أو الطاولة..."
      onRefresh={() => {
        void loadMeta();
        return refresh();
      }}
      refreshing={refreshing}
      filters={
        <View style={kdsStyles.filterRow}>
          <View style={kdsStyles.statusChipsRow}>
            {STATUS_COLUMNS.map((col) => (
              <AppChip
                key={col.key || 'active-all'}
                label={col.label}
                active={status === col.key}
                onPress={() => setStatus(col.key)}
              />
            ))}
          </View>
          {stations.length > 2 ? (
            <View style={kdsStyles.stationField}>
              <AppSelect
                value={stationId || null}
                onChange={(v) => setStationId(v ?? '')}
                options={stations}
              />
            </View>
          ) : null}
          <View style={kdsStyles.filterActions}>
            <AppChip
              label={soundEnabled ? 'التنبيه: مفعل' : 'التنبيه: صامت'}
              active={soundEnabled}
              onPress={toggleSoundAlert}
            />
            {canManageKitchen && status === 'pending' && items.length > 0 ? (
              <AppButton
                title="بدء تحضير الكل"
                size="sm"
                loading={bulkBusy}
                onPress={() => void bulkAdvance('pending', 'preparing')}
              />
            ) : canManageKitchen && status === 'preparing' && items.length > 0 ? (
              <AppButton
                title="تجهيز الكل"
                size="sm"
                loading={bulkBusy}
                onPress={() => void bulkAdvance('preparing', 'ready')}
              />
            ) : null}
          </View>
        </View>
      }
      hero={{
        eyebrow: 'KDS',
        title: 'شاشة المطبخ',
        subtitle: 'متابعة التذاكر الحية وتحديث مراحل التحضير حسب المحطة',
        stats: stats
          ? [
              { label: 'في الانتظار', value: numberText(stats.pending ?? 0), tone: 'warning' as const },
              { label: 'قيد التحضير', value: numberText(stats.preparing ?? 0), tone: 'default' as const },
              { label: 'جاهز للتقديم', value: numberText(stats.ready ?? 0), tone: 'success' as const },
            ]
          : [{ label: 'التذاكر النشطة', value: items.length }],
        actions: (
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
            <AppButton
              title="محطات المطبخ"
              size="sm"
              variant="secondary"
              leftIcon="grid-view"
              onPress={() => navigation.navigate('KitchenStationsList')}
            />
            <AppButton
              title="طابور الطباعة"
              size="sm"
              variant="secondary"
              leftIcon="print"
              onPress={() => navigation.navigate('KitchenPrintJobs')}
            />
          </View>
        ),
        compact: true,
      }}
    >
      {!canManageKitchen ? (
        <AppBanner tone="info" message="وضع القراءة فقط — تحديث حالات التحضير يتطلب صلاحية إدارة المطبخ." />
      ) : null}
      {loading && items.length === 0 ? (
        <AppSkeletonKitchenTickets count={6} />
      ) : (
      <ResourceList
        key={`kds-cols-${kdsColumns}`}
        numColumns={kdsColumns}
        columnWrapperStyle={kdsColumns > 1 ? { gap: spacing.md } : undefined}
        itemGap={spacing.md}
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد طلبات مطبخ نشطة"
        emptyMessage="ستظهر تذاكر الطلبات الجديدة هنا فور إرسالها من نقطة البيع أو شاشة النادل."
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => {
          const itemSt = String(item.kitchen_status ?? item.status ?? 'pending');
          const tableName = (item.dining_table as Record<string, unknown>)?.name;
          const rawWait = Number(
            item.wait_time ??
              (item.created_at ? (Date.now() - new Date(String(item.created_at)).getTime()) / 60000 : 0),
          );
          const waitMins = Number.isFinite(rawWait) ? Math.max(0, Math.round(rawWait)) : 0;
          const waitDisplay =
            waitMins >= 60
              ? `${numberText(Math.floor(waitMins / 60))}س ${numberText(waitMins % 60)}د`
              : `${numberText(waitMins)} د`;
          const isOverdue = Boolean(item.is_overdue || (itemSt !== 'ready' && itemSt !== 'served' && waitMins >= 20));
          const statusTone = isOverdue
            ? 'danger'
            : itemSt === 'ready' || itemSt === 'served'
              ? 'success'
              : itemSt === 'preparing'
                ? 'info'
                : 'warning';
          const headTint =
            statusTone === 'danger'
              ? c.softDanger
              : statusTone === 'success'
                ? c.softSuccess
                : statusTone === 'info'
                  ? c.softInfo
                  : c.softWarning;
          const nextAction =
            itemSt === 'pending'
              ? { label: 'بدء التحضير', to: 'preparing', variant: 'primary' as const }
              : itemSt === 'preparing'
                ? { label: 'جاهز للتقديم', to: 'ready', variant: 'success' as const }
                : itemSt === 'ready'
                  ? { label: 'تم التقديم', to: 'served', variant: 'secondary' as const }
                  : null;
          const orderLines = Array.isArray(item.items) ? (item.items as Record<string, unknown>[]) : [];
          const noteText = String(item.kitchen_notes ?? item.notes ?? '').trim();
          const rawCode = item.invoice_number ? String(item.invoice_number) : '';
          const titleDisplay = rawCode ? `\u2066${rawCode}\u2069` : `طلب \u2066\u200E#${item.id}\u2069`;

          return (
            <View
              style={[
                kdsStyles.ticketCard,
                {
                  flex: 1,
                  backgroundColor: c.surface,
                  borderColor: isOverdue ? c.softDangerBorder : c.borderSubtle,
                  borderTopColor:
                    statusTone === 'danger'
                      ? c.danger
                      : statusTone === 'success'
                        ? c.success
                        : statusTone === 'info'
                          ? c.info
                          : c.warning,
                },
                elevation(c, 'sm'),
              ]}
            >
              <Pressable
                onPress={() => navigation.navigate('KitchenOrder', { id: item.id, initialOrder: item })}
                style={[kdsStyles.ticketHead, { backgroundColor: headTint }]}
                accessibilityRole="button"
              >
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <AppText style={[kdsStyles.ticketTitle, { color: c.text }]} numberOfLines={1}>
                    {titleDisplay}
                  </AppText>
                  <AppText style={[kdsStyles.ticketMeta, { color: c.textMuted }]} numberOfLines={1}>
                    {`${ORDER_TYPE_AR[String(item.order_type ?? '')] ?? (item.order_type ?? '—')}${tableName ? ` · ${String(tableName)}` : ''} · ${dateText(item.created_at)}`}
                  </AppText>
                </View>
                <View style={kdsStyles.badgesCluster}>
                  <View
                    style={[
                      kdsStyles.timerPill,
                      {
                        backgroundColor: c.surface,
                        borderColor: isOverdue ? c.softDangerBorder : c.borderSubtle,
                      },
                    ]}
                  >
                    <AppIcon name="schedule" size={13} color={isOverdue ? c.danger : c.textMuted} />
                    <AppText
                      numeric
                      translate={false}
                      style={[kdsStyles.timerText, { color: isOverdue ? c.danger : c.text }]}
                    >
                      {waitDisplay}
                    </AppText>
                  </View>
                  <AppBadge label={STATUS_AR[itemSt] ?? itemSt} tone={statusTone} dot />
                </View>
              </Pressable>

              <View style={[kdsStyles.linesBox, { borderTopColor: c.borderSubtle }]}>
                {orderLines.length === 0 ? (
                  <AppText style={[kdsStyles.ticketMeta, { color: c.textMuted }]}>اضغط لعرض الأصناف</AppText>
                ) : (
                  orderLines.slice(0, 5).map((line, lIdx) => {
                    const pName = String((line.product as Record<string, unknown>)?.name ?? 'صنف');
                    const qty = Number(line.quantity ?? 1);
                    const lineNote = String(line.notes ?? '').trim();
                    return (
                      <View key={`kds-l-${String(line.id ?? lIdx)}`} style={kdsStyles.lineRow}>
                        <View style={[kdsStyles.qtyBadge, { backgroundColor: c.primarySoftMuted }]}>
                          <AppText numeric translate={false} style={[kdsStyles.qtyText, { color: c.accent }]}>
                            {`\u2066${numberText(qty)}×\u2069`}
                          </AppText>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <AppText style={[kdsStyles.lineName, { color: c.text }]} numberOfLines={1}>
                            {pName}
                          </AppText>
                          {lineNote ? (
                            <AppText style={[kdsStyles.lineNote, { color: c.warning }]} numberOfLines={1}>
                              {lineNote}
                            </AppText>
                          ) : null}
                        </View>
                      </View>
                    );
                  })
                )}
                {orderLines.length > 5 ? (
                  <AppText style={[kdsStyles.ticketMeta, { color: c.accent }]}>
                    {`+${numberText(orderLines.length - 5)} أصناف إضافية`}
                  </AppText>
                ) : null}
                {noteText ? (
                  <View style={[kdsStyles.orderNoteBanner, { backgroundColor: c.softWarning, borderColor: c.softWarningBorder }]}>
                    <AppText style={[kdsStyles.lineNote, { color: c.warning }]} numberOfLines={2}>
                      {`ملاحظة: ${noteText}`}
                    </AppText>
                  </View>
                ) : null}
              </View>

              <View style={[kdsStyles.ticketFooter, { borderTopColor: c.borderSubtle }]}>
                <AppButton
                  title="التفاصيل"
                  size="sm"
                  variant="secondary"
                  onPress={() => navigation.navigate('KitchenOrder', { id: item.id, initialOrder: item })}
                  style={!nextAction || !canManageKitchen ? { flex: 1 } : undefined}
                />
                {canManageKitchen && nextAction ? (
                  <AppButton
                    title={nextAction.label}
                    size="sm"
                    variant={nextAction.variant}
                    loading={advancingId === Number(item.id)}
                    onPress={() => void advanceSingle(Number(item.id), nextAction.to)}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>
            </View>
          );
        }}
      />
      )}
    </ListScreenLayout>
  );
}

const kdsStyles = StyleSheet.create({
  filterRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusChipsRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  stationField: {
    minWidth: 165,
  },
  filterActions: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  ticketCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderTopWidth: 4,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  ticketHead: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  ticketTitle: {
    ...textStart,
    fontFamily: fonts.extraBold,
    fontSize: typography.body,
  },
  ticketMeta: {
    ...textStart,
    fontFamily: fonts.regular,
    fontSize: typography.tiny,
  },
  badgesCluster: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  timerPill: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  timerText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },
  linesBox: {
    flex: 1,
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.xs + 2,
  },
  lineRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  qtyBadge: {
    minWidth: 30,
    height: 26,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontFamily: fonts.extraBold,
    fontSize: 12,
  },
  lineName: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.small,
  },
  lineNote: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.tiny,
  },
  orderNoteBanner: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    borderWidth: 1,
    marginTop: 2,
  },
  ticketFooter: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});

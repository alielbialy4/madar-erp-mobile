import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { orderingAPI, type StaffOrderingRequest } from '@/api/ordering';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppInput, AppSegmentedControl, AppTabs } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { EntityRow, FinancialRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { useTu } from '@/i18n/useTu';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';

const STATUS_OPTS = ['all', 'submitted', 'seen', 'accepted', 'rejected', 'expired'] as const;
const CHANNEL_OPTS = ['all', 'dine_in', 'pickup', 'delivery'] as const;

function requestTone(status: string): 'default' | 'info' | 'warning' | 'danger' | 'success' {
  if (status === 'accepted') return 'success';
  if (status === 'rejected' || status === 'cancelled' || status === 'expired') return 'danger';
  if (status === 'seen') return 'info';
  if (status === 'submitted') return 'warning';
  return 'default';
}

export function OrderingIncomingScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const tx = useTu();
  const toast = useToast();
  const { can } = usePermissions();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const canManage = can(['manage_ordering', 'process_sales', 'manage_dining']);

  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_OPTS)[number]>('all');
  const [channelFilter, setChannelFilter] = useState<(typeof CHANNEL_OPTS)[number]>('all');
  const [rows, setRows] = useState<StaffOrderingRequest[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<StaffOrderingRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [priceDecreaseConfirm, setPriceDecreaseConfirm] = useState<{ row: StaffOrderingRequest; freshTotal: number } | null>(null);

  const load = useCallback(async (opts?: { refresh?: boolean; cursor?: string | null }) => {
    if (opts?.cursor) setLoadingMore(true);
    else if (opts?.refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const page = await orderingAPI.listRequests({
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
        ...(channelFilter !== 'all' ? { channel: channelFilter } : {}),
        ...(opts?.cursor ? { cursor: opts.cursor } : {}),
      });
      setRows((prev) => (opts?.cursor ? [...prev, ...page.data] : page.data));
      setNextCursor(page.meta.next_cursor);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [statusFilter, channelFilter]);

  useEffect(() => {
    void load();
  }, [load, activeBranch?.id]);

  const updateRowState = (updated: StaffOrderingRequest) => {
    setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setSelected(updated);
  };

  const runSimpleAction = async (fn: () => Promise<StaffOrderingRequest>, successMsg: string) => {
    if (!canManage) return;
    setBusy(true);
    try {
      const updated = await fn();
      updateRowState(updated);
      toast.success(tx(successMsg));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (
    row: StaffOrderingRequest,
    options?: { expected?: number; acknowledgePriceDecrease?: boolean },
  ) => {
    if (!canManage) return;
    setBusy(true);
    try {
      const res = await orderingAPI.accept(row.id, options?.expected ?? row.quoted_total, options);
      updateRowState(res.request);
      setPriceDecreaseConfirm(null);
      if (res.warning || !res.kitchen_dispatched) {
        toast.success(tx(`تم قبول الطلب #${res.sale_id} (المطبخ بانتظار الإرسال)`));
      } else {
        toast.success(tx(`تم قبول الطلب #${res.sale_id} وإرساله للمطبخ`));
      }
    } catch (err: any) {
      const data = err?.response?.data;
      const code = data?.code;
      const freshTotal = Number(data?.data?.quoted_total);
      if (code === 'stale_quote_decrease' && Number.isFinite(freshTotal)) {
        setPriceDecreaseConfirm({ row, freshTotal });
      } else {
        toast.error(normalizeApiError(err).message);
      }
      void load({ refresh: true });
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!selected || !canManage) return;
    setBusy(true);
    try {
      const updated = await orderingAPI.reject(selected.id, rejectReason.trim() || undefined);
      updateRowState(updated);
      setRejectOpen(false);
      setRejectReason('');
      toast.success(tx('تم رفض الطلب'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const channelLabel = (ch?: string) => {
    if (ch === 'pickup') return tx('استلام');
    if (ch === 'delivery') return tx('توصيل');
    return tx('صالة');
  };

  return (
    <ListScreenLayout
      title={tx('طلبات QR والطلب المباشر')}
      subtitle={activeBranch?.name ?? tx('الفرع')}
      onBack={navigation.goBack}
      onRefresh={() => void load({ refresh: true })}
      refreshing={refreshing}
      hero={{
        eyebrow: tx('الطلب الذاتي'),
        title: tx('الطلبات الواردة'),
        subtitle: activeBranch?.name ?? tx('متابعة طلبات الطاولات والاستلام والتوصيل'),
        compact: true,
        stats: [{ label: tx('الطلبات'), value: rows.length }],
        actions: can('manage_ordering') ? (
          <AppButton title={tx('إعدادات QR')} variant="secondary" onPress={() => navigation.navigate('OrderingSettings')} />
        ) : undefined,
      }}
      filters={(
        <View style={{ width: '100%', gap: spacing.sm }}>
          <AppSegmentedControl
            value={channelFilter}
            onChange={(v) => setChannelFilter(v as (typeof CHANNEL_OPTS)[number])}
            options={[
              { value: 'all', label: tx('الكل') },
              { value: 'dine_in', label: tx('طاولة') },
              { value: 'pickup', label: tx('استلام') },
              { value: 'delivery', label: tx('توصيل') },
            ]}
          />
          <AppTabs
            activeKey={statusFilter}
            onChange={(v) => setStatusFilter(v as (typeof STATUS_OPTS)[number])}
            tabs={[
              { key: 'all', label: tx('الكل') },
              { key: 'submitted', label: tx('جديد') },
              { key: 'seen', label: tx('شوهد') },
              { key: 'accepted', label: tx('مقبول') },
              { key: 'rejected', label: tx('مرفوض') },
              { key: 'expired', label: tx('منتهي') },
            ]}
          />
        </View>
      )}
    >
      {loading && rows.length === 0 ? <AppLoadingState /> : null}
      {error && rows.length === 0 ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
      {!loading && !error && rows.length === 0 ? (
        <AppEmptyState title={tx('لا توجد طلبات واردة')} message={tx('ستظهر طلبات العملاء هنا عند إرسالها.')} />
      ) : null}

      <ScrollView contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xl }}>
        <MadarSurface padded={false}>
          {rows.map((row, idx) => {
            const tableInfo = row.table?.number || row.table?.name
              ? `${tx('طاولة')} ${row.table.number ?? row.table.name}`
              : channelLabel(row.channel);
            const metaParts = [
              tableInfo,
              row.customer_name || row.customer_phone || undefined,
              `${row.items?.length ?? 0} ${tx('صنف')}`,
              money(row.quoted_total),
            ].filter(Boolean);
            return (
              <EntityRow
                key={row.id}
                primary={`#${row.public_id} · ${channelLabel(row.channel)}`}
                secondary={metaParts.join(' · ')}
                meta={row.fulfillment_status ? `${tx('التجهيز')}: ${row.fulfillment_status}` : undefined}
                badgeLabel={row.status}
                badgeTone={requestTone(row.status)}
                onPress={() => setSelected(row)}
                showDivider={idx < rows.length - 1}
              />
            );
          })}
        </MadarSurface>
        {nextCursor ? (
          <AppButton
            title={tx('تحميل المزيد')}
            variant="secondary"
            loading={loadingMore}
            onPress={() => void load({ cursor: nextCursor })}
          />
        ) : null}
      </ScrollView>

      <AppBottomSheet
        visible={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          setRejectOpen(false);
        }}
        title={selected ? `${tx('طلب')} #${selected.public_id}` : ''}
        size="form"
      >
        {selected ? (
          <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              <AppBadge label={selected.status} tone={requestTone(selected.status)} />
              <AppBadge label={channelLabel(selected.channel)} tone="info" />
              {selected.fulfillment_status ? <AppBadge label={selected.fulfillment_status} tone="warning" /> : null}
              {selected.sale_id ? <AppBadge label={`Sale #${selected.sale_id}`} tone="success" /> : null}
            </View>

            <MadarSection title={tx('بيانات العميل والطلب')}>
              <MadarSurface style={{ gap: spacing.xs }}>
                {selected.table ? (
                  <Text style={{ ...textStart, color: c.text }}>
                    {tx('الطاولة')}: {selected.table.number ?? selected.table.name ?? '—'}
                  </Text>
                ) : null}
                {selected.customer_name ? <Text style={{ ...textStart, color: c.text }}>{tx('العميل')}: {selected.customer_name}</Text> : null}
                {selected.customer_phone ? <Text style={{ ...textStart, color: c.textMuted }}>{tx('الهاتف')}: {selected.customer_phone}</Text> : null}
                {selected.delivery_address ? <Text style={{ ...textStart, color: c.textMuted }}>{tx('العنوان')}: {selected.delivery_address}</Text> : null}
                {selected.customer_notes ? <Text style={{ ...textStart, color: c.warning }}>{tx('ملاحظات')}: {selected.customer_notes}</Text> : null}
                {selected.reject_reason ? <Text style={{ ...textStart, color: c.danger }}>{tx('سبب الرفض')}: {selected.reject_reason}</Text> : null}
              </MadarSurface>
            </MadarSection>

            <MadarSection title={tx('الأصناف')}>
              <MadarSurface padded={false}>
                {(selected.items ?? []).map((item, i) => (
                  <EntityRow
                    key={`${item.product_name}-${i}`}
                    primary={`${item.quantity} × ${item.product_name}`}
                    secondary={item.notes ?? undefined}
                    meta={money(item.line_total)}
                    showDivider={i < selected.items.length - 1}
                  />
                ))}
              </MadarSurface>
            </MadarSection>

            <MadarSurface padded={false}>
              <FinancialRow primary={tx('المجموع الفرعي')} amount={selected.quoted_subtotal} showDivider />
              {selected.quoted_tax ? <FinancialRow primary={tx('الضريبة')} amount={selected.quoted_tax} showDivider /> : null}
              {selected.quoted_service_charge ? <FinancialRow primary={tx('رسوم الخدمة')} amount={selected.quoted_service_charge} showDivider /> : null}
              {selected.quoted_delivery_fee ? <FinancialRow primary={tx('رسوم التوصيل')} amount={selected.quoted_delivery_fee} showDivider /> : null}
              <FinancialRow primary={tx('الإجمالي')} amount={selected.quoted_total} amountTone="positive" showDivider={false} />
            </MadarSurface>

            {canManage ? (
              <View style={{ gap: spacing.sm }}>
                {selected.status === 'submitted' ? (
                  <AppButton
                    title={tx('تمت المشاهدة')}
                    variant="secondary"
                    loading={busy}
                    onPress={() => void runSimpleAction(() => orderingAPI.markSeen(selected.id), 'تم تعليم الطلب كمشاهد')}
                  />
                ) : null}

                {selected.status === 'submitted' || selected.status === 'seen' ? (
                  <View style={{ ...flexRow, gap: spacing.sm }}>
                    <AppButton
                      title={tx('قبول الطلب')}
                      loading={busy}
                      style={{ flex: 1 }}
                      onPress={() => void handleAccept(selected)}
                    />
                    <AppButton
                      title={tx('رفض')}
                      variant="danger"
                      disabled={busy}
                      style={{ flex: 1 }}
                      onPress={() => setRejectOpen(true)}
                    />
                  </View>
                ) : null}

                {selected.status === 'accepted' ? (
                  <View style={{ gap: spacing.xs }}>
                    <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.textMuted }}>
                      {tx('تحديث حالة التنفيذ')}
                    </Text>
                    <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                      <AppButton
                        title={tx('قيد التحضير')}
                        variant="secondary"
                        disabled={busy}
                        onPress={() => void runSimpleAction(() => orderingAPI.markPreparing(selected.id), 'تم التحديث إلى قيد التحضير')}
                      />
                      <AppButton
                        title={tx('جاهز')}
                        variant="secondary"
                        disabled={busy}
                        onPress={() => void runSimpleAction(() => orderingAPI.markReady(selected.id), 'تم التحديث إلى جاهز')}
                      />
                      {selected.channel === 'delivery' ? (
                        <>
                          <AppButton
                            title={tx('خرج للتوصيل')}
                            variant="outline"
                            disabled={busy}
                            onPress={() => void runSimpleAction(() => orderingAPI.markOutForDelivery(selected.id), 'تم تحديث حالة التوصيل')}
                          />
                          <AppButton
                            title={tx('مزامنة التوصيل')}
                            variant="ghost"
                            disabled={busy}
                            onPress={() => void runSimpleAction(() => orderingAPI.syncDelivery(selected.id), 'تمت مزامنة حالة التوصيل')}
                          />
                        </>
                      ) : selected.channel === 'pickup' ? (
                        <AppButton
                          title={tx('تم الاستلام')}
                          variant="outline"
                          disabled={busy}
                          onPress={() => void runSimpleAction(() => orderingAPI.markCollected(selected.id), 'تم تأكيد استلام الطلب')}
                        />
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        ) : null}
      </AppBottomSheet>

      <AppBottomSheet
        visible={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title={tx('رفض الطلب')}
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label={tx('سبب الرفض (اختياري)')}
            value={rejectReason}
            onChangeText={setRejectReason}
            placeholder={tx('مثال: صنف غير متوفر حاليًا')}
          />
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title={tx('إلغاء')} variant="outline" style={{ flex: 1 }} onPress={() => setRejectOpen(false)} />
            <AppButton title={tx('تأكيد الرفض')} variant="danger" loading={busy} style={{ flex: 1 }} onPress={() => void handleReject()} />
          </View>
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={Boolean(priceDecreaseConfirm)}
        title={tx('انخفض إجمالي الطلب')}
        message={
          priceDecreaseConfirm
            ? `${tx('السعر المحدث')}: ${money(priceDecreaseConfirm.freshTotal)}. ${tx('هل تريد قبول الطلب بالسعر الجديد؟')}`
            : ''
        }
        confirmLabel={tx('قبول بالسعر الجديد')}
        loading={busy}
        onConfirm={() => {
          if (priceDecreaseConfirm) {
            void handleAccept(priceDecreaseConfirm.row, {
              expected: priceDecreaseConfirm.freshTotal,
              acknowledgePriceDecrease: true,
            });
          }
        }}
        onCancel={() => setPriceDecreaseConfirm(null)}
      />
    </ListScreenLayout>
  );
}

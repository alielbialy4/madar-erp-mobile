import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { orderingAPI, type StaffOrderingRequest } from '@/api/ordering';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppInput } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { EntityRow, FinancialRow, MadarSection, MadarSurface } from '@/components/madar';
import {
  AppBanner,
  AppEmptyState,
  AppErrorState,
  AppLoadingState,
  ConfirmDialog,
  useToast,
} from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasFeature } from '@/utils/permissions';
import { useTu } from '@/i18n/useTu';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money } from '@/utils/format';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { radius, spacing } from '@/constants/spacing';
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
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const tx = useTu();
  const toast = useToast();
  const isFocused = useIsFocused();
  const { can } = usePermissions();
  const user = useAuthStore((s) => s.user);
  const qrFeatureAllowed = hasFeature(user, 'qr_table_ordering');
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const canManage = can(['manage_ordering', 'process_sales', 'manage_dining']) && qrFeatureAllowed;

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
  const [sessionRequiredMsg, setSessionRequiredMsg] = useState<string | null>(null);
  const [staleIncreaseTotal, setStaleIncreaseTotal] = useState<number | null>(null);
  const [driverRequiredSaleId, setDriverRequiredSaleId] = useState<number | null>(null);
  const [priceDecreaseConfirm, setPriceDecreaseConfirm] = useState<{
    row: StaffOrderingRequest;
    freshTotal: number;
  } | null>(null);
  const listGenerationRef = useRef(0);

  const statusLabel = (st?: string | null) => {
    switch (st) {
      case 'submitted':
        return tx('جديد');
      case 'seen':
        return tx('شوهد');
      case 'accepted':
        return tx('مقبول');
      case 'rejected':
        return tx('مرفوض');
      case 'cancelled':
        return tx('ملغي');
      case 'expired':
        return tx('منتهي');
      default:
        return st || '—';
    }
  };

  const fulfillmentLabel = (st?: string | null) => {
    switch (st) {
      case 'preparing':
        return tx('قيد التحضير');
      case 'ready':
        return tx('جاهز');
      case 'collected':
        return tx('تم الاستلام');
      case 'out_for_delivery':
        return tx('خرج للتوصيل');
      case 'delivered':
        return tx('تم التوصيل');
      default:
        return st || '';
    }
  };

  const load = useCallback(
    async (opts?: { refresh?: boolean; silent?: boolean; cursor?: string | null }) => {
      const gen = opts?.cursor ? listGenerationRef.current : (listGenerationRef.current += 1);
      if (opts?.cursor) setLoadingMore(true);
      else if (opts?.refresh) setRefreshing(true);
      else if (!opts?.silent) setLoading(true);
      if (!opts?.silent) setError(null);
      try {
        const page = await orderingAPI.listRequests({
          ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
          ...(channelFilter !== 'all' ? { channel: channelFilter } : {}),
          ...(opts?.cursor ? { cursor: opts.cursor } : {}),
        });
        if (gen !== listGenerationRef.current) return;
        setRows((prev) => {
          if (opts?.cursor) return [...prev, ...page.data];
          if (opts?.silent) {
            const merged = new Map(prev.map((row) => [row.id, row]));
            page.data.forEach((row) => merged.set(row.id, row));
            return Array.from(merged.values())
              .filter(
                (row) =>
                  (statusFilter === 'all' || row.status === statusFilter) &&
                  (channelFilter === 'all' || (row.channel || 'dine_in') === channelFilter),
              )
              .sort(
                (a, b) =>
                  (b.created_at || '').localeCompare(a.created_at || '') || b.id.localeCompare(a.id),
              );
          }
          return page.data;
        });
        if (!opts?.silent) setNextCursor(page.meta.next_cursor);
        setSelected((prev) => {
          if (!prev) return null;
          return page.data.find((r) => r.id === prev.id) ?? prev;
        });
      } catch (err) {
        if (gen === listGenerationRef.current && !opts?.silent) {
          setError(normalizeApiError(err).message);
        }
      } finally {
        if (gen === listGenerationRef.current) {
          if (!opts?.silent) setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [statusFilter, channelFilter],
  );

  useEffect(() => {
    void load();
  }, [load, activeBranch?.id]);

  useEffect(() => {
    if (!isFocused) return;
    const timer = setInterval(() => {
      void load({ silent: true });
    }, 8000);
    return () => clearInterval(timer);
  }, [isFocused, load]);

  const updateRowState = (updated: StaffOrderingRequest) => {
    setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setSelected(updated);
  };

  const runSimpleAction = async (fn: () => Promise<StaffOrderingRequest>, successMsg: string) => {
    if (!canManage) return;
    setBusy(true);
    setDriverRequiredSaleId(null);
    try {
      const updated = await fn();
      updateRowState(updated);
      toast.success(tx(successMsg));
    } catch (err: any) {
      const code = err?.response?.data?.code ?? err?.response?.data?.error_code;
      if (code === 'delivery_driver_required') {
        const msg = tx('يلزم تعيين سائق توصيل للطلب أولاً قبل تحويله إلى خرج للتوصيل.');
        setDriverRequiredSaleId(selected?.sale_id ?? null);
        toast.error(msg);
      } else {
        toast.error(normalizeApiError(err).message);
      }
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
      setStaleIncreaseTotal(null);
      setSessionRequiredMsg(null);
      if (
        res.warning === 'accepted_kitchen_pending' ||
        res.warning === 'accepted_kitchen_uncertain' ||
        !res.kitchen_dispatched
      ) {
        toast.success(tx(`تم قبول الطلب #${res.sale_id} (المطبخ بانتظار الإرسال)`));
      } else {
        toast.success(tx(`تم قبول الطلب #${res.sale_id} وإرساله للمطبخ`));
      }
    } catch (err: any) {
      const data = err?.response?.data;
      const code = data?.code;
      const freshTotal = Number(data?.data?.quoted_total);
      if (code === 'register_session_required' || code === 'shift_required') {
        const msg =
          code === 'register_session_required'
            ? tx('يلزم فتح جلسة كاشير نشطة في نقطة البيع قبل قبول الطلبات.')
            : tx('يلزم فتح وردية نشطة في نقطة البيع قبل قبول الطلبات.');
        setSessionRequiredMsg(msg);
        toast.error(msg);
      } else if (code === 'table_register_session_mismatch') {
        const msg = tx('هذه الطاولة مرتبطة بجلسة كاشير أخرى. راجع نقطة البيع.');
        setSessionRequiredMsg(msg);
        toast.error(msg);
      } else if (code === 'stale_quote_requires_guest_resubmit') {
        setStaleIncreaseTotal(Number.isFinite(freshTotal) ? freshTotal : 0);
        setPriceDecreaseConfirm(null);
        toast.error(tx('ارتفع سعر الأصناف بعد إرسال الطلب؛ يلزم رفض الطلب ليُعيد العميل إرساله بالسعر الجديد.'));
      } else if (code === 'stale_quote_decrease' && Number.isFinite(freshTotal)) {
        setStaleIncreaseTotal(null);
        setPriceDecreaseConfirm({ row, freshTotal });
      } else if (code === 'unavailable_items') {
        toast.error(tx('توجد أصناف غير متوفرة حالياً في هذا الطلب.'));
      } else {
        toast.error(normalizeApiError(err).message);
      }
      void load({ silent: true });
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
      setStaleIncreaseTotal(null);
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

  const heroStats = useMemo(() => {
    let pendingNew = 0;
    let accepted = 0;
    for (const r of rows) {
      if (r.status === 'submitted' || r.status === 'seen') pendingNew += 1;
      if (r.status === 'accepted') accepted += 1;
    }
    return [
      { label: tx('إجمالي الطلبات'), value: rows.length },
      { label: tx('جديدة وبانتظار القبول'), value: pendingNew, tone: pendingNew > 0 ? ('warning' as const) : ('default' as const) },
      { label: tx('مقبولة'), value: accepted, tone: 'success' as const },
    ];
  }, [rows, tx]);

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
        stats: heroStats,
        actions: can('manage_ordering') ? (
          <AppButton
            title={tx('إعدادات الطلب الذاتي ورموز QR')}
            variant="secondary"
            size="sm"
            leftIcon="qr-code-2"
            onPress={() => navigation.navigate('OrderingSettings')}
          />
        ) : undefined,
      }}
      filters={
        <View style={{ width: '100%', gap: spacing.sm }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
              <Text style={{ fontSize: typography.tiny, fontFamily: fonts.bold, color: c.textMuted }}>
                {tx('القناة:')}
              </Text>
              {[
                { value: 'all', label: tx('الكل') },
                { value: 'dine_in', label: tx('طاولة') },
                { value: 'pickup', label: tx('استلام') },
                { value: 'delivery', label: tx('توصيل') },
              ].map((opt) => (
                <AppChip
                  key={`ch-${opt.value}`}
                  label={opt.label}
                  active={channelFilter === opt.value}
                  onPress={() => setChannelFilter(opt.value as (typeof CHANNEL_OPTS)[number])}
                />
              ))}
            </View>

            <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
              <Text style={{ fontSize: typography.tiny, fontFamily: fonts.bold, color: c.textMuted }}>
                {tx('الحالة:')}
              </Text>
              {[
                { key: 'all', label: tx('الكل') },
                { key: 'submitted', label: tx('جديد') },
                { key: 'seen', label: tx('شوهد') },
                { key: 'accepted', label: tx('مقبول') },
                { key: 'rejected', label: tx('مرفوض') },
                { key: 'expired', label: tx('منتهي') },
              ].map((tab) => (
                <AppChip
                  key={`st-${tab.key}`}
                  label={tab.label}
                  active={statusFilter === tab.key}
                  onPress={() => setStatusFilter(tab.key as (typeof STATUS_OPTS)[number])}
                />
              ))}
            </View>
          </View>
        </View>
      }
    >
      <ScrollView
        contentContainerStyle={{
          width: '100%',
          maxWidth: 1280,
          alignSelf: 'center',
          paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
          gap: spacing.sm,
          paddingBottom: spacing.xl,
        }}
      >
        {loading && rows.length === 0 ? <AppLoadingState /> : null}
        {error && rows.length === 0 ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
        {!loading && !error && rows.length === 0 ? (
          <View
            style={{
              backgroundColor: c.surface,
              borderRadius: radius.card,
              borderWidth: 1,
              borderColor: c.borderSubtle,
              paddingVertical: spacing.xl,
            }}
          >
            <AppEmptyState
              title={tx('لا توجد طلبات واردة حالياً')}
              message={tx('ستظهر طلبات العملاء المرسلة عبر رموز QR أو قائمة الطلب الذاتي هنا فور إرسالها.')}
              ctaLabel={can('manage_ordering') ? tx('إعداد رموز QR والقائمة العامة') : undefined}
              onCtaPress={can('manage_ordering') ? () => navigation.navigate('OrderingSettings') : undefined}
            />
          </View>
        ) : null}

        {rows.length > 0 ? (
        <MadarSurface padded={false}>
          {rows.map((row, idx) => {
            const tableInfo =
              row.table?.number || row.table?.name
                ? `${tx('طاولة')} ${row.table.number ?? row.table.name}`
                : channelLabel(row.channel);
            const metaParts = [
              tableInfo,
              row.customer_name || row.customer_phone || undefined,
              `${row.items?.length ?? 0} ${tx('صنف')}`,
              money(row.quoted_total),
              row.created_at ? dateText(row.created_at) : undefined,
            ].filter(Boolean);
            return (
              <EntityRow
                key={row.id}
                primary={`\u2066\u200E#${row.public_id}\u2069 · ${channelLabel(row.channel)}`}
                secondary={metaParts.join(' · ')}
                meta={
                  row.fulfillment_status
                    ? `${tx('التجهيز')}: ${fulfillmentLabel(row.fulfillment_status)}`
                    : undefined
                }
                badgeLabel={statusLabel(row.status)}
                badgeTone={requestTone(row.status)}
                onPress={() => {
                  setStaleIncreaseTotal(null);
                  setSessionRequiredMsg(null);
                  setDriverRequiredSaleId(null);
                  setSelected(row);
                }}
                showDivider={idx < rows.length - 1}
              />
            );
          })}
        </MadarSurface>
        ) : null}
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
          setStaleIncreaseTotal(null);
          setSessionRequiredMsg(null);
        }}
        title={selected ? `${tx('طلب')} #${selected.public_id}` : ''}
        size="form"
      >
        {selected ? (
          <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              <AppBadge label={statusLabel(selected.status)} tone={requestTone(selected.status)} />
              <AppBadge label={channelLabel(selected.channel)} tone="info" />
              {selected.fulfillment_status ? (
                <AppBadge label={fulfillmentLabel(selected.fulfillment_status)} tone="warning" />
              ) : null}
              {selected.payment_method === 'cod' ? (
                <AppBadge label={tx('الدفع عند الاستلام (COD)')} tone="warning" />
              ) : null}
              {selected.sale_id ? <AppBadge label={`${tx('فاتورة')} #${selected.sale_id}`} tone="success" /> : null}
            </View>

            {selected.table_was_occupied_at_submit ? (
              <AppBanner
                tone="warning"
                message={tx('تنبيه: كانت الطاولة مشغولة بطلب نشط وقت إرسال العميل لهذا الطلب — تحقق من الدمج في الصالة.')}
              />
            ) : null}
            {driverRequiredSaleId != null || selected.accept_error === 'delivery_driver_required' ? (
              <MadarSurface style={{ gap: spacing.xs, borderColor: c.warning, borderWidth: 1 }}>
                <Text style={{ ...textStart, color: c.warning, fontFamily: fonts.bold }}>
                  {tx('يلزم تعيين سائق توصيل من شاشة التوصيل قبل إخراج الطلب للتوصيل.')}
                </Text>
                <AppButton
                  title={tx('فتح إدارة التوصيل لتعيين سائق')}
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    setSelected(null);
                    setDriverRequiredSaleId(null);
                    navigation.navigate('Delivery');
                  }}
                />
              </MadarSurface>
            ) : null}
            {selected.awaiting_pos_settle ? (
              <AppBanner tone="warning" message={tx('بانتظار تسوية الدفع في نقطة البيع.')} />
            ) : null}
            {selected.awaiting_driver_cod ? (
              <AppBanner tone="warning" message={tx('بانتظار تحصيل المبلغ النقدي (COD) عبر السائق.')} />
            ) : null}
            {selected.awaiting_driver_settlement ? (
              <AppBanner tone="info" message={tx('تم التوصيل وبانتظار تسوية عهدة السائق.')} />
            ) : null}
            {selected.kitchen_dispatch_status &&
            selected.kitchen_dispatch_status !== 'events_emitted' ? (
              <AppBanner
                tone="warning"
                message={
                  selected.kitchen_dispatch_status === 'uncertain_print' ||
                  selected.kitchen_dispatch_status === 'failed'
                    ? tx('حالة طباعة المطبخ غير مؤكدة — راجع طابور طباعة المطبخ.')
                    : tx('بانتظار إرسال التذكرة إلى شاشة المطبخ.')
                }
              />
            ) : selected.kitchen_dispatch_status === 'events_emitted' &&
              selected.kitchen_print_confirmed === false ? (
              <AppBanner
                tone="info"
                message={tx('وصل الطلب لشاشة المطبخ وبانتظار تأكيد الطابعة الحرارية.')}
              />
            ) : null}

            {staleIncreaseTotal !== null ? (
              <MadarSurface style={{ gap: spacing.xs, borderColor: c.danger, borderWidth: 1 }}>
                <Text style={{ ...textStart, color: c.danger, fontFamily: fonts.bold }}>
                  {`${tx('ارتفع إجمالي الطلب إلى')} ${money(staleIncreaseTotal)}`}
                </Text>
                <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>
                  {tx('لا يمكن تحصيل سعر أعلى من المقتبس للعميل تلقائياً؛ ارفض الطلب ليُعيد العميل إرساله.')}
                </Text>
                {canManage ? (
                  <AppButton
                    title={tx('رفض لإعادة الإرسال')}
                    variant="danger"
                    size="sm"
                    disabled={busy}
                    onPress={() => setRejectOpen(true)}
                  />
                ) : null}
              </MadarSurface>
            ) : null}

            {sessionRequiredMsg ? (
              <MadarSurface style={{ gap: spacing.xs, borderColor: c.warning, borderWidth: 1 }}>
                <Text style={{ ...textStart, color: c.warning, fontFamily: fonts.bold }}>
                  {sessionRequiredMsg}
                </Text>
                <AppButton
                  title={tx('فتح نقطة البيع')}
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    setSelected(null);
                    navigation.getParent?.()?.navigate?.('POSTab');
                  }}
                />
              </MadarSurface>
            ) : null}

            <MadarSection title={tx('بيانات العميل والطلب')}>
              <MadarSurface style={{ gap: spacing.xs }}>
                {selected.table ? (
                  <Text style={{ ...textStart, color: c.text }}>
                    {tx('الطاولة')}: {selected.table.number ?? selected.table.name ?? '—'}
                  </Text>
                ) : null}
                {selected.customer_name ? (
                  <Text style={{ ...textStart, color: c.text }}>
                    {tx('العميل')}: {selected.customer_name}
                  </Text>
                ) : null}
                {selected.customer_phone ? (
                  <Text style={{ ...textStart, color: c.textMuted }}>
                    {tx('الهاتف')}: {selected.customer_phone}
                  </Text>
                ) : null}
                {selected.delivery_address ? (
                  <Text style={{ ...textStart, color: c.textMuted }}>
                    {tx('العنوان')}: {selected.delivery_address}
                  </Text>
                ) : null}
                {selected.customer_notes ? (
                  <Text style={{ ...textStart, color: c.warning }}>
                    {tx('ملاحظات')}: {selected.customer_notes}
                  </Text>
                ) : null}
                {selected.reject_reason ? (
                  <Text style={{ ...textStart, color: c.danger }}>
                    {tx('سبب الرفض')}: {selected.reject_reason}
                  </Text>
                ) : null}
              </MadarSurface>
            </MadarSection>

            <MadarSection title={tx('الأصناف')}>
              <MadarSurface padded={false}>
                {(selected.items ?? []).map((item, i) => {
                  const itemNotes = [
                    item.options_price > 0 ? `${tx('إضافات')}: +${money(item.options_price)}` : null,
                    item.notes || null,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <EntityRow
                      key={`${item.product_name}-${i}`}
                      primary={`${item.quantity} × ${item.product_name}`}
                      secondary={itemNotes || undefined}
                      meta={money(item.line_total)}
                      showDivider={i < selected.items.length - 1}
                    />
                  );
                })}
              </MadarSurface>
            </MadarSection>

            <MadarSurface padded={false}>
              <FinancialRow primary={tx('المجموع الفرعي')} amount={selected.quoted_subtotal} showDivider />
              {selected.quoted_tax ? (
                <FinancialRow primary={tx('الضريبة')} amount={selected.quoted_tax} showDivider />
              ) : null}
              {selected.quoted_service_charge ? (
                <FinancialRow primary={tx('رسوم الخدمة')} amount={selected.quoted_service_charge} showDivider />
              ) : null}
              {selected.quoted_delivery_fee ? (
                <FinancialRow primary={tx('رسوم التوصيل')} amount={selected.quoted_delivery_fee} showDivider />
              ) : null}
              <FinancialRow
                primary={tx('الإجمالي')}
                amount={selected.quoted_total}
                amountTone="positive"
                showDivider={false}
              />
            </MadarSurface>

            {selected.sale_id ? (
              <AppButton
                title={`${tx('عرض الفاتورة')} #${selected.sale_id}`}
                variant="secondary"
                onPress={() => {
                  const sid = Number(selected.sale_id);
                  setSelected(null);
                  navigation.navigate('SaleDetail', { id: sid });
                }}
              />
            ) : null}

            {canManage ? (
              <View style={{ gap: spacing.sm }}>
                {selected.status === 'submitted' ? (
                  <AppButton
                    title={tx('تمت المشاهدة')}
                    variant="secondary"
                    loading={busy}
                    onPress={() =>
                      void runSimpleAction(() => orderingAPI.markSeen(selected.id), 'تم تعليم الطلب كمشاهد')
                    }
                  />
                ) : null}

                {selected.status === 'submitted' || selected.status === 'seen' ? (
                  <View style={{ ...flexRow, gap: spacing.sm }}>
                    <AppButton
                      title={tx('قبول الطلب')}
                      loading={busy}
                      disabled={busy || staleIncreaseTotal !== null}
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
                    <Text
                      style={{
                        ...textStart,
                        fontFamily: fonts.bold,
                        fontSize: typography.small,
                        color: c.textMuted,
                      }}
                    >
                      {tx('تحديث حالة التنفيذ')}
                    </Text>
                    <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                      {!selected.fulfillment_status ? (
                        <AppButton
                          title={tx('قيد التحضير')}
                          variant="secondary"
                          disabled={busy}
                          onPress={() =>
                            void runSimpleAction(() => orderingAPI.markPreparing(selected.id), 'تم التحديث إلى قيد التحضير')
                          }
                        />
                      ) : null}
                      {(!selected.fulfillment_status || selected.fulfillment_status === 'preparing') ? (
                        <AppButton
                          title={tx('جاهز')}
                          variant="secondary"
                          disabled={busy}
                          onPress={() =>
                            void runSimpleAction(() => orderingAPI.markReady(selected.id), 'تم التحديث إلى جاهز')
                          }
                        />
                      ) : null}
                      {selected.channel === 'delivery' ? (
                        <>
                          {selected.fulfillment_status === 'ready' ? (
                            <AppButton
                              title={tx('خرج للتوصيل')}
                              variant="primary"
                              disabled={busy}
                              onPress={() =>
                                void runSimpleAction(
                                  () => orderingAPI.markOutForDelivery(selected.id),
                                  'تم تحديث حالة التوصيل',
                                )
                              }
                            />
                          ) : null}
                          <AppButton
                            title={tx('مزامنة التوصيل')}
                            variant="ghost"
                            disabled={busy}
                            onPress={() =>
                              void runSimpleAction(() => orderingAPI.syncDelivery(selected.id), 'تمت مزامنة حالة التوصيل')
                            }
                          />
                        </>
                      ) : selected.channel === 'pickup' && selected.fulfillment_status === 'ready' ? (
                        <AppButton
                          title={tx('تم الاستلام')}
                          variant="primary"
                          disabled={busy}
                          onPress={() =>
                            void runSimpleAction(() => orderingAPI.markCollected(selected.id), 'تم تأكيد استلام الطلب')
                          }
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
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title={tx('إلغاء')}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setRejectOpen(false)}
            />
            <AppButton
              title={tx('تأكيد الرفض')}
              variant="danger"
              loading={busy}
              style={{ flex: 2 }}
              onPress={() => void handleReject()}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label={tx('سبب الرفض (اختياري)')}
            value={rejectReason}
            onChangeText={setRejectReason}
            placeholder={tx('مثال: صنف غير متوفر حاليًا')}
          />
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

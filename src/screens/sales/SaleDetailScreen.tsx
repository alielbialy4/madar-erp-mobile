import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { BillSplitSheet } from './BillSplitSheet';
import { flexRow, textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { salesAPI } from '@/api/sales';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { DenseRow, DocumentHeader, MadarSection, MadarSurface, FinancialRow, QuickActionBar } from '@/components/madar';
import { AppBanner, ConfirmDialog, AppErrorState, useToast } from '@/components/feedback';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { usePermissions } from '@/hooks/usePermissions';
import type { Sale } from '@/types/api';
import { calendarDateText, dateText, money, normalizeCurrencyLabel, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { decideRefundClientUuidLifecycle } from '@/utils/refundClientUuidLifecycle';
import { extractArray, extractData } from '@/utils/data';
import { saleTimelineEvents } from '@/utils/saleTimeline';
import { paymentTypeLabel } from '@/utils/paymentLabels';
import { saleStatusBadgeTone, saleStatusLabel } from '@/utils/saleStatus';
import { loadSaleReceiptPreviewPayload, printSaleReceiptLocal } from '@/services/pos/posReceiptPrint';
import { PosReceiptPreviewSheet } from '@/screens/pos/PosReceiptPreviewSheet';
import type { ReceiptPrintPayload } from '@/types/printing';
import { registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { createUuid } from '@/utils/uuid';
import { i18n } from '@/i18n';

export function SaleDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const rawId = route.params?.id;
  if (!rawId) {
    return (
      <AppScreen title="خطأ" onBack={navigation.goBack}>
        <AppErrorState message="معرّف البيع مفقود" onRetry={navigation.goBack} />
      </AppScreen>
    );
  }
  return (
    <SaleDetail
      id={Number(rawId)}
      invoice={route.params?.invoice}
      routeBranchId={route.params?.branchId}
      navigation={navigation}
      onBack={navigation.goBack}
      embedded={Boolean(route.params?.embedded)}
    />
  );
}

const SPLITTABLE_STATUSES = new Set(['pending', 'open', 'preparing', 'ready', 'served']);

function canSplitSale(sale: Sale & Record<string, unknown>): boolean {
  const status = String(sale.status ?? '').toLowerCase();
  const paid = Number(sale.paid ?? 0);
  const total = Number(sale.total ?? 0);
  return SPLITTABLE_STATUSES.has(status) && paid <= 0.0001 && total > 0.0001;
}

const TIMELINE_EVENT_FALLBACK_AR: Record<string, string> = {
  sale_created: 'إنشاء الفاتورة',
  payment_recorded: 'تسجيل دفعة',
  sale_settled: 'تحصيل الفاتورة',
  return_created: 'إنشاء مرتجع',
  return_cancelled: 'إلغاء مرتجع',
  sale_refunded: 'استرداد الفاتورة بالكامل',
  sale_partially_refunded: 'استرداد جزئي للفاتورة',
  sale_split: 'تقسيم الفاتورة',
  sale_cancelled: 'إلغاء الفاتورة',
  kitchen_status_changed: 'تحديث حالة المطبخ',
  delivery_assigned: 'تعيين مندوب التوصيل',
  delivery_status_changed: 'تحديث حالة التوصيل',
};

function timelineEventTitle(event: Record<string, unknown>): string {
  if (typeof event.title === 'string' && event.title.trim()) return event.title;
  const rawType = String(event.event_type ?? event.type ?? '').trim();
  if (!rawType) return 'حدث بيع';
  const translated = i18n.t(`sales.timeline.events.${rawType}`, { defaultValue: '' });
  if (translated && translated !== `sales.timeline.events.${rawType}`) return translated;
  return TIMELINE_EVENT_FALLBACK_AR[rawType] ?? rawType;
}

const SETTLE_METHOD_OPTIONS = [
  { label: 'نقدي', value: 'cash' },
  { label: 'بطاقة', value: 'card' },
  { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
  { label: 'إنستا باي', value: 'instapay' },
  { label: 'تحويل بنكي', value: 'bank_transfer' },
];

function saleHasCashPaymentLeg(sale?: Sale | null): boolean {
  const lines = sale?.payment_lines ?? [];
  return lines.some(
    (l) => String(l.payment_method ?? '').toLowerCase() === 'cash' && Number(l.amount ?? 0) > 0,
  );
}

function orderTypeLabel(type?: string | null): string {
  switch (type) {
    case 'dine_in': return 'صالة';
    case 'takeaway': return 'تيك أواي';
    case 'delivery': return 'توصيل';
    case 'external': return 'طلب خارجي';
    case 'walk_in': return 'مبيعات مباشرة';
    default: return type || '—';
  }
}

export function SaleDetail({
  id,
  invoice,
  routeBranchId,
  navigation,
  onBack,
  embedded = false,
}: {
  id: number;
  invoice?: string;
  routeBranchId?: string;
  navigation: any;
  onBack?: () => void;
  embedded?: boolean;
}) {
  const c = useColors();
  const toast = useToast();
  const { can } = usePermissions();
  const canVoidReceipt = can(['void_receipt', 'refund_to_original_account', 'access_admin_routes']);
  const canProcessSales = can(['process_sales', 'access_admin_routes']);
  const canRefundAlternative = can(['refund_to_alternative_account', 'access_admin_routes']);

  const refundClientUuidRef = useRef<string | null>(null);
  const detailRefreshRef = useRef<(() => void) | null>(null);
  const currentSaleRef = useRef<(Sale & Record<string, unknown>) | null>(null);
  const activeBranchId = useBranchStore((s) => s.activeBranch?.id);
  const branchId = routeBranchId || activeBranchId;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [refundSourceOpen, setRefundSourceOpen] = useState(false);
  const [refundSourceMode, setRefundSourceMode] = useState<'original' | 'drawer' | 'source'>('original');
  const [refundSources, setRefundSources] = useState<PaymentSource[]>([]);
  const [refundAccountId, setRefundAccountId] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [payoutSessionId, setPayoutSessionId] = useState('');
  const [payoutSession, setPayoutSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);

  const [settleOpen, setSettleOpen] = useState(false);
  const [settleMethod, setSettleMethod] = useState('cash');
  const [settlePaid, setSettlePaid] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [settleSources, setSettleSources] = useState<PaymentSource[]>([]);
  const [settleAccountId, setSettleAccountId] = useState('');
  const [settleSessionId, setSettleSessionId] = useState('');
  const [settleSession, setSettleSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [settleDrawerBlocked, setSettleDrawerBlocked] = useState(false);
  const [settling, setSettling] = useState(false);
  const didMountFocusRef = useRef(false);

  const [splitOpen, setSplitOpen] = useState(false);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);
  const [receiptPreviewPayload, setReceiptPreviewPayload] = useState<ReceiptPrintPayload | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [timeline, setTimeline] = useState<Record<string, unknown>[]>([]);
  const [timelineError, setTimelineError] = useState<string | null>(null);

  const loadSale = useCallback(() => salesAPI.getById(id, branchId), [id, branchId]);

  const loadTimeline = useCallback(() => {
    return salesAPI.timeline(id, branchId)
      .then((response) => {
        setTimeline(saleTimelineEvents(extractData(response)));
        setTimelineError(null);
      })
      .catch((err) => {
        setTimelineError(normalizeApiError(err).message);
      });
  }, [id, branchId]);

  useEffect(() => {
    let mounted = true;
    void salesAPI.timeline(id, branchId)
      .then((response) => {
        if (mounted) setTimeline(saleTimelineEvents(extractData(response)));
      })
      .catch((err) => { if (mounted) setTimelineError(normalizeApiError(err).message); });
    return () => { mounted = false; };
  }, [id, branchId]);

  useFocusEffect(
    useCallback(() => {
      if (!didMountFocusRef.current) {
        didMountFocusRef.current = true;
        return;
      }
      detailRefreshRef.current?.();
      void loadTimeline();
    }, [loadTimeline]),
  );

  const openReceiptPreview = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await loadSaleReceiptPreviewPayload(id, { isReprint: true });
      if (!res.ok) {
        setMessage(res.message);
        return;
      }
      setReceiptPreviewPayload(res.payload);
      setReceiptPreviewOpen(true);
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const printReceipt = async () => {
    const effectiveBranch =
      branchId ||
      String((currentSaleRef.current as { branch_id?: string | null } | null)?.branch_id ?? '') ||
      String((currentSaleRef.current as { branch?: { id?: string | null } } | null)?.branch?.id ?? '');
    if (!effectiveBranch) {
      await openReceiptPreview();
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await printSaleReceiptLocal(id, effectiveBranch, { isReprint: true });
      setMessage(result.message);
      if (!result.ok && result.payload) {
        setReceiptPreviewPayload(result.payload);
        setReceiptPreviewOpen(true);
      }
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const openFullRefundFlow = async (sale: Sale & Record<string, unknown>) => {
    if (sale.refund_blocked_by_driver_cash === true) {
      toast.error('لا يمكن استرداد هذه الفاتورة قبل تسوية عهدة نقد المندوب.');
      return;
    }
    const saleBranchId = String(
      (sale as { branch_id?: string | null }).branch_id ??
      (sale as { branch?: { id?: string | null } }).branch?.id ??
      branchId ??
      '',
    );
    if (!saleBranchId) {
      toast.error('اختر فرعاً أولاً لتنفيذ الاسترداد المالي.');
      return;
    }
    refundClientUuidRef.current = null;
    setRefundSourceMode('original');
    setRefundReason('');
    setPayoutSessionId('');
    setPayoutSession(null);
    if (canRefundAlternative) {
      const origAccountId = sale.payment_lines?.find((l) => l.financial_account_id)?.financial_account_id ?? null;
      const saleTotal = Number(sale.total ?? 0);
      financialAccountsAPI
        .paymentSources({
          operation: 'refund',
          branch_id: saleBranchId,
          ...(origAccountId ? { original_financial_account_id: String(origAccountId) } : {}),
          ...(saleTotal > 0 ? { amount: saleTotal } : {}),
          include_unavailable: true,
        })
        .then((res) => {
          const available = extractArray<PaymentSource>(res).filter((s) => s.is_available !== false);
          setRefundSources(available);
          setRefundAccountId(available[0]?.id ? String(available[0].id) : '');
        })
        .catch(() => {
          setRefundSources([]);
          setRefundAccountId('');
        });
    }
    setRefundSourceOpen(true);
  };

  const openSettlePendingSheet = (sale: Sale & Record<string, unknown>, remainingAmount: number) => {
    const defaultMethod =
      String(sale.payment_type || 'cash') === 'credit' ? 'cash' : String(sale.payment_type || 'cash');
    setSettleMethod(defaultMethod);
    setSettlePaid(String(Number(remainingAmount.toFixed(2))));
    setSettleNotes('');
    setSettleSessionId('');
    setSettleSession(null);
    setSettleDrawerBlocked(false);
    const saleBranchId = String(
      (sale as { branch_id?: string | null }).branch_id ??
        (sale as { branch?: { id?: string | null } }).branch?.id ??
        branchId ??
        '',
    );
    if (saleBranchId) {
      financialAccountsAPI
        .paymentSources({ operation: 'sale_collection', branch_id: saleBranchId, include_unavailable: true })
        .then((res) => {
          const list = extractArray<PaymentSource>(res).filter((s) => s.is_available !== false);
          setSettleSources(list);
          const match = list.find((s) => String(s.payment_method ?? '') === defaultMethod) ?? list[0];
          setSettleAccountId(match?.id ? String(match.id) : '');
        })
        .catch(() => {
          setSettleSources([]);
          setSettleAccountId('');
        });
    }
    setSettleOpen(true);
  };

  const submitSettlePending = async () => {
    const sale = currentSaleRef.current;
    if (!sale) return;
    const statusKey = String(sale.status ?? '').toLowerCase();
    const isZeroRemainingStatus = statusKey === 'cancelled' || statusKey === 'refunded';
    const remainingAmount = isZeroRemainingStatus ? 0 : Math.max(0, Number(sale.total ?? 0) - Number(sale.paid ?? 0));
    const paidVal = Number(settlePaid || 0);
    if (!Number.isFinite(paidVal) || paidVal <= 0) {
      toast.error('أدخل مبلغ التحصيل');
      return;
    }
    if (remainingAmount > 0.01 && paidVal + 0.01 < remainingAmount) {
      toast.error(`يجب تحصيل كامل المبلغ المتبقي (${money(remainingAmount)}) لإتمام الفاتورة`);
      return;
    }
    const isCash = settleMethod === 'cash';
    if (isCash && settleDrawerBlocked) {
      toast.error('اختر جلسة درج مفتوحة لتحصيل النقد');
      return;
    }
    const matchingAccounts = settleSources.filter(
      (s) => String(s.payment_method ?? '') === settleMethod,
    );
    const chosenSource =
      (settleSession?.drawer?.financial_account_id && isCash
        ? matchingAccounts.find((a) => String(a.id) === String(settleSession.drawer?.financial_account_id))
        : null) ??
      (settleAccountId ? matchingAccounts.find((a) => String(a.id) === settleAccountId) : null) ??
      matchingAccounts.find((a) => a.is_default) ??
      matchingAccounts[0] ??
      null;
    const chosenAccountId = chosenSource?.id ? String(chosenSource.id) : '';
    if (!isCash && matchingAccounts.length > 0 && !chosenAccountId) {
      toast.error('اختر الحساب المالي للتحصيل');
      return;
    }
    setSettling(true);
    try {
      const registerContext = isCash ? await registerMoneyContextFromSession(settleSession) : {};
      const appliedAmount = remainingAmount > 0.01 ? Math.min(paidVal, remainingAmount) : paidVal;
      await salesAPI.settlePending(id, {
        price_defining_options_version: 1,
        payment_type: settleMethod as import('@/types/api').SalePayload['payment_type'],
        paid: paidVal,
        ...(isCash ? { cash_tendered: paidVal } : {}),
        ...(sale.service_charge != null ? { service_charge: Number(sale.service_charge) } : {}),
        ...(chosenAccountId
          ? {
              payment_lines: [
                {
                  financial_account_id: chosenAccountId,
                  ...(isCash && chosenSource?.linked_vault_id ? { vault_id: chosenSource.linked_vault_id } : {}),
                  amount: Number(appliedAmount.toFixed(2)),
                  payment_method: settleMethod,
                },
              ],
            }
          : {}),
        ...registerContext,
        notes: settleNotes.trim() || undefined,
      });
      toast.success('تم تحصيل الفاتورة بنجاح');
      setSettleOpen(false);
      detailRefreshRef.current?.();
      void loadTimeline();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSettling(false);
    }
  };

  const refund = async () => {
    const sale = currentSaleRef.current;
    const saleBranchId = String(
      (sale as { branch_id?: string | null } | null)?.branch_id ??
      (sale as { branch?: { id?: string | null } } | null)?.branch?.id ??
      branchId ??
      '',
    );
    const paymentType = String(sale?.payment_type ?? '').toLowerCase();
    const isElectronic = ['card', 'electronic_wallet', 'instapay', 'vodafone_cash'].includes(paymentType);
    const requiresCashPayout = sale?.refund_requires_cash_payout === true;
    const hasCashLeg = saleHasCashPaymentLeg(sale);
    const refundUsesDrawer =
      refundSourceMode === 'drawer' ||
      (refundSourceMode === 'original' && !isElectronic && (paymentType === 'cash' || requiresCashPayout || hasCashLeg));

    if (refundUsesDrawer && drawerBlocked) {
      toast.error('اختر درجاً مفتوحاً لتنفيذ رد النقد.');
      setConfirmOpen(false);
      setRefundSourceOpen(true);
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      if (!refundClientUuidRef.current) refundClientUuidRef.current = createUuid();
      const selectedSource = refundSources.find((s) => String(s.id) === refundAccountId);
      const registerContext = refundUsesDrawer
        ? await registerMoneyContextFromSession(payoutSession)
        : {};
      const body =
        refundSourceMode === 'source' && selectedSource
          ? {
              client_uuid: refundClientUuidRef.current,
              cash_refund_source: 'vault' as const,
              refund_financial_account_id: String(selectedSource.id),
              refund_channel: selectedSource.payment_method ?? undefined,
              alternative_refund_reason: refundReason.trim(),
              ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
            }
          : {
              client_uuid: refundClientUuidRef.current,
              ...(refundUsesDrawer ? { cash_refund_source: 'drawer' as const } : {}),
              ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
              ...registerContext,
            };
      const response = await salesAPI.refund(id, body);
      setMessage(response.message || 'تم تسجيل المرتجع');
      toast.success(response.message || 'تم تسجيل المرتجع');
      refundClientUuidRef.current = null;
      setConfirmOpen(false);
      detailRefreshRef.current?.();
      void loadTimeline();
      if (saleBranchId) {
        const refundId = Number((response as any)?.refund?.id ?? (response as any)?.data?.refund?.id ?? 0) || undefined;
        const printResult = await printSaleReceiptLocal(id, saleBranchId, {
          isReprint: true,
          documentTitle: 'مستند مرتجع',
          asRefund: true,
          mode: 'return',
          refundId,
        });
        if (printResult.ok) {
          setMessage(`${response.message || 'تم تسجيل المرتجع'} — ${printResult.message}`);
        }
      }
    } catch (err) {
      const normalized = normalizeApiError(err);
      const decision = decideRefundClientUuidLifecycle({
        status: normalized.status,
        code: normalized.code,
      });
      if (decision.action === 'clear') {
        refundClientUuidRef.current = null;
      }
      setMessage(normalized.message);
      toast.error(normalized.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DetailScreen<Sale & Record<string, unknown>>
        title={invoice ? `\u2066${invoice}\u2069` : 'تفاصيل البيع'}
        onBack={onBack}
        embedded={embedded}
        hideIdentityCard
        loader={loadSale}
        fields={[]}
      >
        {(sale, actions) => {
          detailRefreshRef.current = actions.refresh;
          currentSaleRef.current = sale;
          const statusKey = String(sale.status ?? '').toLowerCase();
          const isZeroRemainingStatus = statusKey === 'cancelled' || statusKey === 'refunded';
          const remainingAmount = isZeroRemainingStatus ? 0 : Math.max(0, Number(sale.total ?? 0) - Number(sale.paid ?? 0));
          const canCollectPayment =
            canProcessSales && SPLITTABLE_STATUSES.has(statusKey) && remainingAmount > 0.01;
          const hasReturns =
            sale.status === 'refunded' ||
            sale.status === 'partially_refunded' ||
            timeline.some((ev) => String(ev.type ?? ev.event_type ?? '') === 'return_created');
          const taxAmount = Number((sale as { tax?: unknown; tax_amount?: unknown }).tax_amount ?? (sale as { tax?: unknown }).tax ?? 0);
          const discountAmount = Number((sale as { discount?: unknown; discount_amount?: unknown }).discount_amount ?? (sale as { discount?: unknown }).discount ?? 0);
          const serviceAmount = Number((sale as { service_charge?: unknown; service_charge_amount?: unknown }).service_charge ?? (sale as { service_charge_amount?: unknown }).service_charge_amount ?? 0);
          const deliveryAmount = Number((sale as { delivery_fee?: unknown }).delivery_fee ?? 0);
          const saleTimestamp = (sale as { sale_date?: string | null }).sale_date ?? sale.created_at;
          const rawInvoiceTitle = String(sale.invoice_number || invoice || `#${id}`);
          const invoiceTitle = sale.invoice_number || invoice ? `\u2066${rawInvoiceTitle}\u2069` : `فاتورة \u2066${rawInvoiceTitle}\u2069`;
          const printSeq = (sale as { print_sequence?: number | null }).print_sequence;
          const channelName = String(
            (sale as { sales_channel?: { name?: string | null }; sales_channel_name?: string | null }).sales_channel
              ?.name ??
              (sale as { sales_channel_name?: string | null }).sales_channel_name ??
              'بيع مباشر',
          );
          const extRef = String((sale as { external_order_reference?: string | null }).external_order_reference || '');
          const saleNotes = String((sale as { notes?: string | null }).notes || '').trim();
          const metaCells: { label: string; value: string }[] = [
            { label: 'العميل', value: sale.customer?.name ?? 'عميل نقدي' },
            { label: 'التاريخ', value: dateText(saleTimestamp) },
            { label: 'نوع الطلب', value: orderTypeLabel((sale as { order_type?: string }).order_type) },
            { label: 'طريقة الدفع', value: paymentTypeLabel(sale.payment_type) },
            { label: 'الفرع', value: (sale as { branch?: { name?: string } }).branch?.name ?? '—' },
            { label: 'الكاشير', value: (sale as { user?: { name?: string } }).user?.name ?? '—' },
            { label: 'قناة البيع', value: channelName },
            { label: 'التسلسل', value: printSeq != null ? `\u2066\u200E#${printSeq}\u2069` : '—' },
            ...(extRef ? [{ label: 'رقم الطلب الخارجي', value: `\u2066${extRef}\u2069` }] : []),
            ...(saleNotes ? [{ label: 'ملاحظات', value: saleNotes }] : []),
          ];
          return (
          <>
            <MadarSurface>
              <DocumentHeader
                title={invoiceTitle}
                subtitle={[sale.customer?.name ?? 'عميل نقدي', orderTypeLabel((sale as { order_type?: string }).order_type), paymentTypeLabel(sale.payment_type)].filter(Boolean).join(' · ')}
                meta={[dateText(saleTimestamp), printSeq != null ? `\u2066\u200E#${printSeq}\u2069` : null].filter(Boolean).join(' · ')}
                statusLabel={saleStatusLabel(sale.status)}
                statusTone={saleStatusBadgeTone(sale.status)}
                amount={sale.total ?? 0}
                currency={normalizeCurrencyLabel((sale as { currency?: string | null }).currency)}
              />
            </MadarSurface>
            {sale.refund_blocked_by_driver_cash === true ? (
              <AppBanner tone="warning" message="الاسترداد متوقف مؤقتاً حتى تسوية عهدة النقد لدى مندوب التوصيل." />
            ) : null}
            <QuickActionBar
              actions={[
                { id: 'preview', label: 'معاينة الإيصال', icon: 'receipt', tone: !canCollectPayment ? 'accent' : undefined, onPress: () => void openReceiptPreview() },
                { id: 'print', label: 'طباعة', icon: 'printer', onPress: () => void printReceipt() },
                ...(canCollectPayment
                  ? [{
                      id: 'settle',
                      label: 'تحصيل الدفع',
                      icon: 'wallet' as const,
                      tone: 'accent' as const,
                      onPress: () => openSettlePendingSheet(sale, remainingAmount),
                    }]
                  : []),
                ...(canSplitSale(sale)
                  ? [{ id: 'split', label: 'تقسيم', icon: 'rows' as const, onPress: () => setSplitOpen(true) }]
                  : []),
                ...(hasReturns
                  ? [{ id: 'returns', label: 'المرتجعات', icon: 'receipt' as const, onPress: () => navigation.navigate('Refunds', { sale_id: id }) }]
                  : []),
                ...(canVoidReceipt && (sale.status === 'completed' || sale.status === 'partially_refunded')
                  ? [
                      {
                        id: 'partial',
                        label: 'استرداد جزئي',
                        icon: 'arrow-u-up-left' as const,
                        onPress: () => {
                          if (sale.refund_blocked_by_driver_cash === true) {
                            toast.error('لا يمكن استرداد هذه الفاتورة قبل تسوية عهدة نقد المندوب.');
                            return;
                          }
                          navigation.navigate('PartialRefund', { saleId: id });
                        },
                      },
                      {
                        id: 'full',
                        label: 'استرداد كامل',
                        icon: 'arrow-counter-clockwise' as const,
                        onPress: () => void openFullRefundFlow(sale),
                        tone: 'danger' as const,
                      },
                    ]
                  : []),
              ]}
            />
            {message ? <Text style={{ ...textStart }}>{message}</Text> : null}

            <MadarSection title="الأصناف">
              <MadarSurface padded={false}>
                {(sale.items ?? []).length === 0 ? (
                  <Text style={{ ...textStart, padding: 16 }}>لا توجد أصناف</Text>
                ) : (
                  sale.items?.map((item, index) => {
                    const rec = item as Record<string, unknown>;
                    const unitObj = rec.unit as { name?: string | null } | undefined;
                    const rawUnitName = String(
                      rec.unit_name_snapshot ?? rec.unit_name ?? unitObj?.name ?? '',
                    ).trim();
                    const unitName =
                      rawUnitName.toLowerCase() === 'piece' && i18n.language.startsWith('ar')
                        ? 'قطعة'
                        : rawUnitName;
                    const variantObj = rec.variant as { name?: string | null; sku?: string | null } | undefined;
                    const variantName = String(rec.variant_name ?? variantObj?.name ?? variantObj?.sku ?? '').trim();
                    const rawOptions = Array.isArray(rec.selected_options)
                      ? rec.selected_options
                      : Array.isArray(rec.options)
                        ? rec.options
                        : Array.isArray(rec.modifiers)
                          ? rec.modifiers
                          : [];
                    const optionLabels = (rawOptions as Record<string, unknown>[])
                      .flatMap((opt) => {
                        if (Array.isArray(opt.options)) {
                          const groupTitle = String(opt.group_title ?? opt.product_option_group_title ?? '').trim();
                          return (opt.options as Record<string, unknown>[])
                            .map((sub) => {
                              const subName = String(sub.name ?? sub.product_option_name ?? sub.option_name ?? '').trim();
                              if (!subName) return null;
                              const subPrice = Number(sub.applied_price ?? sub.option_price ?? sub.price ?? 0);
                              const base = groupTitle ? `${groupTitle}: ${subName}` : subName;
                              return subPrice > 0 ? `${base} (+${money(subPrice)})` : base;
                            })
                            .filter(Boolean);
                        }
                        const groupTitle = String(opt.product_option_group_title ?? opt.group_title ?? '').trim();
                        const name = String(
                          opt.product_option_name ?? opt.option_name ?? opt.name ?? opt.title ?? '',
                        ).trim();
                        if (!name) return [];
                        const price = Number(
                          opt.applied_price ?? opt.option_price ?? opt.price_delta ?? opt.price ?? opt.unit_price ?? 0,
                        );
                        const base = groupTitle ? `${groupTitle}: ${name}` : name;
                        return [price > 0 ? `${base} (+${money(price)})` : base];
                      })
                      .filter(Boolean);
                    const itemNote = String(rec.notes ?? rec.note ?? '').trim();
                    const secondaryParts = [
                      `الكمية: ${numberText(item.quantity)}${unitName ? ` ${unitName}` : ''} · السعر: ${money(item.unit_price)}`,
                      variantName ? `المتغير: ${variantName}` : null,
                      optionLabels.length > 0 ? `الإضافات: ${optionLabels.join('، ')}` : null,
                      itemNote ? `ملاحظة: ${itemNote}` : null,
                    ].filter(Boolean);
                    return (
                      <FinancialRow
                        key={String(item.id ?? index)}
                        primary={String((item.product as any)?.name ?? item.product_name ?? 'صنف')}
                        secondary={secondaryParts.join('\n')}
                        amount={Number(item.subtotal ?? Number(item.quantity ?? 0) * Number(item.unit_price ?? 0))}
                        currency="ج.م"
                        showDivider={index < (sale.items?.length ?? 0) - 1}
                      />
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title="الملخص المالي">
              <MadarSurface>
                {(sale as { subtotal?: unknown }).subtotal != null ? (
                  <FinancialRow primary="المجموع الفرعي" amount={(sale as { subtotal?: unknown }).subtotal as number | string} currency="ج.م" showDivider />
                ) : null}
                {discountAmount > 0 ? <FinancialRow primary="الخصم" amount={discountAmount} currency="ج.م" amountPrefix="−" amountTone="negative" showDivider /> : null}
                {taxAmount > 0 ? <FinancialRow primary="الضريبة" amount={taxAmount} currency="ج.م" showDivider /> : null}
                {serviceAmount > 0 ? <FinancialRow primary="رسوم الخدمة" amount={serviceAmount} currency="ج.م" showDivider /> : null}
                {deliveryAmount > 0 ? <FinancialRow primary="رسوم التوصيل" amount={deliveryAmount} currency="ج.م" showDivider /> : null}
                <FinancialRow primary="الإجمالي" amount={sale.total ?? 0} currency="ج.م" showDivider />
                <FinancialRow primary="المدفوع" amount={sale.paid ?? 0} currency="ج.م" amountTone="positive" showDivider />
                <FinancialRow
                  primary="المتبقي"
                  amount={remainingAmount}
                  currency="ج.م"
                  amountTone={remainingAmount > 0.01 ? 'negative' : 'muted'}
                  showDivider={false}
                />
              </MadarSurface>
            </MadarSection>

            <MadarSection title="بيانات الفاتورة">
              <MadarSurface>
                <View style={detailMetaStyles.grid}>
                  {metaCells.map((cell) => (
                    <View key={cell.label} style={[detailMetaStyles.cell, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                      <Text style={[detailMetaStyles.cellLabel, { color: c.textMuted }]}>{cell.label}</Text>
                      <Text style={[detailMetaStyles.cellValue, { color: c.text }]} numberOfLines={2}>
                        {cell.value}
                      </Text>
                    </View>
                  ))}
                </View>
              </MadarSurface>
            </MadarSection>

            <MadarSection title="توزيع المدفوعات">
              <MadarSurface padded={false}>
                {(sale.payment_lines ?? []).length === 0 ? (
                  <Text style={{ ...textStart, padding: 16 }}>لا توجد تفاصيل حسابات مالية في استجابة البيع.</Text>
                ) : (
                  sale.payment_lines?.map((line, index) => (
                    <FinancialRow
                      key={String(line.id ?? line.client_line_id ?? index)}
                      primary={line.account_name || paymentTypeLabel(line.payment_method) || 'حساب الدفع'}
                      secondary={[line.provider_name, line.masked_identifier, line.reference].filter(Boolean).join(' · ') || undefined}
                      meta={calendarDateText(line.payment_date)}
                      amount={line.amount}
                      currency="ج.م"
                      showDivider={index < (sale.payment_lines?.length ?? 0) - 1}
                    />
                  ))
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title="سجل البيع والاسترداد">
              <MadarSurface padded={false}>
                {timelineError ? <Text style={{ ...textStart, padding: 16 }}>{timelineError}</Text> : null}
                {!timelineError && timeline.length === 0 ? (
                  <Text style={{ ...textStart, padding: 16 }}>لا توجد أحداث مسجلة.</Text>
                ) : null}
                {timeline.map((event, index) => {
                  const actorName = (event.user as { name?: string } | undefined)?.name ?? (event.actor_name as string | undefined) ?? '';
                  const desc = String(event.description ?? event.message ?? event.reason ?? '');
                  const sub = [actorName ? `بواسطة ${actorName}` : null, desc || null].filter(Boolean).join(' · ');
                  return (
                    <DenseRow
                      key={String(event.id ?? index)}
                      primary={timelineEventTitle(event)}
                      secondary={sub || undefined}
                      meta={dateText(String(event.at ?? event.created_at ?? event.occurred_at ?? ''))}
                      showDivider={index < timeline.length - 1}
                    />
                  );
                })}
              </MadarSurface>
            </MadarSection>
          </>
          );
        }}
      </DetailScreen>
      <BillSplitSheet
        visible={splitOpen}
        saleId={id}
        sale={currentSaleRef.current}
        onClose={() => setSplitOpen(false)}
        onSuccess={(msg) => {
          setMessage(msg);
          detailRefreshRef.current?.();
          void loadTimeline();
        }}
      />

      <AppBottomSheet
        visible={settleOpen}
        onClose={() => !settling && setSettleOpen(false)}
        title="تحصيل دفع الفاتورة"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              onPress={() => setSettleOpen(false)}
              disabled={settling}
              style={{ flex: 1 }}
            />
            <AppButton
              title="تأكيد التحصيل"
              loading={settling}
              onPress={() => void submitSettlePending()}
              style={{ flex: 2 }}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppSelect
            label="طريقة الدفع"
            value={settleMethod}
            options={SETTLE_METHOD_OPTIONS}
            onChange={(method) => {
              setSettleMethod(method);
              const match = settleSources.find((s) => String(s.payment_method ?? '') === method);
              setSettleAccountId(match?.id ? String(match.id) : '');
            }}
          />
          {settleMethod === 'cash' ? (
            <RegisterDrawerSessionPicker
              visible
              saleId={id}
              branchId={
                String(
                  (currentSaleRef.current as { branch_id?: string | null } | null)?.branch_id ??
                    (currentSaleRef.current as { branch?: { id?: string | null } } | null)?.branch?.id ??
                    branchId ??
                    '',
                ) || null
              }
              value={settleSessionId}
              onChange={(sid, session) => {
                setSettleSessionId(sid);
                setSettleSession(session);
              }}
              onAvailabilityChange={({ requiredBlocked }) => setSettleDrawerBlocked(requiredBlocked)}
            />
          ) : (
            (() => {
              const methodAccounts = settleSources.filter(
                (s) => String(s.payment_method ?? '') === settleMethod,
              );
              return methodAccounts.length > 0 ? (
                <AppSelect
                  label="الحساب المالي للتحصيل"
                  value={settleAccountId}
                  options={methodAccounts.map((s) => ({
                    label: [s.name, s.provider_name, s.masked_identifier].filter(Boolean).join(' · '),
                    value: String(s.id),
                  }))}
                  onChange={setSettleAccountId}
                />
              ) : null;
            })()
          )}
          <AppInput label="المبلغ المحصّل" value={settlePaid} onChangeText={setSettlePaid} keyboardType="decimal-pad" />
          <AppInput label="ملاحظات (اختياري)" value={settleNotes} onChangeText={setSettleNotes} multiline />
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={refundSourceOpen}
        onClose={() => !busy && setRefundSourceOpen(false)}
        title="مصدر الاسترداد الكامل"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              onPress={() => setRefundSourceOpen(false)}
              disabled={busy}
              style={{ flex: 1 }}
            />
            <AppButton
              title="متابعة للتأكيد"
              style={{ flex: 2 }}
              onPress={() => {
                const sale = currentSaleRef.current;
                const paymentType = String(sale?.payment_type ?? '').toLowerCase();
                const isElectronic = ['card', 'electronic_wallet', 'instapay', 'vodafone_cash'].includes(paymentType);
                const requiresCashPayout = sale?.refund_requires_cash_payout === true;
                const hasCashLeg = saleHasCashPaymentLeg(sale);
                const refundUsesDrawer =
                  refundSourceMode === 'drawer' ||
                  (refundSourceMode === 'original' && !isElectronic && (paymentType === 'cash' || requiresCashPayout || hasCashLeg));
                if (refundSourceMode === 'source' && !refundAccountId) {
                  toast.error('اختر الحساب المالي للرد');
                  return;
                }
                if (refundSourceMode === 'source' && !refundReason.trim()) {
                  toast.error('سبب استخدام الحساب البديل مطلوب');
                  return;
                }
                if (refundUsesDrawer && drawerBlocked) {
                  toast.error('اختر درجاً مفتوحاً لرد النقد');
                  return;
                }
                setRefundSourceOpen(false);
                setConfirmOpen(true);
              }}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          {(() => {
            const sale = currentSaleRef.current;
            const saleBranchId = String(
              (sale as { branch_id?: string | null } | null)?.branch_id ??
              (sale as { branch?: { id?: string | null } } | null)?.branch?.id ??
              branchId ??
              '',
            );
            const paymentType = String(sale?.payment_type ?? '').toLowerCase();
            const isElectronic = ['card', 'electronic_wallet', 'instapay', 'vodafone_cash'].includes(paymentType);
            const requiresCashPayout = sale?.refund_requires_cash_payout === true;
            const hasCashLeg = saleHasCashPaymentLeg(sale);
            const refundUsesDrawer =
              refundSourceMode === 'drawer' ||
              (refundSourceMode === 'original' && !isElectronic && (paymentType === 'cash' || requiresCashPayout || hasCashLeg));
            const sourceOptions = [
              { label: 'الحساب الأصلي للفاتورة', value: 'original' },
              ...(isElectronic ? [{ label: 'رد نقدي من درج الوردية', value: 'drawer' }] : []),
              ...(canRefundAlternative && refundSources.length > 0
                ? [{ label: 'حساب مالي بديل', value: 'source' }]
                : []),
            ];
            return (
              <>
                <AppSelect
                  label="وجهة رد المبلغ"
                  value={refundSourceMode}
                  options={sourceOptions}
                  onChange={(v) => setRefundSourceMode(v as 'original' | 'drawer' | 'source')}
                />
                {refundSourceMode === 'source' ? (
                  <AppSelect
                    label="الحساب المالي للرد *"
                    value={refundAccountId}
                    options={refundSources.map((s) => ({
                      label: [s.name, s.provider_name, s.masked_identifier].filter(Boolean).join(' · '),
                      value: String(s.id),
                    }))}
                    onChange={setRefundAccountId}
                  />
                ) : null}
                {refundUsesDrawer ? (
                  <RegisterDrawerSessionPicker
                    visible
                    required
                    saleId={id}
                    branchId={saleBranchId || null}
                    value={payoutSessionId}
                    onChange={(sid, session) => {
                      setPayoutSessionId(sid);
                      setPayoutSession(session);
                    }}
                    onAvailabilityChange={({ requiredBlocked }) => setDrawerBlocked(requiredBlocked)}
                  />
                ) : null}
                <AppInput
                  label={refundSourceMode === 'source' ? 'سبب استخدام الحساب البديل *' : 'سبب الاسترداد (اختياري)'}
                  value={refundReason}
                  onChangeText={setRefundReason}
                  multiline
                />
              </>
            );
          })()}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={confirmOpen}
        title="تأكيد الاسترداد"
        message="سيتم إرسال طلب استرداد كامل للخادم. لا يمكن اعتبار العملية ناجحة إلا بعد قبول الخادم."
        confirmLabel="تنفيذ الاسترداد"
        onConfirm={refund}
        onCancel={() => setConfirmOpen(false)}
        loading={busy}
      />

      <PosReceiptPreviewSheet
        visible={receiptPreviewOpen}
        receipt={receiptPreviewPayload}
        onClose={() => setReceiptPreviewOpen(false)}
      />
    </>
  );
}

const detailMetaStyles = StyleSheet.create({
  grid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cell: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 150,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 2,
  },
  cellLabel: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.tiny,
  },
  cellValue: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.small,
  },
});

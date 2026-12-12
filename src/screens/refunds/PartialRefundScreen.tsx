import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flexRow, textStart } from '@/constants/layout';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { AppText as Text } from '@/components/ui/AppText';
import { AppTextInput as TextInput } from '@/components/ui/AppTextInput';
import { salesAPI } from '@/api/sales';
import type { RefundPreview } from '@/api/pos';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { AppScreen, FormScreenLayout, ListScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms/FormSection';
import { AppBadge, AppButton, AppDateRangePicker, AppIcon, AppInput, AppSelect, AppSwitch } from '@/components/ui';
import { AppBanner, ConfirmDialog, AppLoadingState, AppErrorState, AppEmptyState, useToast } from '@/components/feedback';
import { FinancialRow, FinancialValue, MadarSection, MadarSurface } from '@/components/madar';
import { useAsyncResource } from '@/hooks/useAsyncResource';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePermissions } from '@/hooks/usePermissions';
import { extractArray } from '@/utils/data';
import { dateText, money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { decideRefundClientUuidLifecycle } from '@/utils/refundClientUuidLifecycle';
import { useColors } from '@/hooks/useColors';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import type { Sale } from '@/types/api';
import { createUuid } from '@/utils/uuid';
import { printSaleReceiptLocal } from '@/services/pos/posReceiptPrint';
import { useBranchStore } from '@/store/branchStore';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';

import { paymentTypeLabel } from '@/utils/paymentLabels';

type RefundLine = {
  saleItemId: number;
  quantity: number;
  restock: boolean;
};

function saleHasCashPaymentLeg(sale?: Sale | null): boolean {
  const lines = sale?.payment_lines ?? [];
  return lines.some(
    (l) => String(l.payment_method ?? '').toLowerCase() === 'cash' && Number(l.amount ?? 0) > 0,
  );
}

export function PartialRefundScreen({ route, navigation }: { route: any; navigation: any }) {
  const { can } = usePermissions();
  const canVoid = can(['void_receipt', 'refund_to_original_account', 'access_admin_routes']);
  const rawSaleId = route?.params?.saleId;
  const [pickedSaleId, setPickedSaleId] = useState<number | null>(
    rawSaleId ? Number(rawSaleId) : null,
  );
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loadingSales, setLoadingSales] = useState(false);
  const [salesRows, setSalesRows] = useState<Record<string, unknown>[]>([]);
  const debouncedSearch = useDebouncedValue(search);
  const toast = useToast();
  const tabBarInset = useTabBarBottomInset(spacing.xl);

  useEffect(() => {
    if (rawSaleId) setPickedSaleId(Number(rawSaleId));
  }, [rawSaleId]);

  useEffect(() => {
    if (!canVoid || pickedSaleId) return;
    let alive = true;
    setLoadingSales(true);
    salesAPI
      .getAll({
        per_page: 25,
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        ...(fromDate ? { from_date: fromDate } : {}),
        ...(toDate ? { to_date: toDate } : {}),
      })
      .then((res) => {
        if (!alive) return;
        setSalesRows(extractArray<Record<string, unknown>>(res));
      })
      .catch(() => {
        if (alive) setSalesRows([]);
      })
      .finally(() => {
        if (alive) setLoadingSales(false);
      });
    return () => {
      alive = false;
    };
  }, [canVoid, pickedSaleId, debouncedSearch, fromDate, toDate]);

  if (!canVoid) {
    return (
      <AppScreen title="إنشاء مرتجع بيع" onBack={navigation.goBack}>
        <AppErrorState message="ليست لديك صلاحية إنشاء مرتجع مبيعات." onRetry={navigation.goBack} />
      </AppScreen>
    );
  }

  if (!pickedSaleId) {
    return (
      <ListScreenLayout
        title="إنشاء مرتجع بيع"
        subtitle="اختر الفاتورة الأصلية لبدء الاسترداد الجزئي أو الكامل"
        noHeader
        onBack={navigation.goBack}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="رقم الفاتورة أو اسم العميل..."
        hero={{
          eyebrow: 'المبيعات والمرتجعات',
          title: 'إنشاء مرتجع بيع',
          subtitle: 'اختر الفاتورة الأصلية لتحديد الأصناف والكميات ومصدر الاسترداد المالي',
          compact: true,
        }}
      >
        <ScrollView
          contentContainerStyle={{ paddingBottom: tabBarInset, gap: spacing.md }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <AppDateRangePicker
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
          {loadingSales ? (
            <AppLoadingState variant="skeleton" skeletonRows={3} />
          ) : salesRows.length === 0 ? (
            <AppEmptyState
              title="لا توجد فواتير مطابقة"
              message="عدّل البحث أو النطاق الزمني لاختيار فاتورة بيع."
            />
          ) : (
            <MadarSurface padded={false}>
              {salesRows.map((row, idx) => {
                const sid = Number(row.id ?? 0);
                const status = String(row.status ?? '');
                const eligible = status === 'completed' || status === 'partially_refunded';
                const inv = String(row.invoice_number ?? `#${sid}`);
                const cust = (row.customer as { name?: string } | undefined)?.name ?? 'عميل نقدي';
                const dt = row.created_at ? dateText(String(row.created_at)) : '';
                return (
                  <FinancialRow
                    key={`pick-sale-${sid || idx}`}
                    primary={`فاتورة \u2066${inv}\u2069`}
                    primaryNumberOfLines={1}
                    secondary={[cust, dt].filter(Boolean).join(' · ')}
                    amount={Number(row.total ?? row.grand_total ?? 0)}
                    currency="ج.م"
                    status={
                      <AppBadge
                        label={eligible ? 'قابلة للاسترداد' : 'غير متاحة للاسترداد'}
                        tone={eligible ? 'info' : 'neutral'}
                      />
                    }
                    showDivider={idx < salesRows.length - 1}
                    onPress={() => {
                      if (!sid) return;
                      if (!eligible) {
                        toast.error('لا يمكن استرداد فاتورة غير مكتملة أو مستردة بالكامل');
                        return;
                      }
                      setPickedSaleId(sid);
                    }}
                  />
                );
              })}
            </MadarSurface>
          )}
        </ScrollView>
      </ListScreenLayout>
    );
  }
  return <PartialRefund saleId={pickedSaleId} navigation={navigation} />;
}

function PartialRefund({ saleId, navigation }: { saleId: number; navigation: any }) {
  const c = useColors();
  const { can } = usePermissions();
  const canRefundAlternative = can(['refund_to_alternative_account', 'access_admin_routes']);
  const branchId = useBranchStore((s) => s.activeBranch?.id);
  const loader = useCallback(() => salesAPI.getById(saleId), [saleId]);
  const { data: sale, loading, error, reload } = useAsyncResource<Sale>(loader);

  const [lines, setLines] = useState<Record<number, RefundLine>>({});
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [refundMethod, setRefundMethod] = useState<'cash' | 'original_account' | 'alternative_account'>('original_account');
  const [cashRefundSource, setCashRefundSource] = useState<'drawer' | 'vault'>('drawer');
  const [refundSources, setRefundSources] = useState<PaymentSource[]>([]);
  const [refundAccountId, setRefundAccountId] = useState('');
  const [payoutSessionId, setPayoutSessionId] = useState('');
  const [payoutSession, setPayoutSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);
  const [refundPreview, setRefundPreview] = useState<RefundPreview | null>(null);
  const [refundPreviewSignature, setRefundPreviewSignature] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [drawerElectronicConfirmOpen, setDrawerElectronicConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<{ message: string; tone: 'danger' | 'success' } | null>(null);
  const submitLockRef = useRef(false);
  const clientUuidRef = useRef<string | null>(null);

  const saleBranchId = String(
    (sale as (Sale & { branch_id?: string | null; branch?: { id?: string | null } }) | null)?.branch_id ??
    (sale as (Sale & { branch?: { id?: string | null } }) | null)?.branch?.id ??
    branchId ??
    '',
  );

  const originalFinancialAccountId = useMemo(
    () => sale?.payment_lines?.find((l) => l.financial_account_id)?.financial_account_id ?? null,
    [sale?.payment_lines],
  );

  useEffect(() => {
    if (!saleBranchId) return;
    let active = true;
    const previewAmt = Number(refundPreview?.total ?? 0);
    void financialAccountsAPI
      .paymentSources({
        operation: 'refund',
        branch_id: saleBranchId,
        ...(originalFinancialAccountId ? { original_financial_account_id: String(originalFinancialAccountId) } : {}),
        ...(previewAmt > 0 ? { amount: previewAmt } : {}),
        include_unavailable: true,
      })
      .then((response) => {
        if (active) setRefundSources(extractArray<PaymentSource>(response));
      })
      .catch(() => {
        if (active) setRefundSources([]);
      });
    return () => {
      active = false;
    };
  }, [originalFinancialAccountId, refundPreview?.total, saleBranchId]);

  const isElectronicSale = ['card', 'electronic_wallet', 'instapay', 'vodafone_cash'].includes(
    String(sale?.payment_type ?? '').toLowerCase(),
  );

  useEffect(() => {
    if (isElectronicSale) setCashRefundSource('vault');
  }, [isElectronicSale]);

  const previewItems = useMemo(
    () => (sale?.items ?? []).flatMap((item) => {
      const selected = lines[Number(item.id)];
      return selected?.quantity > 0
        ? [{ sale_item_id: Number(item.id), quantity: selected.quantity }]
        : [];
    }),
    [sale?.items, lines],
  );
  const previewSignature = previewItems.map((item) => `${item.sale_item_id}:${item.quantity}`).join('|');
  const currentRefundPreview = refundPreviewSignature === previewSignature ? refundPreview : null;

  useEffect(() => {
    let active = true;
    setRefundPreview(null);
    setRefundPreviewSignature('');
    setPreviewError('');
    if (!previewItems.length) {
      setPreviewLoading(false);
      return () => { active = false; };
    }

    setPreviewLoading(true);
    const timer = setTimeout(() => {
      void salesAPI.previewPartialRefund(saleId, previewItems)
        .then((response) => {
          if (!active) return;
          if (response.status !== 'success' || !response.data) {
            throw new Error(response.message || 'تعذر احتساب معاينة الاسترداد');
          }
          setRefundPreview(response.data);
          setRefundPreviewSignature(previewSignature);
        })
        .catch((error) => {
          if (active) setPreviewError(normalizeApiError(error).message);
        })
        .finally(() => {
          if (active) setPreviewLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [saleId, previewItems, previewSignature]);

  const styles = useMemo(() => StyleSheet.create({
    emptyText: { ...textStart, color: c.textMuted, fontSize: typography.body },
    itemRow: {
      padding: spacing.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      gap: spacing.sm,
    },
    itemRowSelected: {
      borderColor: c.refund,
      borderWidth: 1.5,
      backgroundColor: c.softDanger,
    },
    itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    itemInfo: { flex: 1, gap: 2 },
    itemName: { fontSize: typography.rowPrimary, fontWeight: '600', color: c.text, ...textStart },
    itemMeta: { fontSize: typography.rowSecondary, color: c.textMuted, ...textStart },
    itemTotal: { fontSize: typography.rowPrimary, fontWeight: '700', color: c.refund },
    itemDetails: { gap: 2 },
    qtyInfo: { fontSize: typography.tiny, color: c.textMuted, ...textStart },
    itemActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xs },
    qtyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    qtyBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qtyBtnDisabled: { backgroundColor: c.disabled, opacity: 0.5 },
    qtyBtnText: { color: c.text, fontSize: typography.h3, fontWeight: '900' },
    qtyInput: {
      width: 60,
      height: 40,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: radius.md,
      textAlign: 'center',
      fontSize: typography.body,
      fontWeight: '700',
      color: c.text,
      backgroundColor: c.surface,
    },
    restockRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    restockLabel: { fontSize: typography.small, color: c.textMuted, ...textStart },
    sourceHint: { ...textStart, color: c.textMuted, fontSize: typography.small, lineHeight: 21 },
  }), [c]);

  if (loading) return <AppScreen title="استرداد جزئي" onBack={navigation.goBack}><AppLoadingState /></AppScreen>;
  if (error || !sale) return <AppScreen title="استرداد جزئي" onBack={navigation.goBack}><AppErrorState message={error || 'لم يتم العثور على البيع'} onRetry={reload} /></AppScreen>;

  const items = (sale.items ?? []) as Record<string, any>[];
  const paymentTypeLower = String(sale?.payment_type ?? '').toLowerCase();
  const requiresCashPayout = (sale as Sale & { refund_requires_cash_payout?: boolean }).refund_requires_cash_payout === true;
  const availableRefundSources = refundSources.filter((source) => source.is_available !== false);
  const selectedRefundSource = availableRefundSources.find((source) => source.id === refundAccountId);
  const hasCashLeg = saleHasCashPaymentLeg(sale);
  const usesDrawerSession =
    (refundMethod === 'cash' && cashRefundSource === 'drawer') ||
    (refundMethod === 'original_account' &&
      !isElectronicSale &&
      (paymentTypeLower === 'cash' || paymentTypeLower === 'wallet' || requiresCashPayout || hasCashLeg)) ||
    (refundMethod === 'alternative_account' && selectedRefundSource?.account_type === 'cash_drawer');

  const getLine = (itemId: number): RefundLine => lines[itemId] ?? { saleItemId: itemId, quantity: 0, restock: true };

  const setQuantity = (itemId: number, qty: number, maxQty: number) => {
    const clamped = Math.max(0, Math.min(qty, maxQty));
    setLines((prev) => ({ ...prev, [itemId]: { ...getLine(itemId), quantity: clamped } }));
  };

  const selectAllAvailable = () => {
    const next: Record<number, RefundLine> = {};
    for (const item of items) {
      const id = Number(item.id);
      const orig = Number(item.quantity ?? 0);
      const refd = Number(item.refunded_quantity ?? 0);
      const avail = item.remaining_quantity != null ? Math.max(0, Number(item.remaining_quantity)) : Math.max(0, orig - refd);
      next[id] = { saleItemId: id, quantity: avail, restock: lines[id]?.restock ?? true };
    }
    setLines(next);
  };

  const clearAllSelected = () => {
    setLines({});
  };

  const toggleRestock = (itemId: number) => {
    setLines((prev) => ({ ...prev, [itemId]: { ...getLine(itemId), restock: !getLine(itemId).restock } }));
  };

  const totalRefund = Number(currentRefundPreview?.total ?? 0);

  const hasItems = items.some((item) => getLine(Number(item.id)).quantity > 0);

  const electronicChannelLabel = (() => {
    const type = String(sale?.payment_type ?? '').toLowerCase();
    if (type === 'instapay') return 'رد عبر إنستا باي';
    if (type === 'electronic_wallet' || type === 'vodafone_cash') return 'رد عبر المحفظة الإلكترونية';
    if (type === 'card') return 'رد عبر البطاقة';
    return 'رد عبر القناة الإلكترونية';
  })();

  const cashSourceOptions = isElectronicSale
    ? [
        { label: 'رد نقدي من درج الوردية', value: 'drawer' },
        { label: electronicChannelLabel, value: 'vault' },
      ]
    : [
        { label: 'من درج الوردية', value: 'drawer' },
        { label: 'من الخزنة', value: 'vault' },
      ];

  const openSubmitConfirm = () => {
    if ((refundMethod === 'alternative_account' || (refundMethod === 'cash' && cashRefundSource === 'vault')) && !refundAccountId) {
      setSubmitNotice({ message: 'اختر الحساب المالي الذي سيُسجّل عليه رد المبلغ.', tone: 'danger' });
      return;
    }
    if (refundMethod === 'alternative_account' && !reason.trim()) {
      setSubmitNotice({ message: 'سبب استخدام الحساب البديل مطلوب.', tone: 'danger' });
      return;
    }
    if (usesDrawerSession && drawerBlocked) {
      setSubmitNotice({ message: 'اختر درجاً مفتوحاً لرد النقد.', tone: 'danger' });
      return;
    }
    if (refundMethod === 'cash' && isElectronicSale && cashRefundSource === 'drawer') {
      setDrawerElectronicConfirmOpen(true);
      return;
    }
    setConfirmOpen(true);
  };

  const methodOptions = [
    { label: 'الحساب الأصلي', value: 'original_account' },
    { label: 'نقدي', value: 'cash' },
    ...(canRefundAlternative && availableRefundSources.length > 0
      ? [{ label: 'حساب بديل', value: 'alternative_account' }]
      : []),
  ];

  const submit = async () => {
    if (submitLockRef.current || submitting) return;
    submitLockRef.current = true;
    if (!clientUuidRef.current) {
      clientUuidRef.current = createUuid();
    }
    setSubmitting(true);
    setSubmitNotice(null);
    try {
      const refundItems = items
        .map((item) => {
          const line = getLine(Number(item.id));
          return { sale_item_id: line.saleItemId, quantity: line.quantity, restock: line.restock };
        })
        .filter((i) => i.quantity > 0);

      const response = await salesAPI.partialRefund(saleId, {
        client_uuid: clientUuidRef.current,
        items: refundItems,
        reason: reason || undefined,
        notes: notes || undefined,
        refund_method: refundMethod,
        ...(refundMethod === 'cash' ? { cash_refund_source: cashRefundSource } : {}),
        ...((refundMethod === 'alternative_account' || (refundMethod === 'cash' && cashRefundSource === 'vault')) && refundAccountId
          ? {
              refund_financial_account_id: refundAccountId,
              refund_channel: selectedRefundSource?.payment_method as any,
              alternative_refund_reason: reason.trim() || undefined,
            }
          : {}),
        ...(usesDrawerSession
          ? await registerMoneyContextFromSession(payoutSession)
          : {}),
      });
      setSubmitNotice({ message: response.message || 'تم تسجيل الاسترداد الجزئي بنجاح', tone: 'success' });
      clientUuidRef.current = null;
      setConfirmOpen(false);
      setDrawerElectronicConfirmOpen(false);
      setLines({});
      setRefundPreview(null);
      setRefundPreviewSignature('');
      setPreviewError('');
      await reload();
      if (saleBranchId) {
        const refundId = Number((response as any)?.data?.id ?? 0) || undefined;
        const printResult = await printSaleReceiptLocal(saleId, saleBranchId, {
          isReprint: true,
          documentTitle: 'مستند مرتجع',
          asRefund: true,
          mode: 'return',
          refundId,
        });
        if (printResult.ok) {
          setSubmitNotice({
            message: `${response.message || 'تم تسجيل الاسترداد الجزئي بنجاح'} — ${printResult.message}`,
            tone: 'success',
          });
        }
      }
    } catch (err) {
      const normalized = normalizeApiError(err);
      const decision = decideRefundClientUuidLifecycle({
        status: normalized.status,
        code: normalized.code,
      });
      if (decision.action === 'clear') {
        clientUuidRef.current = null;
      }
      setSubmitNotice({ message: normalized.message, tone: 'danger' });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <FormScreenLayout
      title="استرداد جزئي"
      onBack={navigation.goBack}
      heroTitle={`فاتورة \u2066${sale.invoice_number ?? `#${saleId}`}\u2069`}
      heroSubtitle={`${sale.customer?.name ?? 'بيع مباشر'} · ${paymentTypeLabel(sale.payment_type)} · الإجمالي الأصلي: ${money(sale.total ?? 0)}`}
      footer={
        <View style={{ ...flexRow, gap: spacing.sm, flex: 1 }}>
          <AppButton
            title="إلغاء"
            variant="secondary"
            onPress={navigation.goBack}
            disabled={submitting}
            style={{ minWidth: 96 }}
          />
          <AppButton
            title={
              !hasItems
                ? 'اختر أصنافًا للاسترداد'
                : usesDrawerSession && drawerBlocked
                  ? 'افتح جلسة درج أو اختر حسابًا بديلًا'
                  : `مراجعة رد ${money(totalRefund)}`
            }
            variant="danger"
            onPress={openSubmitConfirm}
            disabled={!hasItems || submitting || previewLoading || !currentRefundPreview || Boolean(previewError) || (usesDrawerSession && drawerBlocked)}
            loading={submitting}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      {submitNotice ? (
        <AppBanner message={submitNotice.message} tone={submitNotice.tone} onDismiss={() => setSubmitNotice(null)} />
      ) : null}

      <MadarSurface style={{ gap: spacing.sm, backgroundColor: hasItems ? c.softDanger : c.surfaceMuted, borderColor: hasItems ? c.softDangerBorder : c.borderSubtle }}>
        <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
            <View style={{ ...flexRow, alignItems: 'center', gap: 6 }}>
              <AppIcon name="assignment-return" size={16} color={hasItems ? c.danger : c.textMuted} weight="duotone" />
              <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
                الأثر المالي المتوقع للاسترداد
              </Text>
            </View>
            <Text style={styles.sourceHint}>
              {previewLoading
                ? 'جارٍ احتساب المبلغ من الخادم…'
                : hasItems
                  ? 'تقدير مباشر من الخادم · إعادة الصنف للمخزون مستقلة لكل سطر'
                  : 'حدّد الكميات المرتجعة أدناه لاحتساب مبلغ الاسترداد'}
            </Text>
          </View>
          <FinancialValue
            amount={totalRefund}
            currency="ج.م"
            level="large"
            tone={hasItems ? 'negative' : 'muted'}
          />
        </View>
        {previewError ? <Text style={[styles.sourceHint, { color: c.danger }]}>{previewError}</Text> : null}
        {currentRefundPreview ? (
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSubtle }}>
            <AppBadge label={`ضريبة مرتجعة: ${money(currentRefundPreview.tax)}`} tone="neutral" />
            {Number(currentRefundPreview.delivery_fee ?? 0) > 0 ? (
              <AppBadge label={`رسوم توصيل: ${money(currentRefundPreview.delivery_fee)}`} tone="neutral" />
            ) : null}
            {Number(currentRefundPreview.loyalty_points_restored ?? 0) > 0 ? (
              <AppBadge label={`ولاء مستعاد: ${currentRefundPreview.loyalty_points_restored} نقطة`} tone="info" />
            ) : null}
            {Number(currentRefundPreview.service_charge_retained ?? 0) > 0 ? (
              <AppBadge label={`خدمة محتفظ بها: ${money(currentRefundPreview.service_charge_retained)}`} tone="warning" />
            ) : null}
          </View>
        ) : null}
      </MadarSurface>

      <MadarSection title="١ · الأصناف والكميات">
        <FormSection
          title="اختر ما سيتم رده"
          subtitle="الحد المتاح يراعي أي مرتجعات سابقة لهذه الفاتورة"
          icon="assignment-return"
        >
          {items.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
              <AppButton title="تحديد الكل" size="sm" variant="secondary" onPress={selectAllAvailable} />
              {hasItems ? (
                <AppButton title="مسح التحديد" size="sm" variant="secondary" onPress={clearAllSelected} />
              ) : null}
            </View>
          ) : null}
          {items.length === 0 ? (
            <Text style={styles.emptyText}>لا توجد أصناف</Text>
          ) : (
            items.map((item, index) => {
              const itemId = Number(item.id);
              const originalQty = Number(item.quantity ?? 0);
              const refundedQty = Number(item.refunded_quantity ?? 0);
              const availableQty = item.remaining_quantity != null
                ? Math.max(0, Number(item.remaining_quantity))
                : originalQty - refundedQty;
              const line = getLine(itemId);
              const unitPrice = Number(item.unit_price ?? 0);
              const productName = String((item.product as any)?.name ?? item.product_name ?? 'صنف');

              return (
                <View key={String(itemId ?? index)} style={[styles.itemRow, line.quantity > 0 && styles.itemRowSelected]}>
                  <View style={styles.itemHeader}>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName}>{productName}</Text>
                      <Text style={styles.itemMeta}>
                        {`سعر الوحدة: ${money(unitPrice)}`}
                      </Text>
                    </View>
                    <FinancialValue
                      amount={line.quantity * unitPrice}
                      currency="ج.م"
                      level="inline"
                      tone={line.quantity > 0 ? 'negative' : 'muted'}
                    />
                  </View>
                  <View style={styles.itemDetails}>
                    <Text style={styles.qtyInfo}>
                      {`الأصلية: ${numberText(originalQty)} | المستردة: ${numberText(refundedQty)} | المتاحة: ${numberText(availableQty)}`}
                    </Text>
                  </View>
                  <View style={styles.itemActions}>
                    <View style={styles.qtyRow}>
                      <Pressable
                        style={[styles.qtyBtn, (line.quantity <= 0 || availableQty <= 0) && styles.qtyBtnDisabled]}
                        onPress={() => setQuantity(itemId, line.quantity - 1, availableQty)}
                        disabled={line.quantity <= 0 || availableQty <= 0}
                      >
                        <Text style={styles.qtyBtnText}>−</Text>
                      </Pressable>
                      <TextInput
                        style={styles.qtyInput}
                        value={String(line.quantity)}
                        onChangeText={(text) => setQuantity(itemId, Number(text) || 0, availableQty)}
                        keyboardType="number-pad"
                        editable={availableQty > 0}
                      />
                      <Pressable
                        style={[styles.qtyBtn, (line.quantity >= availableQty || availableQty <= 0) && styles.qtyBtnDisabled]}
                        onPress={() => setQuantity(itemId, line.quantity + 1, availableQty)}
                        disabled={line.quantity >= availableQty || availableQty <= 0}
                      >
                        <Text style={styles.qtyBtnText}>+</Text>
                      </Pressable>
                    </View>
                    <View style={styles.restockRow}>
                      <AppSwitch
                        value={line.restock}
                        onValueChange={() => toggleRestock(itemId)}
                        trackColor={{ false: c.border, true: c.primary }}
                        thumbColor={c.surface}
                        disabled={availableQty <= 0}
                        accessibilityLabel="إعادة للمخزون"
                      />
                      <Text style={styles.restockLabel}>إعادة للمخزون</Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </FormSection>
      </MadarSection>

      <MadarSection title="٢ · وجهة رد المبلغ">
        {(sale.payment_lines?.length ?? 0) > 0 ? (
          <MadarSurface style={{ marginBottom: spacing.sm, gap: spacing.xs }}>
            <Text style={[styles.itemName, { fontSize: typography.small }]}>توزيع الدفع الأصلي للفاتورة</Text>
            {sale.payment_lines?.map((line, idx) => (
              <View key={String(line.id ?? line.client_line_id ?? idx)} style={styles.itemHeader}>
                <Text style={styles.sourceHint}>
                  {[line.account_name || paymentTypeLabel(line.payment_method), line.provider_name].filter(Boolean).join(' · ') || 'حساب الدفع'}
                </Text>
                <Text style={[styles.sourceHint, { fontWeight: '700' }]}>{money(line.amount ?? 0)}</Text>
              </View>
            ))}
          </MadarSurface>
        ) : null}
        <FormSection
          title="التوجيه المحاسبي"
          subtitle="اختر أين يُرحَّل الاسترداد"
          icon="account-balance-wallet"
        >
          <AppInput
            label="السبب"
            value={reason}
            onChangeText={setReason}
            required={refundMethod === 'alternative_account'}
            placeholder={
              refundMethod === 'alternative_account'
                ? 'سبب استخدام الحساب البديل (مطلوب)'
                : 'سبب الاسترداد (اختياري)'
            }
          />
          <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} placeholder="ملاحظات إضافية (اختياري)" multiline numberOfLines={3} />
          <AppSelect
            label="طريقة الاسترداد"
            value={refundMethod}
            options={methodOptions}
            onChange={(v) => {
              const next = v as typeof refundMethod;
              setRefundMethod(next);
              setSubmitNotice(null);
              if (next !== 'alternative_account') setRefundAccountId('');
            }}
          />
          {refundMethod === 'cash' ? (
            <AppSelect
              label="مصدر رد النقد"
              value={cashRefundSource}
              options={cashSourceOptions}
              onChange={(v) => setCashRefundSource(v as 'drawer' | 'vault')}
            />
          ) : null}
          {usesDrawerSession ? (
            <>
              <RegisterDrawerSessionPicker
                visible
                required
                saleId={saleId}
                branchId={saleBranchId || null}
                value={payoutSessionId}
                onChange={(id, session) => {
                  setPayoutSessionId(id);
                  setPayoutSession(session);
                }}
                onAvailabilityChange={({ requiredBlocked }) => setDrawerBlocked(requiredBlocked)}
              />
              {drawerBlocked ? (
                <AppBanner
                  tone="warning"
                  message="لا توجد جلسة درج مفتوحة حاليًا لرد النقد؛ افتح جلسة درج أولاً أو اختر «حساب بديل»."
                />
              ) : null}
            </>
          ) : null}
          {refundMethod === 'alternative_account' || (refundMethod === 'cash' && cashRefundSource === 'vault') ? (
            <AppSelect
              label="الحساب المالي للرد"
              value={refundAccountId}
              options={availableRefundSources.map((source) => ({
                label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · '),
                value: source.id,
              }))}
              onChange={setRefundAccountId}
            />
          ) : null}
          {refundSources.some((source) => source.is_available === false) ? (
            <AppBanner message="بعض حسابات الرد غير متاحة حاليًا ولن تُستخدم تلقائيًا." />
          ) : null}
          {refundMethod === 'cash' && isElectronicSale && cashRefundSource === 'drawer' ? (
            <AppBanner message="الرد من الدرج يُخصم من النقد المتوقع؛ ولا يغيّر إجمالي القناة الإلكترونية في التقرير." />
          ) : null}
          {isElectronicSale ? (
            <Text style={styles.sourceHint}>
              الدفع الأصلي إلكتروني — اختر الدرج للرد نقداً أو القناة الإلكترونية للتسوية.
            </Text>
          ) : null}
        </FormSection>
      </MadarSection>

      <MadarSection title="٣ · التأكيد">
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.sourceHint}>
            الخطوة الأخيرة تفتح مراجعة صريحة للأثر المالي قبل التنفيذ.
          </Text>
        </View>
      </MadarSection>

      {submitNotice ? (
        <AppBanner message={submitNotice.message} tone={submitNotice.tone} onDismiss={() => setSubmitNotice(null)} />
      ) : null}

      <ConfirmDialog
        visible={drawerElectronicConfirmOpen}
        title="تأكيد الرد النقدي من الدرج"
        message="هذه الفاتورة دُفعت إلكترونياً. الرد من الدرج يُقلّل النقد المتوقع. هل تريد المتابعة؟"
        confirmLabel="متابعة"
        onConfirm={() => {
          setDrawerElectronicConfirmOpen(false);
          setConfirmOpen(true);
        }}
        onCancel={() => setDrawerElectronicConfirmOpen(false)}
        loading={submitting}
        variant="primary"
      />

      <ConfirmDialog
        visible={confirmOpen}
        title="تأكيد الاسترداد الجزئي"
        message={`الأثر المالي المتوقع: استرداد ${money(totalRefund)} إلى ${
          refundMethod === 'cash' ? (cashRefundSource === 'drawer' ? 'درج الوردية' : 'الخزنة/حساب مالي')
            : refundMethod === 'original_account' ? 'حساب الدفع الأصلي'
              : 'حساب بديل'
        }. الخادم يثبت المبلغ النهائي. هل تؤكد التنفيذ؟`}
        confirmLabel="تنفيذ الاسترداد"
        onConfirm={submit}
        onCancel={() => setConfirmOpen(false)}
        loading={submitting}
      />
    </FormScreenLayout>
  );
}

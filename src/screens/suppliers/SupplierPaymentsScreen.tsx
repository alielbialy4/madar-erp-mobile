import React, { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { supplierPaymentsAPI } from '@/api/supplierPayments';
import { suppliersAPI } from '@/api/suppliers';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDatePicker, AppDateRangePicker, AppInput, AppSelect, AppSwitch } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppBanner, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useListResource } from '@/hooks/useListResource';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText, calendarDateText, dateText, money } from '@/utils/format';
import { canCreateSupplierPayment, canReverseSupplierPayment } from '@/utils/supplierPaymentPermissions';
import { supplierPaymentMethodLabel, supplierVoucherTypeLabel } from '@/utils/supplierPaymentLabels';
import {
  completeIdempotencyAttempt,
  idempotencyKeyForAttempt,
  resolveIdempotencyAttemptAfterError,
} from '@/utils/idempotencyAttempt';
import {
  buildSupplierPaymentCreatePayload,
  buildSupplierPaymentReversePayload,
  isReversibleSupplierPayment,
} from '@/utils/supplierPaymentPayload';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { isCashDrawerPaymentSource, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';

type SupplierPaymentRow = Record<string, unknown> & {
  id?: string | number;
  amount?: string | number | null;
  payment_method?: string | null;
  payment_type?: string | null;
  status?: string | null;
  is_reversed?: boolean | null;
  supplier?: { id?: number; name?: string | null } | null;
  purchase?: { id?: number | string; invoice_number?: string | null } | null;
  vault?: { name?: string | null } | null;
  creator?: { name?: string | null } | null;
  payment_date?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
  notes?: string | null;
  cash_return_required?: boolean | null;
};

function paymentLabel(row: SupplierPaymentRow) {
  const type = row.payment_type;
  if (type === 'credit_allocation' || type === 'balance_settlement') {
    return supplierVoucherTypeLabel(row);
  }
  if (row.payment_method) {
    return supplierPaymentMethodLabel(row.payment_method);
  }
  return type || 'دفعة';
}

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'payment_date:desc' },
  { label: 'الأقدم أولاً', value: 'payment_date:asc' },
  { label: 'الأعلى مبلغاً', value: 'amount:desc' },
  { label: 'الأقل مبلغاً', value: 'amount:asc' },
];

const METHOD_CHIPS = [
  { label: 'الكل', value: '' },
  { label: 'نقدي', value: 'cash' },
  { label: 'تحويل بنكي', value: 'bank_transfer' },
  { label: 'بطاقة', value: 'card' },
  { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
  { label: 'إنستا باي', value: 'instapay' },
  { label: 'بوابة دفع', value: 'payment_gateway' },
  { label: 'أخرى', value: 'other' },
];

import { todayLocalDateString } from '@/utils/dateLocal';

function todayIsoDate() {
  return todayLocalDateString();
}

export function SupplierPaymentsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const styles = useMemo(() => createStyles(c), [c]);
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchStore((s) => s.activeBranch?.id);
  const canPay = canCreateSupplierPayment(user);
  const canReverse = canReverseSupplierPayment(user);

  const [methodFilter, setMethodFilter] = useState('');
  const [filterSupplierId, setFilterSupplierId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortChoice, setSortChoice] = useState('payment_date:desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterSuppliers, setFilterSuppliers] = useState<{ label: string; value: string }[]>([
    { label: 'كل الموردين', value: '' },
  ]);

  React.useEffect(() => {
    suppliersAPI
      .getAll({ per_page: 200 })
      .then((res) => {
        const list = extractArray<{ id: number; name: string }>(res);
        setFilterSuppliers([
          { label: 'كل الموردين', value: '' },
          ...list.map((s) => ({ label: String(s.name ?? s.id), value: String(s.id) })),
        ]);
      })
      .catch(() => {});
  }, []);

  const activeFilterCount = useMemo(
    () => [filterSupplierId, fromDate, toDate, methodFilter, sortChoice !== 'payment_date:desc' ? sortChoice : ''].filter(Boolean).length,
    [filterSupplierId, fromDate, methodFilter, sortChoice, toDate],
  );

  const listParams = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      per_page: 20,
      sort_by,
      sort_dir,
      ...(methodFilter ? { payment_method: methodFilter } : {}),
      ...(filterSupplierId ? { supplier_id: filterSupplierId } : {}),
      ...(fromDate ? { date_from: fromDate } : {}),
      ...(toDate ? { date_to: toDate } : {}),
    };
  }, [filterSupplierId, fromDate, methodFilter, sortChoice, toDate]);
  const [serverSummary, setServerSummary] = useState<{
    cash_payments_total?: number;
    credit_allocations_total?: number;
    balance_settlements_total?: number;
  } | null>(null);

  const fetchPayments = useCallback(async (params?: Record<string, unknown>) => {
    const res = await supplierPaymentsAPI.getAll(params);
    const envelope = res as unknown as {
      summary?: {
        cash_payments_total?: number;
        credit_allocations_total?: number;
        balance_settlements_total?: number;
      };
    };
    if (envelope?.summary) {
      setServerSummary(envelope.summary);
    }
    return res;
  }, []);

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<SupplierPaymentRow>(
    fetchPayments,
    listParams,
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([]);
  const [paymentSources, setPaymentSources] = useState<PaymentSource[]>([]);
  const [unpaidPurchases, setUnpaidPurchases] = useState<{ label: string; value: string }[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [purchaseId, setPurchaseId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [drawerSessionId, setDrawerSessionId] = useState('');
  const [drawerSession, setDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayIsoDate());
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const createIdempotencyRef = useRef<{ current: string | null }>({ current: null });

  const [reverseTarget, setReverseTarget] = useState<SupplierPaymentRow | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseConfirm, setReverseConfirm] = useState(false);
  const [reverseNeedsCashReturn, setReverseNeedsCashReturn] = useState(false);
  const [reverseCashReturned, setReverseCashReturned] = useState(false);
  const [reverseCashReturnRef, setReverseCashReturnRef] = useState('');
  const [reverseError, setReverseError] = useState<string | null>(null);
  const reverseIdempotencyRef = useRef<{ current: string | null }>({ current: null });

  const summary = useMemo(() => {
    if (serverSummary) {
      return {
        cash: Number(serverSummary.cash_payments_total ?? 0),
        credit: Number(serverSummary.credit_allocations_total ?? 0),
        settlements: Number(serverSummary.balance_settlements_total ?? 0),
      };
    }
    const nonCashTypes = new Set(['credit_allocation', 'balance_settlement']);
    return items.reduce<{ cash: number; credit: number; settlements: number }>(
      (acc, row) => {
        const value = Number(row.amount ?? 0);
        if (row.payment_type === 'credit_allocation') acc.credit += value;
        else if (row.payment_type === 'balance_settlement') acc.settlements += value;
        else if (!nonCashTypes.has(String(row.payment_type ?? ''))) acc.cash += value;
        return acc;
      },
      { cash: 0, credit: 0, settlements: 0 },
    );
  }, [items, serverSummary]);

  React.useEffect(() => {
    if (!createOpen || !supplierId) {
      setUnpaidPurchases([]);
      setPurchaseId('');
      return;
    }
    let alive = true;
    supplierPaymentsAPI
      .unpaidPurchases(supplierId, branchId ? { branch_id: branchId } : undefined)
      .then((res) => {
        if (!alive) return;
        const rows = extractArray<Record<string, unknown>>(res);
        setUnpaidPurchases([
          { label: 'دفعة عامة على الحساب (بدون ربط بفاتورة)', value: '' },
          ...rows.map((p) => ({
            label: `${String(p.invoice_number ?? `#${p.id}`)} · متبقي ${money(Number(p.remaining ?? p.balance ?? p.total ?? 0))}`,
            value: String(p.id),
          })),
        ]);
      })
      .catch(() => {
        if (alive) setUnpaidPurchases([]);
      });
    return () => {
      alive = false;
    };
  }, [branchId, createOpen, supplierId]);

  const loadCreateOptions = useCallback(async () => {
    try {
      const [supRes, srcRes] = await Promise.all([
        suppliersAPI.getAll({ per_page: 200 }),
        financialAccountsAPI.paymentSources({
          operation: 'supplier_payment',
          branch_id: branchId ?? undefined,
          include_unavailable: true,
        }),
      ]);
      setSuppliers(
        extractArray<{ id: number; name: string }>(supRes).map((s) => ({
          id: Number(s.id),
          name: String(s.name ?? s.id),
        })),
      );
      const sources = extractArray<PaymentSource>(srcRes).filter((s) => s.is_available !== false);
      setPaymentSources(sources);
      setAccountId((prev) => {
        if (prev && sources.some((s) => String(s.id) === prev)) return prev;
        const preferred = sources.find((s) => s.is_default) ?? sources[0];
        return preferred?.id ? String(preferred.id) : '';
      });
    } catch {
      setSuppliers([]);
      setPaymentSources([]);
    }
  }, [branchId]);

  const openCreate = useCallback(() => {
    setCreateOpen(true);
    setAmount('');
    setPurchaseId('');
    setDrawerSessionId('');
    setDrawerSession(null);
    setDrawerBlocked(false);
    setPaymentDate(todayIsoDate());
    setReferenceNo('');
    setNotes('');
    setCreateError(null);
    createIdempotencyRef.current.current = null;
    void loadCreateOptions();
  }, [loadCreateOptions]);

  const submitCreate = async () => {
    const source = paymentSources.find((s) => String(s.id) === accountId);
    const usesDrawer = isCashDrawerPaymentSource(source);
    if (usesDrawer && drawerBlocked) {
      setCreateError('اختر جلسة درج مفتوحة للصرف من درج النقدية');
      return;
    }
    const built = buildSupplierPaymentCreatePayload({
      supplierId,
      amount,
      paymentDate,
      financialAccountId: accountId,
      branchId: source?.branch_id ?? branchId ?? null,
      linkedVaultId: source?.linked_vault_id,
      paymentMethod: source?.payment_method,
      purchaseId: purchaseId || undefined,
      referenceNo,
      notes,
      clientUuid: idempotencyKeyForAttempt(createIdempotencyRef.current),
    });
    if (!built.ok) {
      const messages = {
        missing_supplier: 'اختر المورد',
        invalid_amount: 'أدخل مبلغاً موجباً',
        missing_account: 'اختر حساب الدفع',
        missing_date: 'اختر تاريخ الدفع',
      } as const;
      setCreateError(messages[built.error]);
      return;
    }
    setBusy(true);
    setCreateError(null);
    try {
      const sessionFields = usesDrawer ? await registerMoneyContextFromSession(drawerSession) : {};
      await supplierPaymentsAPI.create({
        ...built.payload,
        ...sessionFields,
      });
      completeIdempotencyAttempt(createIdempotencyRef.current);
      toast.success('تم تسجيل دفعة المورد');
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(createIdempotencyRef.current, normalized);
      setCreateError(normalized.message);
      toast.error(normalized.message);
    } finally {
      setBusy(false);
    }
  };

  const submitReverse = async () => {
    if (!reverseTarget?.id) return;
    const cashReq = Boolean(reverseTarget.cash_return_required) || reverseNeedsCashReturn;
    const built = buildSupplierPaymentReversePayload({
      reason: reverseReason,
      clientUuid: idempotencyKeyForAttempt(reverseIdempotencyRef.current),
      cashReturnRequired: cashReq,
      cashReturned: reverseCashReturned,
      cashReturnReference: reverseCashReturnRef,
    });
    if (!built.ok) {
      setReverseError(
        built.error === 'cash_return_required'
          ? 'يجب تأكيد استرداد النقدية للخزنة قبل عكس هذه الدفعة النقدية'
          : 'سبب العكس مطلوب (٣ أحرف على الأقل)',
      );
      return;
    }
    if (!reverseConfirm) {
      setReverseConfirm(true);
      return;
    }
    setBusy(true);
    setReverseError(null);
    try {
      await supplierPaymentsAPI.reverse(String(reverseTarget.id), built.payload);
      completeIdempotencyAttempt(reverseIdempotencyRef.current);
      toast.success('تم عكس الدفعة');
      setReverseTarget(null);
      setReverseConfirm(false);
      setReverseNeedsCashReturn(false);
      setReverseCashReturned(false);
      setReverseCashReturnRef('');
      setReverseReason('');
      await refresh();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(reverseIdempotencyRef.current, normalized);
      if (normalized.code === 'cash_return_required' || String(normalized.message).includes('cash_return')) {
        setReverseNeedsCashReturn(true);
        setReverseConfirm(false);
      }
      setReverseError(normalized.message);
      toast.error(normalized.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen
      title="دفعات الموردين"
      subtitle="سندات الدفع والتسويات والعكس"
      scroll={false}
      onBack={navigation.goBack}
      headerRight={
        <View style={{ ...flexRow, gap: spacing.xs }}>
          <AppButton
            title={activeFilterCount > 0 ? `الفلاتر (${activeFilterCount})` : 'الفلاتر'}
            variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
            size="sm"
            onPress={() => setFilterOpen(true)}
          />
          {canPay ? <AppButton title="دفعة جديدة" size="sm" onPress={openCreate} /> : null}
          <AppButton title="الموردون" variant="secondary" size="sm" onPress={() => navigation.navigate('Suppliers')} />
        </View>
      }
    >
      <View style={styles.stats}>
        <MetricBlock label="دفع من الخزنة" value={money(summary.cash)} level="B" tone="positive" style={styles.stat} />
        <MetricBlock label="رصيد دائن" value={money(summary.credit)} level="B" tone="info" style={styles.stat} />
        <MetricBlock label="تسويات" value={money(summary.settlements)} level="B" tone="warning" style={styles.stat} />
      </View>

      <View style={styles.filters}>
        {METHOD_CHIPS.map((opt) => (
          <AppChip
            key={opt.value || 'all'}
            label={opt.label}
            active={methodFilter === opt.value}
            onPress={() => setMethodFilter(opt.value)}
          />
        ))}
      </View>

      <MadarSection title="إجراء مالي">
        <MadarSurface>
          <Text style={styles.meta}>
            إنشاء دفعة عامة من هذه الشاشة يسجل السند على الحساب المالي المختار مع حماية تلقائية من تكرار الترحيل. التسوية المختلطة وتخصيص الرصيد الدائن تتم من ملف المورد أو الفاتورة.
          </Text>
          {canPay ? (
            <AppButton title="إنشاء دفعة مورد" onPress={openCreate} style={{ marginTop: spacing.sm }} />
          ) : null}
        </MadarSurface>
      </MadarSection>

      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد دفعات موردين"
        emptyCtaLabel={canPay ? 'دفعة جديدة' : undefined}
        onEmptyCta={canPay ? openCreate : undefined}
        keyExtractor={(item, index) => `${asText(item.id, 'row')}-${index}`}
        renderItem={({ item }) => {
          const reversed = !isReversibleSupplierPayment(item);
          return (
            <MadarSurface style={styles.card}>
              <View style={styles.cardTop}>
                <AppBadge
                  label={reversed ? 'معكوسة' : paymentLabel(item)}
                  tone={reversed ? 'danger' : item.payment_type === 'balance_settlement' ? 'warning' : 'info'}
                />
                <Text style={styles.amount}>{money(item.amount ?? 0)}</Text>
              </View>
              <Text style={styles.title}>{item.supplier?.name ?? 'مورد غير محدد'}</Text>
              <Text style={styles.meta}>
                {item.purchase ? `فاتورة #${item.purchase.invoice_number ?? item.purchase.id}` : 'على الحساب'}
                {' • '}
                {item.vault?.name ?? 'بدون خزنة'}
              </Text>
              <Text style={styles.meta}>
                {item.payment_date ? calendarDateText(item.payment_date) : dateText(item.paid_at ?? item.created_at)} • بواسطة {item.creator?.name ?? '—'}
              </Text>
              {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
              {canReverse && !reversed ? (
                <AppButton
                  title="عكس الدفعة"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    reverseIdempotencyRef.current.current = null;
                    setReverseReason('');
                    setReverseConfirm(false);
                    setReverseNeedsCashReturn(Boolean(item.cash_return_required));
                    setReverseCashReturned(false);
                    setReverseCashReturnRef('');
                    setReverseError(null);
                    setReverseTarget(item);
                  }}
                />
              ) : null}
            </MadarSurface>
          );
        }}
      />

      <AppBottomSheet visible={createOpen} onClose={() => !busy && setCreateOpen(false)} title="دفعة مورد جديدة">
        <View style={{ gap: spacing.md }}>
          <AppSelect
            label="المورد"
            value={supplierId}
            options={suppliers.map((s) => ({ label: s.name, value: String(s.id) }))}
            onChange={setSupplierId}
          />
          {unpaidPurchases.length > 1 ? (
            <AppSelect
              label="ربط بفاتورة شراء (اختياري)"
              value={purchaseId}
              options={unpaidPurchases}
              onChange={setPurchaseId}
            />
          ) : null}
          <AppSelect
            label="حساب الدفع"
            value={accountId}
            options={paymentSources.map((s) => ({
              label: [s.name, s.provider_name, s.masked_identifier].filter(Boolean).join(' - ') || s.id,
              value: String(s.id),
            }))}
            onChange={setAccountId}
          />
          {isCashDrawerPaymentSource(paymentSources.find((s) => String(s.id) === accountId)) ? (
            <RegisterDrawerSessionPicker
              visible={createOpen}
              required
              branchId={branchId ?? null}
              value={drawerSessionId}
              onChange={(sid, session) => {
                setDrawerSessionId(sid);
                setDrawerSession(session);
              }}
              onAvailabilityChange={({ requiredBlocked }) => setDrawerBlocked(requiredBlocked)}
            />
          ) : null}
          <AppInput label="المبلغ" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <AppDatePicker label="تاريخ الدفع" value={paymentDate} onChange={setPaymentDate} />
          <AppInput label="المرجع" value={referenceNo} onChangeText={setReferenceNo} />
          <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} />
          {createError ? <AppBanner tone="danger" message={createError} /> : null}
          <AppButton title="حفظ الدفعة" loading={busy} onPress={() => void submitCreate()} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={Boolean(reverseTarget)}
        onClose={() => {
          if (busy) return;
          setReverseTarget(null);
          setReverseConfirm(false);
        }}
        title="عكس دفعة المورد"
      >
        <View style={{ gap: spacing.md }}>
          <Text style={styles.meta}>
            {reverseTarget?.supplier?.name ?? 'مورد'} · {money(reverseTarget?.amount ?? 0)}
          </Text>
          <AppInput
            label="سبب العكس"
            value={reverseReason}
            onChangeText={(v) => {
              setReverseReason(v);
              setReverseConfirm(false);
            }}
            multiline
          />
          {Boolean(reverseTarget?.cash_return_required) || reverseNeedsCashReturn ? (
            <>
              <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
                <Text style={[styles.meta, { flex: 1 }]}>تم استرداد النقدية فعلياً للخزنة</Text>
                <AppSwitch
                  value={reverseCashReturned}
                  onValueChange={(val) => {
                    setReverseCashReturned(val);
                    setReverseConfirm(false);
                  }}
                />
              </View>
              <AppInput
                label="مرجع استرداد النقدية (اختياري)"
                value={reverseCashReturnRef}
                onChangeText={setReverseCashReturnRef}
              />
            </>
          ) : null}
          {reverseError ? <AppBanner tone="danger" message={reverseError} /> : null}
          <AppButton
            title={reverseConfirm ? 'تأكيد العكس نهائياً' : 'متابعة'}
            variant={reverseConfirm ? 'danger' : 'primary'}
            loading={busy}
            onPress={() => void submitReverse()}
          />
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="تصفية دفعات الموردين">
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <AppSelect
            label="المورد"
            value={filterSupplierId}
            options={filterSuppliers}
            onChange={setFilterSupplierId}
          />
          <AppSelect
            label="الترتيب"
            value={sortChoice}
            options={SORT_OPTIONS}
            onChange={setSortChoice}
          />
          <AppDateRangePicker
            title="فترة الدفع"
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح الفلاتر"
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => {
                setFilterSupplierId('');
                setFromDate('');
                setToDate('');
                setMethodFilter('');
                setSortChoice('payment_date:desc');
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 1 }} onPress={() => setFilterOpen(false)} />
          </View>
        </View>
      </AppBottomSheet>

    </AppScreen>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    stats: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
    filters: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.xs,
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.sm,
    },
    stat: { flex: 1, minWidth: 130 },
    card: { gap: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.sm },
    cardTop: { ...flexRow, justifyContent: 'space-between', alignItems: 'center' },
    title: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body },
    meta: { ...textStart, color: c.textMuted, fontSize: typography.small },
    notes: { ...textStart, color: c.textCaption, fontSize: typography.tiny },
    amount: { color: c.success, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body },
  });
}

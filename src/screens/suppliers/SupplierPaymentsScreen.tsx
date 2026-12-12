import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { supplierPaymentsAPI } from '@/api/supplierPayments';
import { suppliersAPI } from '@/api/suppliers';
import { AppBottomSheet, AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDatePicker, AppDateRangePicker, AppIcon, AppInput, AppSelect, AppSwitch } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FinancialValue, MadarSurface, MetricBlock } from '@/components/madar';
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
import { radius, spacing } from '@/constants/spacing';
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
      noHeader
      scroll={false}
      contentStyle={{ padding: 0, gap: 0 }}
    >
      <View style={{ maxWidth: 1280, width: '100%', alignSelf: 'center', flex: 1 }}>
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
          header={
            <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.md }}>
              <ModuleHeader
                eyebrow="المشتريات والمالية"
                title="دفعات الموردين"
                subtitle="سندات الصرف وتخصيص الرصيد الدائن وعكس المدفوعات."
                onBack={navigation.goBack}
                onRefresh={() => void refresh()}
                refreshing={refreshing}
                compact
                actions={
                  <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
                    {canPay ? (
                      <AppButton title="دفعة جديدة" leftIcon="add" variant="primary" size="sm" onPress={openCreate} />
                    ) : null}
                    <AppButton title="الموردون" leftIcon="local-shipping" variant="secondary" size="sm" onPress={() => navigation.navigate('Suppliers')} />
                  </View>
                }
              />

              <View style={styles.stats}>
                <MetricBlock label="دفع من الخزنة" value={summary.cash} currency="ج.م" level="B" tone="positive" style={styles.stat} />
                <MetricBlock label="رصيد دائن مخصّص" value={summary.credit} currency="ج.م" level="B" tone="info" style={styles.stat} />
                <MetricBlock label="تسويات رصيد" value={summary.settlements} currency="ج.م" level="B" tone="warning" style={styles.stat} />
              </View>

              <MadarSurface style={{ gap: spacing.sm }}>
                <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs + 2, flexGrow: 1 }}>
                    {METHOD_CHIPS.map((opt) => (
                      <AppChip
                        key={opt.value || 'all'}
                        label={opt.label}
                        active={methodFilter === opt.value}
                        onPress={() => setMethodFilter(opt.value)}
                      />
                    ))}
                  </ScrollView>
                  <AppButton
                    title={activeFilterCount > 0 ? `الفلاتر (${activeFilterCount})` : 'الفلاتر'}
                    variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
                    size="sm"
                    leftIcon="tune"
                    onPress={() => setFilterOpen(true)}
                  />
                </View>
              </MadarSurface>

              <AppBanner
                tone="info"
                message="إنشاء دفعة عامة يسجل السند على الحساب المالي المختار مع حماية تلقائية من تكرار الترحيل. التسوية المختلطة وتخصيص الرصيد الدائن تتم من ملف المورد أو الفاتورة."
              />
            </View>
          }
          renderItem={({ item }) => {
            const reversed = !isReversibleSupplierPayment(item);
            const invRef = item.purchase ? String(item.purchase.invoice_number ?? item.purchase.id) : null;
            return (
              <MadarSurface style={styles.card}>
                <View style={{ ...flexRow, alignItems: 'center', gap: spacing.md }}>
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: radius.lg,
                      backgroundColor: reversed ? c.softDanger : c.softSuccess,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <AppIcon
                      name={reversed ? 'history' : 'payments'}
                      size={20}
                      color={reversed ? c.danger : c.success}
                      weight="duotone"
                    />
                  </View>

                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs + 2, flexWrap: 'wrap' }}>
                      <Text style={styles.title} numberOfLines={1}>
                        {item.supplier?.name ?? 'مورد غير محدد'}
                      </Text>
                      <AppBadge
                        label={reversed ? 'معكوسة' : paymentLabel(item)}
                        tone={reversed ? 'danger' : item.payment_type === 'balance_settlement' ? 'warning' : 'info'}
                        dot
                      />
                    </View>
                    <Text style={styles.meta} numberOfLines={1}>
                      {[
                        invRef ? `فاتورة \u2066#${invRef}\u2069` : 'دفعة على الحساب',
                        item.vault?.name ? `\u2066${item.vault.name}\u2069` : 'بدون خزنة',
                        item.payment_date ? calendarDateText(item.payment_date) : dateText(item.paid_at ?? item.created_at),
                        item.creator?.name ? `بواسطة ${item.creator.name}` : null,
                      ]
                        .filter(Boolean)
                        .join('\u200F • \u200F')}
                    </Text>
                    {item.notes ? <Text style={styles.notes} numberOfLines={2}>{item.notes}</Text> : null}
                  </View>

                  <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
                    <FinancialValue
                      amount={Number(item.amount ?? 0)}
                      currency="ج.م"
                      level="value"
                      tone={reversed ? 'muted' : 'positive'}
                    />
                    {canReverse && !reversed ? (
                      <AppButton
                        title="عكس الدفعة"
                        variant="dangerGhost"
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
                  </View>
                </View>
              </MadarSurface>
            );
          }}
        />
      </View>

      <AppBottomSheet
        visible={createOpen}
        onClose={() => !busy && setCreateOpen(false)}
        title="دفعة مورد جديدة"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="secondary" disabled={busy} onPress={() => setCreateOpen(false)} style={{ flex: 1 }} />
            <AppButton title="حفظ الدفعة" loading={busy} onPress={() => void submitCreate()} style={{ flex: 1.4 }} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppSelect
            label="المورد *"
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
            label="حساب الدفع *"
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
          <View style={{ ...flexRow, gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <AppInput label="المبلغ *" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <AppDatePicker label="تاريخ الدفع *" value={paymentDate} onChange={setPaymentDate} />
            </View>
          </View>
          <AppInput label="رقم المرجع (اختياري)" value={referenceNo} onChangeText={setReferenceNo} />
          <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} />
          {createError ? <AppBanner tone="danger" message={createError} /> : null}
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
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              disabled={busy}
              onPress={() => {
                setReverseTarget(null);
                setReverseConfirm(false);
              }}
              style={{ flex: 1 }}
            />
            <AppButton
              title={reverseConfirm ? 'تأكيد العكس نهائياً' : 'متابعة'}
              variant={reverseConfirm ? 'danger' : 'primary'}
              loading={busy}
              onPress={() => void submitReverse()}
              style={{ flex: 1.4 }}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <Text style={styles.meta}>
            {reverseTarget?.supplier?.name ?? 'مورد'} · {money(reverseTarget?.amount ?? 0)}
          </Text>
          <AppInput
            label="سبب العكس *"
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
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="تصفية دفعات الموردين"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح الفلاتر"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                setFilterSupplierId('');
                setFromDate('');
                setToDate('');
                setMethodFilter('');
                setSortChoice('payment_date:desc');
                setFilterOpen(false);
              }}
            />
            <AppButton title="تطبيق الفلاتر" style={{ flex: 1.3 }} onPress={() => setFilterOpen(false)} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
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

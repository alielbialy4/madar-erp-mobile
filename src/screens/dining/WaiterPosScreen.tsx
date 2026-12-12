import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { flexRow } from '@/constants/layout';
import { waiterAPI, type WaiterPaymentType } from '@/api/waiter';
import { diningAPI } from '@/api/dining';
import { financialAccountsAPI } from '@/api/financialAccounts';
import { kitchenPrintJobsAPI } from '@/api/kitchenPrintJobs';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { shiftsAPI } from '@/api/shifts';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import { WaiterOrderViewSheet } from '@/components/waiter/WaiterOrderViewSheet';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FinancialValue, MadarSurface } from '@/components/madar';
import { WaiterOrderPickerSheet } from '@/components/waiter/WaiterOrderPickerSheet';
import { WaiterTablesGrid, type WaiterTableRow } from '@/components/waiter/WaiterTablesGrid';
import { useWaiterCart } from '@/hooks/useWaiterCart';
import { extractArray } from '@/utils/data';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { waiterLinesToApiItems } from '@/utils/waiterCartApi';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { usePosStore } from '@/store/posStore';
import { hasPermission } from '@/utils/permissions';
import { availablePaymentAccounts, buildCanonicalPaymentLine, defaultPaymentAccount, resolvePosCashTarget } from '@/utils/paymentAccounts';
import { registerMoneyContextFields, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';
import { createUuid } from '@/utils/uuid';
import type { FinancialAccount } from '@/types/api';

function tableDisplayName(table: WaiterTableRow): string {
  const linked = table.linked_table_sources ?? [];
  if (linked.length === 0) return table.name;
  return [table.name, ...linked.map((l) => l.name)].join(' + ');
}

export function WaiterPosScreen({ navigation }: { navigation: any }) {
  const isFocused = useIsFocused();
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const catalogProducts = usePosStore((s) => s.products);
  const catalogAccounts = usePosStore((s) => s.financialAccounts);
  const catalogCustomers = usePosStore((s) => s.customers);
  const catalogSettings = usePosStore((s) => s.catalogSettings);
  const loadCatalog = usePosStore((s) => s.loadCatalog);
  const [tables, setTables] = useState<WaiterTableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [hasActiveRegisterSession, setHasActiveRegisterSession] = useState(false);
  const [shiftVaultId, setShiftVaultId] = useState<string | null>(null);

  const [selected, setSelected] = useState<WaiterTableRow | null>(null);
  const [sheetMode, setSheetMode] = useState<'create' | 'add' | 'view' | null>(null);
  const {
    cart,
    clearCart,
    addProduct,
    updateQuantity,
    removeLine,
    setLineNotes,
  } = useWaiterCart();
  const [activeOrder, setActiveOrder] = useState<Record<string, unknown> | null>(null);
  const [orderNotes, setOrderNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [settleConfirm, setSettleConfirm] = useState(false);
  const [settlePaid, setSettlePaid] = useState('');
  const [settlePaymentType, setSettlePaymentType] = useState<WaiterPaymentType>('cash');
  const [settleAccountId, setSettleAccountId] = useState('');
  const [settleReference, setSettleReference] = useState('');
  const [settleCustomerId, setSettleCustomerId] = useState('');
  const [drawerSessionId, setDrawerSessionId] = useState('');
  const [drawerSession, setDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);
  const toast = useToast();

  const canReprintKitchen = useMemo(
    () => hasPermission(user, ['manage_kitchen', 'access_admin_routes']),
    [user],
  );
  const registerMode = String(
    (activeBranch?.settings as Record<string, unknown> | undefined)?.register_mode ??
      (catalogSettings as Record<string, unknown> | undefined)?.register_mode ??
      'legacy_shared_drawer',
  );
  const canOpenOrUsePosSession = useMemo(
    () => hasPermission(user, ['open_register_session', 'access_admin_routes']),
    [user],
  );
  const multiRegisterBlockedForWaiter =
    registerMode === 'multi_register' && !hasActiveRegisterSession && !canOpenOrUsePosSession;

  const effectiveAccounts = accounts.length > 0 ? accounts : catalogAccounts;
  const nonCashAccountMethods = new Set(['card', 'instapay', 'electronic_wallet', 'bank_transfer']);
  const eligibleSettleAccounts = useMemo(
    () =>
      nonCashAccountMethods.has(settlePaymentType)
        ? availablePaymentAccounts(effectiveAccounts, settlePaymentType)
        : [],
    [effectiveAccounts, settlePaymentType],
  );

  useEffect(() => {
    if (!isFocused) return;
    if (catalogProducts.length === 0 || catalogAccounts.length === 0) {
      void loadCatalog();
    }
    void registerMoneyContextFields()
      .then((ctx) => setHasActiveRegisterSession(Boolean(ctx.register_session_id)))
      .catch(() => setHasActiveRegisterSession(false));
    if (activeBranch?.id) {
      void shiftsAPI
        .current(activeBranch.id)
        .then((res) => setShiftVaultId((res.data as { vault_id?: string | null } | null)?.vault_id ?? null))
        .catch(() => setShiftVaultId(null));
      void financialAccountsAPI
        .available({ branch_id: activeBranch.id, capability: 'sales' })
        .then((res) => {
          const list = extractArray<FinancialAccount>(res);
          if (list.length > 0) setAccounts(list);
        })
        .catch(() => {});
    }
  }, [activeBranch?.id, catalogAccounts.length, catalogProducts.length, isFocused, loadCatalog]);

  const pickerOpen = sheetMode === 'create' || sheetMode === 'add';

  const loadTables = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await waiterAPI.getTables();
      setTables(extractArray<WaiterTableRow>(res));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isFocused) return;
    void loadTables();
    const t = setInterval(() => void loadTables({ silent: true }), 30000);
    return () => clearInterval(t);
  }, [loadTables, isFocused]);

  const closePicker = () => {
    setSheetMode(null);
    setOrderNotes('');
    clearCart();
  };

  const closeView = () => {
    setSheetMode(null);
    setSelected(null);
    setActiveOrder(null);
  };

  const openTable = async (table: WaiterTableRow) => {
    setSelected(table);
    setMessage(null);
    if (table.status === 'available') {
      clearCart();
      setSheetMode('create');
      return;
    }
    if (table.status === 'reserved' || table.status === 'closed') {
      setSheetMode(null);
      setActiveOrder(null);
      setMessage(
        table.status === 'reserved'
          ? 'الطاولة محجوزة — لا يمكن فتح طلب جديد.'
          : 'الطاولة مغلقة.',
      );
      return;
    }
    if (table.status === 'occupied' && table.current_order?.id) {
      setSheetMode('view');
      setActiveOrder(null);
      try {
        const res = await waiterAPI.showOrder(table.current_order.id);
        const order = (res.data as Record<string, unknown>) ?? null;
        setActiveOrder(order);
        setSettlePaid(String(order?.total ?? table.current_order.total ?? 0));
      } catch (err) {
        setMessage(normalizeApiError(err).message);
      }
      return;
    }
    setMessage('الطاولة غير متاحة لطلب جديد.');
  };

  const handleReleasedTable = useCallback((tableId: string) => {
    if (selected?.id === tableId) {
      setSheetMode(null);
      setSelected(null);
      setActiveOrder(null);
    }
  }, [selected?.id]);

  const submitCreate = async () => {
    if (!selected || cart.length === 0) return;
    setBusy(true);
    try {
      const res = await waiterAPI.createOrder({
        table_id: selected.id,
        price_defining_options_version: 1,
        order_type: 'dine_in',
        items: waiterLinesToApiItems(cart, catalogProducts),
        ...(orderNotes.trim() ? { notes: orderNotes.trim() } : {}),
      });
      const saleId = Number((res.data as Record<string, unknown>)?.id);
      try {
        await diningAPI.dispatchKitchen(selected.id, { client_op_id: createUuid() });
      } catch {
        if (canReprintKitchen && Number.isFinite(saleId) && saleId > 0) {
          await kitchenPrintJobsAPI.reprintOrder(saleId).catch(() => {});
        }
      }
      setMessage('تم إنشاء الطلب وإرساله للمطبخ');
      closePicker();
      setSelected(null);
      await loadTables();
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const submitAddItems = async () => {
    if (!selected?.current_order?.id || cart.length === 0) return;
    setBusy(true);
    try {
      await waiterAPI.addToOrder(selected.current_order.id, waiterLinesToApiItems(cart, catalogProducts));
      setMessage('تمت إضافة الأصناف');
      clearCart();
      setSheetMode('view');
      const res = await waiterAPI.showOrder(selected.current_order.id);
      const updatedOrder = (res.data as Record<string, unknown>) ?? null;
      setActiveOrder(updatedOrder);
      if (updatedOrder?.total != null) {
        setSettlePaid(String(updatedOrder.total));
      }
      try {
        await diningAPI.dispatchKitchen(selected.id, { client_op_id: createUuid() });
      } catch {
        if (canReprintKitchen) {
          await kitchenPrintJobsAPI.reprintOrder(selected.current_order.id).catch(() => {});
        }
      }
      await loadTables();
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const sendKitchen = async () => {
    const tableId = selected?.id;
    const saleId = Number(activeOrder?.id ?? selected?.current_order?.id);
    if (!tableId && !saleId) return;
    setBusy(true);
    try {
      if (tableId) {
        await diningAPI.dispatchKitchen(tableId, { client_op_id: createUuid() });
      } else if (canReprintKitchen && saleId) {
        await kitchenPrintJobsAPI.reprintOrder(saleId);
      }
      setMessage('تم إرسال تذكرة المطبخ');
      toast.success('تم إرسال تذكرة المطبخ');
    } catch (err) {
      setMessage(normalizeApiError(err).message);
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const markServed = async () => {
    const orderId = Number(activeOrder?.id ?? selected?.current_order?.id);
    if (!orderId) return;
    setBusy(true);
    try {
      await waiterAPI.updateOrderStatus(orderId, 'served');
      toast.success('تم تأكيد تقديم الطلب');
      setMessage('تم تأكيد تقديم الطلب');
      const res = await waiterAPI.showOrder(orderId);
      setActiveOrder((res.data as Record<string, unknown>) ?? null);
      await loadTables();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setMessage(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const openSettleSheet = () => {
    const orderTotal = Number(activeOrder?.total ?? selected?.current_order?.total ?? 0);
    setSettlePaymentType('cash');
    setSettlePaid(String(orderTotal));
    setSettleAccountId('');
    setSettleReference('');
    const existingCustomer =
      activeOrder?.customer_id ?? (activeOrder?.customer as { id?: number } | null | undefined)?.id ?? null;
    setSettleCustomerId(existingCustomer != null ? String(existingCustomer) : '');
    setDrawerSessionId('');
    setDrawerSession(null);
    setDrawerBlocked(false);
    setSettleConfirm(true);
  };

  const settle = async () => {
    const orderId = Number(activeOrder?.id ?? selected?.current_order?.id);
    if (!orderId) return;
    const orderStatus = String(activeOrder?.status ?? 'pending');
    if (!['pending', 'served'].includes(orderStatus)) {
      toast.error('لا يمكن تحصيل الطلب قبل تأكيد تقديمه (الحالة المسموحة: انتظار أو تم التقديم).');
      return;
    }
    const orderTotal = Number(activeOrder?.total ?? 0);
    const rawPaid = Number(settlePaid || 0);
    const isCash = settlePaymentType === 'cash';
    const isCredit = settlePaymentType === 'credit';
    const isNonCashAccount = nonCashAccountMethods.has(settlePaymentType);
    const resolvedCustomerId =
      settleCustomerId
        ? Number(settleCustomerId)
        : Number(activeOrder?.customer_id ?? (activeOrder?.customer as { id?: number } | null)?.id ?? 0) || null;

    if (isCredit && !resolvedCustomerId) {
      toast.error('التحصيل بالآجل يتطلب اختيار عميل.');
      return;
    }
    if (!isCredit && rawPaid + 0.01 < orderTotal) {
      toast.error(`المبلغ المدفوع يجب أن يغطي كامل المستحق (${money(orderTotal)}).`);
      return;
    }
    if (isCash && registerMode === 'multi_register' && (drawerBlocked || !drawerSession)) {
      toast.error('اختر جلسة درج مفتوحة لتحصيل النقد في وضع تعدد الصناديق.');
      return;
    }
    const resolvedAccountId =
      settleAccountId || defaultPaymentAccount(effectiveAccounts, settlePaymentType)?.id || '';
    if (isNonCashAccount && !resolvedAccountId) {
      toast.error('اختر حساب التحصيل لطريقة الدفع غير النقدية.');
      return;
    }
    if (
      (settlePaymentType === 'card' || settlePaymentType === 'instapay' || settlePaymentType === 'bank_transfer') &&
      !settleReference.trim()
    ) {
      toast.error('أدخل رقم مرجع العملية قبل تأكيد التحصيل.');
      return;
    }
    setBusy(true);
    try {
      const effectivePaid = isCredit ? Math.max(0, Math.min(rawPaid, orderTotal)) : orderTotal;
      const registerContext = isCash
        ? registerMode === 'multi_register'
          ? registerMoneyContextFromSession(drawerSession)
          : await registerMoneyContextFields()
        : {};
      const cashTarget = resolvePosCashTarget({
        registerMode,
        shiftVaultId,
        sessionDrawerAccountId: drawerSession?.drawer?.financial_account_id ?? null,
        hasActiveRegisterSession: registerMode === 'multi_register' ? Boolean(drawerSession) : true,
      });
      const paymentLine = !isCredit
        ? buildCanonicalPaymentLine({
            accounts: effectiveAccounts,
            paymentMethod: settlePaymentType,
            accountId: isCash ? drawerSession?.drawer?.financial_account_id ?? null : resolvedAccountId,
            amount: effectivePaid,
            cashTarget,
            shiftVaultId,
            reference: isNonCashAccount ? settleReference.trim() || null : null,
          })
        : null;
      await waiterAPI.settleOrder(orderId, {
        price_defining_options_version: 1,
        payment_type: settlePaymentType,
        paid: effectivePaid,
        ...(resolvedCustomerId ? { customer_id: resolvedCustomerId } : {}),
        ...(isCash ? { cash_tendered: Math.max(effectivePaid, rawPaid) } : {}),
        ...(paymentLine ? { payment_lines: [paymentLine] } : {}),
        ...(activeOrder?.service_charge != null ? { service_charge: Number(activeOrder.service_charge) } : {}),
        ...registerContext,
      });
      toast.success('تم تحصيل الطلب');
      setMessage('تم تحصيل الطلب');
      setSettleConfirm(false);
      closeView();
      await loadTables();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setMessage(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen
      title="وضع النادل"
      subtitle="اختر طاولة · اسحب للدمج أو النقل"
      onBack={navigation.goBack}
      refreshing={loading}
      onRefresh={() => void loadTables()}
    >
      {message ? <Text style={{ color: c.info, marginBottom: spacing.sm }}>{message}</Text> : null}
      {error ? <AppErrorState message={error} onRetry={() => void loadTables()} /> : null}
      {!error ? (
        <WaiterTablesGrid
          tables={tables}
          loading={loading}
          selectedTableId={selected?.id ?? null}
          onSelectTable={(table) => void openTable(table)}
          onTablesChanged={() => loadTables()}
          onMessage={setMessage}
          onReleasedTable={handleReleasedTable}
        />
      ) : null}

      <WaiterOrderPickerSheet
        visible={pickerOpen}
        mode={sheetMode === 'add' ? 'add' : 'create'}
        tableName={selected ? tableDisplayName(selected) : ''}
        busy={busy}
        cart={cart}
        onAddProduct={addProduct}
        onUpdateQty={updateQuantity}
        onRemoveLine={removeLine}
        onLineNotesChange={setLineNotes}
        orderNotes={orderNotes}
        onOrderNotesChange={setOrderNotes}
        onClose={closePicker}
        onSubmit={() => void (sheetMode === 'create' ? submitCreate() : submitAddItems())}
      />

      <AppBottomSheet
        visible={sheetMode === 'view'}
        onClose={closeView}
        title={selected ? `طلب ${tableDisplayName(selected)}` : 'تفاصيل الطلب'}
        size="form"
      >
        {sheetMode === 'view' && selected ? (
          !activeOrder ? (
            <AppLoadingState />
          ) : (
            <WaiterOrderViewSheet
              tableName={tableDisplayName(selected)}
              order={activeOrder}
              busy={busy}
              canSettle={
                ['pending', 'served'].includes(String(activeOrder.status ?? 'pending')) &&
                !multiRegisterBlockedForWaiter
              }
              settleBlockedReason={
                multiRegisterBlockedForWaiter
                  ? 'التحصيل يتم عبر الكاشير في وضع تعدد الصناديق.'
                  : ['preparing', 'ready'].includes(String(activeOrder.status ?? ''))
                    ? 'يلزم تأكيد تقديم الطلب للطاولة أولاً قبل التحصيل.'
                    : null
              }
              canSendKitchen={true}
              canMarkServed={String(activeOrder.kitchen_status ?? activeOrder.status ?? '') === 'ready'}
              onClose={closeView}
              onStartAdd={() => {
                clearCart();
                setSheetMode('add');
              }}
              onSendKitchen={() => void sendKitchen()}
              onMarkServed={() => void markServed()}
              onSettle={openSettleSheet}
              onOpenTableOrder={() => {
                const target = selected;
                closeView();
                navigation.navigate('DiningTableOrder', {
                  tableId: target.id,
                  tableName: target.name,
                });
              }}
            />
          )
        ) : null}
      </AppBottomSheet>

      <AppBottomSheet
        visible={settleConfirm}
        onClose={() => setSettleConfirm(false)}
        title="تحصيل طلب الطاولة"
        size="form"
        footer={
          <View style={[flexRow, { gap: spacing.sm }]}>
            <View style={{ flex: 1 }}>
              <AppButton title="إلغاء" variant="secondary" onPress={() => setSettleConfirm(false)} fullWidth />
            </View>
            <View style={{ flex: 2 }}>
              <AppButton title="تأكيد التحصيل" onPress={() => void settle()} loading={busy} fullWidth />
            </View>
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          <MadarSurface style={{ backgroundColor: c.surfaceMuted, ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: c.textMuted }}>المبلغ المستحق</Text>
            <FinancialValue amount={Number(activeOrder?.total ?? 0)} currency="ج.م" level="value" />
          </MadarSurface>
          <AppSelect
            label="طريقة الدفع"
            value={settlePaymentType}
            onChange={(v) => {
              const method = ((v as WaiterPaymentType) || 'cash');
              setSettlePaymentType(method);
              if (method === 'credit') setSettlePaid('0');
              else setSettlePaid(String(activeOrder?.total ?? 0));
              if (nonCashAccountMethods.has(method)) {
                setSettleAccountId(defaultPaymentAccount(effectiveAccounts, method)?.id ?? '');
              } else {
                setSettleAccountId('');
                setSettleReference('');
              }
            }}
            options={[
              { label: 'نقدي', value: 'cash' },
              { label: 'بطاقة', value: 'card' },
              { label: 'InstaPay', value: 'instapay' },
              { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
              { label: 'تحويل بنكي', value: 'bank_transfer' },
              { label: 'آجل', value: 'credit' },
            ]}
          />
          {settlePaymentType === 'cash' && registerMode === 'multi_register' ? (
            <RegisterDrawerSessionPicker
              visible={settleConfirm}
              required
              branchId={activeBranch?.id ?? null}
              value={drawerSessionId}
              onChange={(sid, sess) => {
                setDrawerSessionId(sid);
                setDrawerSession(sess);
              }}
              onAvailabilityChange={(info) => setDrawerBlocked(info.requiredBlocked)}
            />
          ) : null}
          {settlePaymentType === 'credit' ? (
            <AppSelect
              label="العميل *"
              value={settleCustomerId}
              onChange={setSettleCustomerId}
              options={[
                { label: 'اختر العميل...', value: '' },
                ...catalogCustomers.map((cust) => ({
                  label: `${cust.name}${cust.phone ? ` · ${cust.phone}` : ''}`,
                  value: String(cust.id),
                })),
              ]}
            />
          ) : null}
          {nonCashAccountMethods.has(settlePaymentType) ? (
            <>
              <AppSelect
                label="حساب التحصيل *"
                value={settleAccountId || defaultPaymentAccount(effectiveAccounts, settlePaymentType)?.id || ''}
                onChange={setSettleAccountId}
                options={eligibleSettleAccounts.map((acc) => ({
                  label: acc.name,
                  value: String(acc.id),
                }))}
              />
              <AppInput
                label={
                  settlePaymentType === 'card' || settlePaymentType === 'instapay' || settlePaymentType === 'bank_transfer'
                    ? 'رقم المرجع *'
                    : 'رقم المرجع'
                }
                value={settleReference}
                onChangeText={setSettleReference}
                placeholder="مثال: REF-1001"
              />
            </>
          ) : null}
          <AppInput
            label="المبلغ المدفوع"
            keyboardType="decimal-pad"
            value={settlePaid}
            onChangeText={setSettlePaid}
            placeholder="0.00"
          />
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}

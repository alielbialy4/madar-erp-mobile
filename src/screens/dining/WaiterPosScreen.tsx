import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { flexRow } from '@/constants/layout';
import { waiterAPI } from '@/api/waiter';
import { kitchenPrintJobsAPI } from '@/api/kitchenPrintJobs';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { WaiterOrderViewSheet } from '@/components/waiter/WaiterOrderViewSheet';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { WaiterOrderPickerSheet } from '@/components/waiter/WaiterOrderPickerSheet';
import { WaiterTablesGrid, type WaiterTableRow } from '@/components/waiter/WaiterTablesGrid';
import { useWaiterCart } from '@/hooks/useWaiterCart';
import { extractArray } from '@/utils/data';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { waiterLinesToApiItems } from '@/utils/waiterCartApi';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { usePosStore } from '@/store/posStore';
import { registerMoneyContextFields } from '@/services/storage/registerSessionContext';

function tableDisplayName(table: WaiterTableRow): string {
  const linked = table.linked_table_sources ?? [];
  if (linked.length === 0) return table.name;
  return [table.name, ...linked.map((l) => l.name)].join(' + ');
}

export function WaiterPosScreen({ navigation }: { navigation: any }) {
  const isFocused = useIsFocused();
  const c = useColors();
  const catalogProducts = usePosStore((s) => s.products);
  const [tables, setTables] = useState<WaiterTableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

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
  const [busy, setBusy] = useState(false);
  const [settleConfirm, setSettleConfirm] = useState(false);
  const [settlePaid, setSettlePaid] = useState('');
  const [settlePaymentType, setSettlePaymentType] = useState<'cash' | 'card' | 'credit'>('cash');
  const toast = useToast();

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
      });
      const saleId = Number((res.data as Record<string, unknown>)?.id);
      if (Number.isFinite(saleId) && saleId > 0) {
        try {
          await kitchenPrintJobsAPI.reprintOrder(saleId);
        } catch {
          // optional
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
      setActiveOrder((res.data as Record<string, unknown>) ?? null);
      try {
        await kitchenPrintJobsAPI.reprintOrder(selected.current_order.id);
      } catch {
        // optional
      }
      await loadTables();
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const sendKitchen = async () => {
    const saleId = Number(activeOrder?.id ?? selected?.current_order?.id);
    if (!saleId) return;
    setBusy(true);
    try {
      await kitchenPrintJobsAPI.reprintOrder(saleId);
      setMessage('تم إرسال/إعادة طباعة تذكرة المطبخ');
    } catch (err) {
      setMessage(normalizeApiError(err).message);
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

  const settle = async () => {
    const orderId = Number(activeOrder?.id ?? selected?.current_order?.id);
    if (!orderId) return;
    setBusy(true);
    try {
      const orderTotal = Number(activeOrder?.total ?? 0);
      const rawPaid = Number(settlePaid || 0);
      const effectivePaid = settlePaymentType === 'credit' ? rawPaid : Math.min(rawPaid, orderTotal);
      const registerContext = await registerMoneyContextFields();
      await waiterAPI.settleOrder(orderId, {
        price_defining_options_version: 1,
        payment_type: settlePaymentType,
        paid: effectivePaid,
        ...(settlePaymentType === 'cash' ? { cash_tendered: Math.max(effectivePaid, rawPaid) } : {}),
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
        onClose={closePicker}
        onSubmit={() => void (sheetMode === 'create' ? submitCreate() : submitAddItems())}
      />

      <AppBottomSheet visible={sheetMode === 'view'} onClose={closeView} size="wide">
        {sheetMode === 'view' && selected ? (
          !activeOrder ? (
            <AppLoadingState />
          ) : (
            <WaiterOrderViewSheet
              tableName={tableDisplayName(selected)}
              order={activeOrder}
              busy={busy}
              canSettle={!['completed', 'cancelled'].includes(String(activeOrder.status ?? ''))}
              canMarkServed={String(activeOrder.kitchen_status ?? activeOrder.status ?? '') === 'ready'}
              onClose={closeView}
              onStartAdd={() => {
                clearCart();
                setSheetMode('add');
              }}
              onSendKitchen={() => void sendKitchen()}
              onMarkServed={() => void markServed()}
              onSettle={() => setSettleConfirm(true)}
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

      <AppBottomSheet visible={settleConfirm} onClose={() => setSettleConfirm(false)} size="form">
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: c.text }}>تحصيل طلب الطاولة</Text>
          <Text style={{ color: c.textMuted }}>
            المستحق: {money(activeOrder?.total ?? 0)}
          </Text>
          <AppSelect
            label="طريقة الدفع"
            value={settlePaymentType}
            onChange={(v) => {
              const method = (v as 'cash' | 'card' | 'credit') || 'cash';
              setSettlePaymentType(method);
              if (method === 'credit') setSettlePaid('0');
              else setSettlePaid(String(activeOrder?.total ?? 0));
            }}
            options={[
              { label: 'نقدي', value: 'cash' },
              { label: 'بطاقة', value: 'card' },
              { label: 'آجل', value: 'credit' },
            ]}
          />
          <AppInput
            label="المبلغ المدفوع"
            keyboardType="decimal-pad"
            value={settlePaid}
            onChangeText={setSettlePaid}
            placeholder="0.00"
          />
          <View style={[flexRow, { gap: spacing.sm }]}>
            <View style={{ flex: 1 }}>
              <AppButton title="إلغاء" variant="outline" onPress={() => setSettleConfirm(false)} fullWidth />
            </View>
            <View style={{ flex: 2 }}>
              <AppButton title="تأكيد التحصيل" onPress={() => void settle()} loading={busy} fullWidth />
            </View>
          </View>
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}

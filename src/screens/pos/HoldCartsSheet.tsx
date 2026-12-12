import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppInput } from '@/components/ui';
import { AppEmptyState, AppSkeletonList, ConfirmDialog } from '@/components/feedback';
import { FinancialRow } from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import {
  deleteHeldCart,
  listHeldCarts,
  restoreHeldCart,
  saveHeldCart,
  type HeldCartListItem,
} from '@/services/pos/holdCartService';
import type { CartLine } from '@/store/posStore';
import type { Coupon, Customer } from '@/types/api';
import { money, dateText } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';

type Props = {
  visible: boolean;
  onClose: () => void;
  initialMode?: 'list' | 'save';
  cart: CartLine[];
  customer: Customer | null;
  manualDiscount: number;
  appliedCoupon: { coupon: Coupon; discount: number } | null;
  cartTotal: number;
  orderType?: 'dine_in' | 'takeaway' | 'delivery';
  onRestore: (data: {
    lines: CartLine[];
    customer: Customer | null;
    manualDiscount: number;
    appliedCoupon: { coupon: Coupon; discount: number } | null;
  }) => void;
};

export function HoldCartsSheet({
  visible,
  onClose,
  initialMode = 'list',
  cart,
  customer,
  manualDiscount,
  appliedCoupon,
  cartTotal,
  orderType = 'takeaway',
  onRestore,
}: Props) {
  const c = useColors();
  const [mode, setMode] = useState<'list' | 'save'>('list');
  const [items, setItems] = useState<HeldCartListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [cartName, setCartName] = useState('');
  const [paidAdvance, setPaidAdvance] = useState('');
  const [confirmReplace, setConfirmReplace] = useState<HeldCartListItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<HeldCartListItem | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listHeldCarts());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setMode(initialMode);
      setMessage(null);
      void refresh();
    }
  }, [visible, refresh, initialMode]);

  const canHoldCurrentCart = cart.length > 0 && orderType === 'takeaway';

  const handleSave = async () => {
    if (orderType !== 'takeaway') {
      setMessage('تعليق السلة متاح لطلبات التيك أواي فقط.');
      return;
    }
    setSaving(true);
    setMessage(null);
    const res = await saveHeldCart({
      name: cartName,
      cart,
      customer,
      manualDiscount,
      appliedCoupon,
      paidAdvance: paidAdvance === '' ? 0 : Number(paidAdvance) || 0,
      orderType,
    });
    setSaving(false);
    setMessage(res.message);
    if (res.ok) {
      setCartName('');
      setPaidAdvance('');
      setMode('list');
      void refresh();
    }
  };

  const applyRestore = async (item: HeldCartListItem) => {
    setLoading(true);
    setMessage(null);
    try {
      const data = await restoreHeldCart(item);
      onRestore(data);
      onClose();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'تعذر استعادة السلة');
    } finally {
      setLoading(false);
      setConfirmReplace(null);
    }
  };

  const handleRestorePress = (item: HeldCartListItem) => {
    if (cart.length > 0) {
      setConfirmReplace(item);
      return;
    }
    void applyRestore(item);
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setLoading(true);
    try {
      await deleteHeldCart(confirmDelete);
      setMessage('تم حذف السلة المحفوظة');
      void refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'تعذر الحذف');
    } finally {
      setLoading(false);
      setConfirmDelete(null);
    }
  };

  return (
    <>
      <AppBottomSheet
        visible={visible}
        onClose={onClose}
        title={mode === 'save' ? 'حفظ السلة' : 'السلات المحفوظة'}
        subtitle={mode === 'save' ? 'احفظ الأصناف الحالية لاستعادتها لاحقاً' : 'استعد أي سلة محفوظة أو احذفها'}
        footer={
          mode === 'save' ? (
            <View style={{ ...flexRow, gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <AppButton title="رجوع للقائمة" variant="secondary" onPress={() => setMode('list')} fullWidth />
              </View>
              <View style={{ flex: 2 }}>
                <AppButton title="حفظ السلة" onPress={() => void handleSave()} loading={saving} disabled={!canHoldCurrentCart} fullWidth />
              </View>
            </View>
          ) : (
            <View style={{ ...flexRow, gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <AppButton title="إغلاق" variant="secondary" onPress={onClose} fullWidth />
              </View>
              <View style={{ flex: 2 }}>
                <AppButton
                  title="حفظ السلة الحالية"
                  onPress={() => setMode('save')}
                  disabled={!canHoldCurrentCart}
                  fullWidth
                />
              </View>
            </View>
          )
        }
      >
        <View style={{ gap: spacing.md }}>
          {message ? <Text style={{ ...textStart, color: c.warning }}>{message}</Text> : null}

          {mode === 'save' ? (
            <>
              <Text style={textStart}>
                السلة الحالية: {cart.length} صنف — الإجمالي {money(cartTotal)}
              </Text>
              <AppInput label="اسم السلة (اختياري)" value={cartName} onChangeText={setCartName} placeholder="مثال: طلب هاتف" />
              <AppInput
                label="مدفوع مقدماً"
                keyboardType="numeric"
                value={paidAdvance}
                onChangeText={setPaidAdvance}
                placeholder="0"
              />
              {customer ? <Text style={textStart}>العميل: {customer.name}</Text> : null}
            </>
          ) : (
            <>
              {orderType !== 'takeaway' ? (
                <Text style={{ ...textStart, color: c.textMuted }}>
                  تعليق السلة الحالية متاح لطلبات التيك أواي فقط (بدون طاولة أو توصيل).
                </Text>
              ) : null}
              {loading && items.length === 0 ? (
                <AppSkeletonList rows={3} />
              ) : items.length === 0 ? (
                <AppEmptyState title="لا توجد سلات محفوظة" message="يمكنك تعليق سلة تيك أواي نشطة واستعادتها لاحقاً." />
              ) : (
                items.map((item) => (
                  <View key={item.id} style={{ gap: spacing.xs }}>
                    <FinancialRow
                      primary={item.name}
                      secondary={`${item.items_count} صنف • ${item.source === 'local' ? 'محلي' : 'خادم'}`}
                      meta={dateText(item.created_at)}
                      amount={Number(item.total ?? 0)}
                      currency="ج.م"
                      onPress={() => handleRestorePress(item)}
                    />
                    <View style={{ ...flexRow, gap: spacing.sm, paddingHorizontal: spacing.md }}>
                      <AppButton title="استعادة" size="sm" onPress={() => handleRestorePress(item)} />
                      <AppButton title="حذف" size="sm" variant="dangerGhost" onPress={() => setConfirmDelete(item)} />
                    </View>
                  </View>
                ))
              )}
            </>
          )}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={!!confirmReplace}
        title="استبدال السلة"
        message="سيتم استبدال السلة الحالية. هل تريد المتابعة؟"
        confirmLabel="متابعة"
        onConfirm={() => confirmReplace && void applyRestore(confirmReplace)}
        onCancel={() => setConfirmReplace(null)}
      />
      <ConfirmDialog
        visible={!!confirmDelete}
        title="حذف السلة المحفوظة"
        message={`حذف «${confirmDelete?.name ?? ''}»؟`}
        confirmLabel="حذف"
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(null)}
      />
    </>
  );
}

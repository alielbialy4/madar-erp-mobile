import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { PosOrderModeToggle } from '@/components/pos/PosOrderModeToggle';
import { SalesChannelChips } from '@/components/pos/SalesChannelChips';
import { AppEmptyState, useAppDialog } from '@/components/feedback';
import { flexRow, rtlDirection, textLtr, textStart, appWritingDirection } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { cartLineKey, type CartLine } from '@/store/posStore';
import { cartLineGross } from '@/utils/cartPricing';
import { money, numberText } from '@/utils/format';
import {
  effectiveCartLineUnitPrice,
  formatCartLineDetails,
  formatCartOrderCountSummary,
} from './cartLinePresentation';

type Props = {
  cart: CartLine[];
  effectiveTotal: number;
  subtotal: number;
  selectedTableId?: string | null;
  onSelectTakeaway: () => void;
  onSelectDineIn: () => void;
  orderModeDisabled?: boolean;
  shiftError: string | null;
  hasShift: boolean;
  pendingCount: number;
  selectedCustomerName?: string | null;
  selectedTableName?: string | null;
  taxLabel?: string | null;
  serviceChargeLabel?: string | null;
  deliveryFeeLabel?: string | null;
  splitPaid?: number | null;
  splitRemaining?: number | null;
  onSelectCustomer: () => void;
  onClearCart: () => void;
  onCheckout: () => void;
  onSaveHoldCart?: () => void;
  onOpenHoldCarts?: () => void;
  onOpenPendingTakeaways?: () => void;
  onCashMovement?: () => void;
  onUpdateQty: (lineKey: string, delta: number) => void;
  onRemoveLine: (lineKey: string) => void;
  onPrintKitchen?: () => void;
  onReprintKitchen?: () => void;
  pendingTakeawayActive?: boolean;
  kitchenPrintEnabled?: boolean;
  onPrintTableInvoice?: () => void;
  variant?: 'default' | 'tablet';
  allowManualDiscount?: boolean;
  manualDiscount?: string;
  manualDiscountPercent?: string;
  onManualDiscountChange?: (v: string) => void;
  onManualDiscountPercentChange?: (v: string) => void;
  onOpenDiscountSheet?: () => void;
  allowCoupons?: boolean;
  couponCode?: string;
  onCouponCodeChange?: (v: string) => void;
  appliedCoupon?: { coupon: { code: string }; discount: number } | null;
  onValidateCoupon?: () => void;
  onRemoveCoupon?: () => void;
  onOpenCouponSheet?: () => void;
  orderNotes?: string;
  onOrderNotesChange?: (v: string) => void;
  onUpdateLineNotes?: (lineKey: string, notes: string) => void;
  couponMessage?: string | null;
};

function splitFeeLabel(label: string): { name: string; value: string } {
  const idx = label.indexOf(':');
  if (idx === -1) return { name: label, value: '' };
  return { name: label.slice(0, idx).trim(), value: label.slice(idx + 1).trim() };
}

function PosCartIconBtn({
  icon,
  onPress,
  disabled,
  tone = 'default',
  accessibilityLabel,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger' | 'accent';
  accessibilityLabel: string;
}) {
  const c = useColors();
  const bg = tone === 'danger' ? c.softDanger : tone === 'accent' ? c.softPrimary : c.surface;
  const border =
    tone === 'danger' ? c.softDangerBorder : tone === 'accent' ? c.brandAccent : c.border;
  const iconColor =
    tone === 'danger' ? c.danger : tone === 'accent' ? c.brandAccent : c.text;

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      style={({ pressed }) => [
        {
          width: 46,
          height: 46,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.42 : pressed ? 0.85 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <MaterialIcons name={icon} size={21} color={iconColor} />
    </Pressable>
  );
}

export function PosOrderPanelInner({
  cart,
  effectiveTotal,
  subtotal,
  selectedTableId,
  onSelectTakeaway,
  onSelectDineIn,
  orderModeDisabled,
  shiftError,
  hasShift,
  pendingCount,
  selectedCustomerName,
  selectedTableName,
  taxLabel,
  serviceChargeLabel,
  deliveryFeeLabel,
  splitPaid,
  splitRemaining,
  onSelectCustomer,
  onClearCart,
  onCheckout,
  onOpenPendingTakeaways,
  onUpdateQty,
  onRemoveLine,
  onPrintKitchen,
  onReprintKitchen,
  pendingTakeawayActive = false,
  kitchenPrintEnabled = false,
  onPrintTableInvoice,
  variant = 'default',
  allowManualDiscount = false,
  manualDiscount = '',
  manualDiscountPercent = '',
  onManualDiscountChange,
  onOpenDiscountSheet,
  allowCoupons = false,
  appliedCoupon = null,
  onRemoveCoupon,
  onOpenCouponSheet,
  orderNotes = '',
  onOrderNotesChange,
  onUpdateLineNotes,
}: Props) {
  const isTablet = variant === 'tablet';
  const c = useColors();
  const styles = useMemo(() => createStyles(c, isTablet), [c, isTablet]);
  const dialog = useAppDialog();
  const [notesOpen, setNotesOpen] = useState(false);
  const [editingNoteLineKey, setEditingNoteLineKey] = useState<string | null>(null);

  // DEF-POS-UI-002: Reset transient cart UI states when cart empties after checkout/clear.
  useEffect(() => {
    if (cart.length === 0) {
      setNotesOpen(false);
      setEditingNoteLineKey(null);
    }
  }, [cart.length]);

  const countSummary = useMemo(() => formatCartOrderCountSummary(cart), [cart]);
  const manualDiscountVal = Math.max(0, parseFloat(manualDiscount || '0') || 0);
  const manualDiscountPctVal = Math.max(0, parseFloat(manualDiscountPercent || '0') || 0);
  const couponDiscountVal = appliedCoupon?.discount ?? 0;

  const showKitchenPrint = Boolean(onPrintKitchen) && kitchenPrintEnabled;
  const hasKitchenPrintedLines = cart.some((line) => (line.kitchen_printed_quantity ?? 0) > 0);
  const showKitchenReprint =
    Boolean(onReprintKitchen) &&
    kitchenPrintEnabled &&
    hasKitchenPrintedLines &&
    (Boolean(selectedTableId) || pendingTakeawayActive);
  const showTableInvoice = Boolean(onPrintTableInvoice) && Boolean(selectedTableId);
  const isDineIn = Boolean(selectedTableId);

  const handleClearCart = () => {
    if (cart.length === 0) return;
    void dialog
      .confirm({
        title: 'مسح السلة',
        message: 'هل تريد مسح جميع الأصناف من السلة؟',
        confirmLabel: 'مسح',
        cancelLabel: 'إلغاء',
        tone: 'danger',
        icon: 'delete-outline',
      })
      .then((ok) => {
        if (ok) onClearCart();
      });
  };

  const discountPillLabel =
    manualDiscountVal > 0
      ? manualDiscountPctVal > 0
        ? `خصم ${numberText(manualDiscountPctVal)}%`
        : 'خصم'
      : 'خصم';

  return (
    <View style={[styles.panel, rtlDirection]}>
      {/* Zone 1 — Compact Order Context */}
      <View style={styles.contextZone}>
        <View style={styles.contextTopRow}>
          <View style={styles.modeSlot}>
            <PosOrderModeToggle
              isDineIn={isDineIn}
              dineInLabel={selectedTableName}
              onSelectTakeaway={onSelectTakeaway}
              onSelectDineIn={onSelectDineIn}
              disabled={orderModeDisabled}
            />
          </View>
          <View style={[styles.countPill, cart.length > 0 && styles.countPillActive]}>
            <Text
              style={[styles.countPillText, cart.length > 0 && styles.countPillTextActive]}
              numberOfLines={1}
            >
              {countSummary.label}
            </Text>
          </View>
        </View>

        <View style={styles.contextSecondaryRow}>
          <Pressable
            onPress={onSelectCustomer}
            accessibilityRole="button"
            accessibilityLabel="اختيار عميل"
            style={({ pressed }) => [styles.customerChip, pressed && { opacity: 0.85 }]}
          >
            <MaterialIcons
              name="person-outline"
              size={16}
              color={selectedCustomerName ? c.brandAccent : c.textMuted}
            />
            <Text
              style={[styles.customerName, !selectedCustomerName && { color: c.textMuted }]}
              numberOfLines={1}
            >
              {selectedCustomerName || 'عميل نقدي'}
            </Text>
            <MaterialIcons name="keyboard-arrow-down" size={16} color={c.textCaption} />
          </Pressable>
          {!isDineIn ? (
            <View style={styles.channelSlot}>
              <SalesChannelChips disabled={orderModeDisabled} showExternalReferenceInput={false} />
            </View>
          ) : null}
        </View>
      </View>

      {shiftError ? (
        <View style={styles.alertDanger}>
          <MaterialIcons name="error-outline" size={16} color={c.danger} />
          <Text style={styles.alertDangerText}>{shiftError}</Text>
        </View>
      ) : null}
      {pendingCount > 0 ? (
        <View style={styles.alertInfo}>
          <MaterialIcons name="cloud-off" size={14} color={c.warning} />
          <Text style={styles.alertInfoText}>
            طلبات محلية بانتظار المزامنة: {numberText(pendingCount)}
          </Text>
        </View>
      ) : null}

      {/* Zone 2 — Primary Scrollable Order Items */}
      {cart.length === 0 ? (
        <View style={styles.emptyWrap}>
          <AppEmptyState
            title="السلة فارغة"
            message={isTablet ? 'اختر الأصناف من الكتالوج لبدء الطلب.' : 'اختر منتجات من الكتالوج.'}
          />
        </View>
      ) : (
        <FlatList
          data={cart}
          keyExtractor={(item, i) => `${cartLineKey(item)}-${i}`}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const key = cartLineKey(item);
            const lineTotal = cartLineGross(item);
            const unitPrice = effectiveCartLineUnitPrice(item);
            const details = formatCartLineDetails(item);
            const isEditingNote = editingNoteLineKey === key;
            const hasLineNote = Boolean(item.notes?.trim());

            return (
              <View style={[styles.lineCard, isEditingNote && styles.lineCardFocused]}>
                <View style={styles.lineTopRow}>
                  <View style={styles.lineTitleWrap}>
                    <Text style={styles.lineTitle} numberOfLines={2} translate={false}>
                      {item.product_name}
                    </Text>
                    {details.length > 0 ? (
                      <Text style={styles.lineDetails} translate={false}>
                        {details.join(' · ')}
                      </Text>
                    ) : null}
                    {hasLineNote ? (
                      <View style={styles.lineNotePill}>
                        <MaterialIcons name="sticky-note-2" size={11} color={c.brandAccent} />
                        <Text style={styles.lineNotePillText} numberOfLines={2} translate={false}>
                          {item.notes}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.linePriceCol}>
                    <Text style={styles.lineTotal}>{money(lineTotal)}</Text>
                    <Text style={styles.lineUnitPrice}>
                      {money(unitPrice)}
                      {item.discount > 0 ? ` · -${money(item.discount)}` : ''}
                    </Text>
                  </View>
                </View>

                <View style={styles.lineBottomRow}>
                  <View style={styles.qtyGroup}>
                    <Pressable
                      onPress={() => onUpdateQty(key, -1)}
                      style={({ pressed }) => [styles.qtyBtn, pressed && { opacity: 0.75 }]}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel="إنقاص الكمية"
                    >
                      <MaterialIcons name="remove" size={16} color={c.text} />
                    </Pressable>
                    <Text style={styles.qtyValue}>{numberText(item.quantity)}</Text>
                    <Pressable
                      onPress={() => onUpdateQty(key, 1)}
                      style={({ pressed }) => [styles.qtyBtn, styles.qtyBtnAdd, pressed && { opacity: 0.85 }]}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel="زيادة الكمية"
                    >
                      <MaterialIcons name="add" size={16} color={c.onPrimary} />
                    </Pressable>
                  </View>

                  <View style={styles.lineEndActions}>
                    {onUpdateLineNotes ? (
                      <Pressable
                        onPress={() => setEditingNoteLineKey((cur) => (cur === key ? null : key))}
                        style={[
                          styles.lineIconBtn,
                          (hasLineNote || isEditingNote) && styles.lineIconBtnActive,
                        ]}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel="ملاحظة الصنف"
                      >
                        <MaterialIcons
                          name="edit-note"
                          size={18}
                          color={hasLineNote || isEditingNote ? c.brandAccent : c.textMuted}
                        />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => onRemoveLine(key)}
                      style={styles.lineDeleteBtn}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel="حذف من السلة"
                    >
                      <MaterialIcons name="delete-outline" size={18} color={c.danger} />
                    </Pressable>
                  </View>
                </View>

                {isEditingNote && onUpdateLineNotes ? (
                  <View style={styles.lineNoteEditor}>
                    <TextInput
                      value={item.notes ?? ''}
                      onChangeText={(txt) => onUpdateLineNotes(key, txt)}
                      placeholder="أضف ملاحظة للمطبخ..."
                      placeholderTextColor={c.textCaption}
                      style={styles.lineNoteInput}
                    />
                    <Pressable
                      onPress={() => setEditingNoteLineKey(null)}
                      style={styles.lineNoteDoneBtn}
                    >
                      <Text style={styles.lineNoteDoneText}>تم</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}

      {/* Zone 3 — Compact Checkout Summary & Actions */}
      <View style={styles.footer}>
        {allowManualDiscount || allowCoupons || onOrderNotesChange || (onOpenPendingTakeaways && !selectedTableId) ? (
          <View style={styles.toolsWrap}>
            <View style={styles.toolPillsRow}>
              {allowManualDiscount ? (
                <View
                  style={[
                    styles.toolPillGroup,
                    manualDiscountVal > 0 && styles.toolPillDiscountActive,
                  ]}
                >
                  <Pressable
                    onPress={onOpenDiscountSheet}
                    style={styles.toolPillBtn}
                    accessibilityRole="button"
                    accessibilityLabel="خصم على الطلب"
                  >
                    <MaterialIcons
                      name="percent"
                      size={14}
                      color={manualDiscountVal > 0 ? c.brandAccent : c.textMuted}
                    />
                    <Text
                      style={[
                        styles.toolPillText,
                        manualDiscountVal > 0 && { color: c.brandAccent },
                      ]}
                      numberOfLines={1}
                    >
                      {discountPillLabel}
                    </Text>
                    {manualDiscountVal > 0 ? (
                      <Text style={[styles.toolPillAmount, { color: c.brandAccent }]}>
                        −{money(manualDiscountVal)}
                      </Text>
                    ) : null}
                  </Pressable>
                  {manualDiscountVal > 0 && onManualDiscountChange ? (
                    <Pressable
                      onPress={() => onManualDiscountChange('0')}
                      style={styles.toolPillClear}
                      accessibilityLabel="إزالة الخصم"
                    >
                      <MaterialIcons name="close" size={14} color={c.brandAccent} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {allowCoupons ? (
                <View
                  style={[
                    styles.toolPillGroup,
                    Boolean(appliedCoupon) && styles.toolPillCouponActive,
                  ]}
                >
                  <Pressable
                    onPress={onOpenCouponSheet}
                    style={styles.toolPillBtn}
                    accessibilityRole="button"
                    accessibilityLabel="كوبون خصم"
                  >
                    <MaterialIcons
                      name="confirmation-number"
                      size={14}
                      color={appliedCoupon ? c.success : c.textMuted}
                    />
                    {appliedCoupon ? (
                      <>
                        <Text style={[styles.toolPillText, { color: c.success }]} numberOfLines={1} translate={false}>
                          {appliedCoupon.coupon.code}
                        </Text>
                        <Text style={[styles.toolPillAmount, { color: c.success }]}>
                          −{money(appliedCoupon.discount)}
                        </Text>
                      </>
                    ) : (
                      <Text style={styles.toolPillText}>كوبون</Text>
                    )}
                  </Pressable>
                  {appliedCoupon && onRemoveCoupon ? (
                    <Pressable
                      onPress={onRemoveCoupon}
                      style={styles.toolPillClear}
                      accessibilityLabel="إزالة الكوبون"
                    >
                      <MaterialIcons name="close" size={14} color={c.success} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {onOrderNotesChange ? (
                <View
                  style={[
                    styles.toolPillGroup,
                    (notesOpen || Boolean(orderNotes.trim())) && styles.toolPillNoteActive,
                  ]}
                >
                  <Pressable
                    onPress={() => setNotesOpen((v) => !v)}
                    style={styles.toolPillBtn}
                    accessibilityRole="button"
                    accessibilityLabel="ملاحظات الطلب"
                  >
                    <MaterialIcons
                      name="sticky-note-2"
                      size={14}
                      color={orderNotes.trim() || notesOpen ? c.signatureNavy : c.textMuted}
                    />
                    <Text
                      style={[
                        styles.toolPillText,
                        (orderNotes.trim() || notesOpen) && { color: c.text },
                      ]}
                    >
                      ملاحظات
                    </Text>
                  </Pressable>
                  {orderNotes.trim() ? (
                    <Pressable
                      onPress={() => {
                        onOrderNotesChange('');
                        setNotesOpen(false);
                      }}
                      style={styles.toolPillClear}
                      accessibilityLabel="مسح الملاحظة"
                    >
                      <MaterialIcons name="close" size={14} color={c.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {onOpenPendingTakeaways && !selectedTableId ? (
                <View style={[styles.toolPillGroup, pendingTakeawayActive && styles.toolPillDiscountActive]}>
                  <Pressable
                    onPress={onOpenPendingTakeaways}
                    style={styles.toolPillBtn}
                    accessibilityRole="button"
                    accessibilityLabel="طلبات السفري"
                  >
                    <MaterialIcons
                      name="takeout-dining"
                      size={14}
                      color={pendingTakeawayActive ? c.brandAccent : c.textMuted}
                    />
                    <Text
                      style={[
                        styles.toolPillText,
                        pendingTakeawayActive && { color: c.brandAccent },
                      ]}
                    >
                      السفري
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {notesOpen && onOrderNotesChange ? (
              <View style={styles.orderNoteRow}>
                <TextInput
                  value={orderNotes}
                  onChangeText={onOrderNotesChange}
                  placeholder="ملاحظة عامة للطلب أو المطبخ..."
                  placeholderTextColor={c.textCaption}
                  style={styles.orderNoteInput}
                />
                <Pressable onPress={() => setNotesOpen(false)} style={styles.lineNoteDoneBtn}>
                  <Text style={styles.lineNoteDoneText}>تم</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.totalsSection}>
          {cart.length > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>المجموع الفرعي</Text>
              <Text style={styles.summaryValue}>{money(subtotal)}</Text>
            </View>
          ) : null}
          {manualDiscountVal > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={[styles.feeLabel, { color: c.brandAccent }]}>
                {manualDiscountPctVal > 0 ? `خصم (${numberText(manualDiscountPctVal)}%)` : 'خصم يدوي'}
              </Text>
              <Text style={[styles.feeValue, { color: c.brandAccent }]}>−{money(manualDiscountVal)}</Text>
            </View>
          ) : null}
          {couponDiscountVal > 0 && appliedCoupon ? (
            <View style={styles.summaryRow}>
              <Text style={[styles.feeLabel, { color: c.success }]}>
                {`كوبون (${appliedCoupon.coupon.code})`}
              </Text>
              <Text style={[styles.feeValue, { color: c.success }]}>−{money(couponDiscountVal)}</Text>
            </View>
          ) : null}
          {taxLabel ? (() => {
            const fee = splitFeeLabel(taxLabel);
            return (
              <View style={styles.summaryRow}>
                <Text style={styles.feeLabel}>{fee.name}</Text>
                <Text style={styles.feeValue}>{fee.value}</Text>
              </View>
            );
          })() : null}
          {serviceChargeLabel ? (() => {
            const fee = splitFeeLabel(serviceChargeLabel);
            return (
              <View style={styles.summaryRow}>
                <Text style={styles.feeLabel}>{fee.name}</Text>
                <Text style={styles.feeValue}>{fee.value}</Text>
              </View>
            );
          })() : null}
          {deliveryFeeLabel ? (() => {
            const fee = splitFeeLabel(deliveryFeeLabel);
            return (
              <View style={styles.summaryRow}>
                <Text style={styles.feeLabel}>{fee.name}</Text>
                <Text style={styles.feeValue}>{fee.value}</Text>
              </View>
            );
          })() : null}
          {splitPaid != null ? (
            <View style={styles.summaryRow}>
              <Text style={styles.feeLabel}>المدفوع</Text>
              <Text style={styles.feeValue}>{money(splitPaid)}</Text>
            </View>
          ) : null}
          {splitRemaining != null ? (
            <View style={styles.summaryRow}>
              <Text style={styles.feeLabel}>المتبقي</Text>
              <Text style={styles.feeValue}>{money(splitRemaining)}</Text>
            </View>
          ) : null}
          <View style={styles.totalHighlight}>
            <Text style={styles.totalLabel}>الإجمالي</Text>
            <FinancialValue amount={effectiveTotal} currency="ج.م" level="value" />
          </View>
        </View>

        <View style={styles.checkoutRow}>
          <PosCartIconBtn
            icon="delete-outline"
            accessibilityLabel="مسح السلة"
            onPress={handleClearCart}
            disabled={cart.length === 0}
            tone="danger"
          />
          {showTableInvoice ? (
            <PosCartIconBtn
              icon="receipt"
              accessibilityLabel="طباعة فاتورة الطاولة"
              onPress={onPrintTableInvoice!}
              disabled={cart.length === 0}
              tone="accent"
            />
          ) : null}
          {showKitchenPrint ? (
            <PosCartIconBtn
              icon="print"
              accessibilityLabel="طباعة للمطبخ"
              onPress={onPrintKitchen!}
              disabled={cart.length === 0}
              tone="accent"
            />
          ) : null}
          {showKitchenReprint ? (
            <PosCartIconBtn
              icon="refresh"
              accessibilityLabel="إعادة طباعة المطبخ"
              onPress={onReprintKitchen!}
              disabled={cart.length === 0}
              tone="accent"
            />
          ) : null}
          <AppButton
            title={`الدفع — ${money(effectiveTotal)}`}
            disabled={cart.length === 0 || !hasShift}
            onPress={onCheckout}
            size={isTablet ? 'lg' : 'lg'}
            style={styles.checkoutBtn}
          />
        </View>
      </View>
    </View>
  );
}

export const PosOrderPanel = React.memo(PosOrderPanelInner);

function createStyles(c: AppColors, isTablet: boolean) {
  return StyleSheet.create({
    panel: {
      flex: 1,
      width: '100%',
      maxWidth: '100%',
      backgroundColor: c.surface,
      borderEndWidth: isTablet ? 1 : 0,
      borderEndColor: c.borderSubtle,
      minWidth: 0,
      minHeight: 0,
      overflow: 'hidden',
    },
    contextZone: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
      backgroundColor: c.surface,
      borderBottomWidth: 1,
      borderBottomColor: c.borderSubtle,
      gap: spacing.xs + 2,
      flexShrink: 0,
    },
    contextTopRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
    },
    modeSlot: {
      flex: 1,
      minWidth: 0,
    },
    countPill: {
      height: 36,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radius.control,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    countPillActive: {
      backgroundColor: c.signatureNavy,
      borderColor: c.signatureNavy,
    },
    countPillText: {
      fontSize: typography.caption,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.textMuted,
    },
    countPillTextActive: {
      color: c.onPrimary,
    },
    contextSecondaryRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
    },
    customerChip: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
      height: 36,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radius.control,
      backgroundColor: c.background,
      borderWidth: 1,
      borderColor: c.border,
      flex: 1,
      minWidth: 0,
    },
    customerName: {
      ...textStart,
      flex: 1,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.caption,
    },
    channelSlot: {
      flexShrink: 1,
    },
    alertDanger: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      marginHorizontal: spacing.md,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: radius.md,
      backgroundColor: c.softDanger,
      borderWidth: 1,
      borderColor: c.softDangerBorder,
    },
    alertDangerText: {
      ...textStart,
      flex: 1,
      color: c.danger,
      fontFamily: fonts.bold,
      fontSize: typography.caption,
    },
    alertInfo: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      marginHorizontal: spacing.md,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.md,
      backgroundColor: c.softWarning,
      borderWidth: 1,
      borderColor: c.softWarningBorder,
    },
    alertInfoText: {
      ...textStart,
      flex: 1,
      color: c.warning,
      fontFamily: fonts.bold,
      fontSize: typography.caption,
    },
    emptyWrap: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    list: {
      flex: 1,
      minHeight: 0,
    },
    listContent: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      gap: spacing.xs + 2,
    },
    lineCard: {
      backgroundColor: c.background,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.sm,
      gap: spacing.xs + 2,
    },
    lineCardFocused: {
      borderColor: c.brandAccent,
    },
    lineTopRow: {
      ...flexRow,
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    lineTitleWrap: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    lineTitle: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.body,
      lineHeight: 19,
    },
    lineDetails: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.medium,
      fontSize: typography.caption,
      lineHeight: 16,
    },
    lineNotePill: {
      ...flexRow,
      alignItems: 'center',
      gap: 4,
      alignSelf: 'flex-start',
      backgroundColor: c.softPrimary,
      borderRadius: radius.badge,
      paddingHorizontal: 6,
      paddingVertical: 2,
      marginTop: 2,
    },
    lineNotePillText: {
      ...textStart,
      color: c.brandAccent,
      fontFamily: fonts.bold,
      fontSize: typography.micro,
    },
    linePriceCol: {
      alignItems: 'flex-end',
      flexShrink: 0,
      gap: 1,
    },
    lineTotal: {
      ...textLtr,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.body,
      fontVariant: ['tabular-nums'],
    },
    lineUnitPrice: {
      ...textLtr,
      color: c.textCaption,
      fontFamily: fonts.medium,
      fontSize: typography.micro,
      fontVariant: ['tabular-nums'],
    },
    lineBottomRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    qtyGroup: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
      backgroundColor: c.surface,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.border,
      padding: 2,
    },
    qtyBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qtyBtnAdd: {
      backgroundColor: c.signatureNavy,
    },
    qtyValue: {
      minWidth: 26,
      textAlign: 'center',
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.body,
      fontVariant: ['tabular-nums'],
    },
    lineEndActions: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
    },
    lineIconBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lineIconBtnActive: {
      backgroundColor: c.softPrimary,
      borderColor: c.brandAccent,
    },
    lineDeleteBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.md,
      backgroundColor: c.softDanger,
      borderWidth: 1,
      borderColor: c.softDangerBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lineNoteEditor: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      paddingTop: 2,
    },
    lineNoteInput: {
      ...textStart,
      flex: 1,
      height: 38,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      paddingHorizontal: spacing.sm,
      color: c.text,
      fontFamily: fonts.medium,
      fontSize: typography.caption,
      writingDirection: appWritingDirection,
    },
    lineNoteDoneBtn: {
      height: 38,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      backgroundColor: c.signatureNavy,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lineNoteDoneText: {
      color: c.onPrimary,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.caption,
    },
    footer: {
      borderTopWidth: 1,
      borderTopColor: c.borderSubtle,
      backgroundColor: c.surface,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm + 2,
      gap: spacing.xs + 2,
      flexShrink: 0,
    },
    toolsWrap: {
      gap: spacing.xs + 2,
    },
    toolPillsRow: {
      ...flexRow,
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6,
    },
    toolPillGroup: {
      ...flexRow,
      alignItems: 'center',
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: c.background,
      borderWidth: 1,
      borderColor: c.border,
      overflow: 'hidden',
    },
    toolPillDiscountActive: {
      backgroundColor: c.softPrimary,
      borderColor: c.brandAccent,
    },
    toolPillCouponActive: {
      backgroundColor: c.softSuccess,
      borderColor: c.softSuccessBorder,
    },
    toolPillNoteActive: {
      backgroundColor: c.surfaceMuted,
      borderColor: c.signatureNavy,
    },
    toolPillBtn: {
      ...flexRow,
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.sm + 2,
      height: '100%',
    },
    toolPillText: {
      color: c.textMuted,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.caption,
    },
    toolPillAmount: {
      ...textLtr,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.caption,
      fontVariant: ['tabular-nums'],
    },
    toolPillClear: {
      width: 28,
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      borderStartWidth: StyleSheet.hairlineWidth,
      borderStartColor: c.borderSubtle,
    },
    orderNoteRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
    },
    orderNoteInput: {
      ...textStart,
      flex: 1,
      height: 38,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.background,
      paddingHorizontal: spacing.sm,
      color: c.text,
      fontFamily: fonts.medium,
      fontSize: typography.caption,
      writingDirection: appWritingDirection,
    },
    totalsSection: {
      gap: 3,
      paddingTop: 2,
    },
    summaryRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    summaryLabel: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.medium,
      fontSize: typography.caption,
    },
    summaryValue: {
      ...textLtr,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.caption,
      fontVariant: ['tabular-nums'],
    },
    feeLabel: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.medium,
      fontSize: typography.caption,
    },
    feeValue: {
      ...textLtr,
      color: c.textMuted,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.caption,
      fontVariant: ['tabular-nums'],
    },
    totalHighlight: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 6,
      marginTop: 2,
      borderTopWidth: 1,
      borderTopColor: c.borderSubtle,
    },
    totalLabel: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.sectionTitle,
    },
    checkoutRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
      paddingTop: 2,
    },
    checkoutBtn: {
      flex: 1,
    },
  });
}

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
import { POS_HOLD_CARTS_ENABLED } from '@/constants/posFeatures';
import { money, numberText } from '@/utils/format';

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
  /** Web reprint kitchen when some lines already printed (dine-in / pending takeaway). */
  onReprintKitchen?: () => void;
  /** When true, reprint is allowed without a dine-in table (active pending takeaway). */
  pendingTakeawayActive?: boolean;
  kitchenPrintEnabled?: boolean;
  onPrintTableInvoice?: () => void;
  /** Tablet split layout: denser cart chrome, utilities in top bar. */
  variant?: 'default' | 'tablet';
  allowManualDiscount?: boolean;
  manualDiscount?: string;
  manualDiscountPercent?: string;
  onManualDiscountChange?: (v: string) => void;
  onManualDiscountPercentChange?: (v: string) => void;
  allowCoupons?: boolean;
  couponCode?: string;
  onCouponCodeChange?: (v: string) => void;
  appliedCoupon?: { coupon: { code: string }; discount: number } | null;
  onValidateCoupon?: () => void;
  onRemoveCoupon?: () => void;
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

function formatCartLineSummary(item: CartLine): string {
  const parts = [item.product_name];
  if (item.variant_name) parts.push(item.variant_name);
  for (const opt of item.selected_options ?? []) {
    parts.push(`${opt.group_title}: ${opt.options.map((o) => o.name).join(', ')}`);
  }
  return parts.join(' · ');
}

function PosCartIconBtn({
  icon,
  onPress,
  disabled,
  tone = 'default',
  accessibilityLabel,
  size = 'md',
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger' | 'accent';
  accessibilityLabel: string;
  size?: 'md' | 'lg';
}) {
  const c = useColors();
  const dim = size === 'lg' ? 44 : 40;
  const iconSize = size === 'lg' ? 22 : 20;
  const bg = c.surface;
  const border = tone === 'danger' ? c.danger : tone === 'accent' ? c.accent : c.border;
  const iconColor = tone === 'danger' ? c.danger : tone === 'accent' ? c.accent : c.text;

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      style={({ pressed }) => [
        {
          width: dim,
          height: dim,
          borderRadius: radius.md,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: border,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <MaterialIcons name={icon} size={iconSize} color={iconColor} />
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
  onSaveHoldCart,
  onOpenHoldCarts,
  onOpenPendingTakeaways,
  onCashMovement,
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
  onManualDiscountPercentChange,
  allowCoupons = false,
  couponCode = '',
  onCouponCodeChange,
  appliedCoupon = null,
  onValidateCoupon,
  onRemoveCoupon,
  orderNotes = '',
  onOrderNotesChange,
  onUpdateLineNotes,
  couponMessage = null,
}: Props) {
  const isTablet = variant === 'tablet';
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const c = useColors();
  const styles = useMemo(() => createStyles(c, isTablet), [c, isTablet]);
  const dialog = useAppDialog();
  const [activeTool, setActiveTool] = useState<'discount' | 'coupon' | 'notes' | null>(null);
  const [editingNoteLineKey, setEditingNoteLineKey] = useState<string | null>(null);

  useEffect(() => {
    if (couponMessage && !appliedCoupon) setActiveTool('coupon');
  }, [couponMessage, appliedCoupon]);

  const manualDiscountVal = Math.max(0, parseFloat(manualDiscount || '0') || 0);
  const couponDiscountVal = appliedCoupon?.discount ?? 0;
  const discountPresets = useMemo(() => [0, 5, 10, 15, 20], []);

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

  return (
    <View style={[styles.panel, rtlDirection]}>
      <View style={styles.ticketBanner}>
        <View style={styles.headerTop}>
          <View style={styles.headerIconWrap}>
            <MaterialIcons name="receipt-long" size={20} color={c.onPrimary} />
          </View>
          <View style={styles.headerTitleBlock}>
            <Text style={styles.headerTitle}>الطلب الحالي</Text>
            <Text style={styles.headerSubtitle}>
              {selectedTableName
                ? `صالة · ${selectedTableName}`
                : itemCount > 0
                  ? `${numberText(itemCount)} صنف في السلة`
                  : 'تيك أواي · جاهز للإضافة'}
            </Text>
          </View>
          <View style={styles.itemCountPill}>
            <MaterialIcons name="shopping-cart" size={14} color={c.primaryForeground} />
            <Text style={styles.itemCountText}>{numberText(itemCount)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.controlsStrip}>
        <PosOrderModeToggle
          isDineIn={isDineIn}
          dineInLabel={selectedTableName}
          onSelectTakeaway={onSelectTakeaway}
          onSelectDineIn={onSelectDineIn}
          disabled={orderModeDisabled}
        />
        <Pressable
          onPress={onSelectCustomer}
          accessibilityRole="button"
          accessibilityLabel="اختيار عميل"
          style={({ pressed }) => [styles.customerChip, pressed && { opacity: 0.85 }]}
        >
          <MaterialIcons name="person-outline" size={16} color={selectedCustomerName ? c.primary : c.textMuted} />
          <Text style={[styles.customerName, !selectedCustomerName && { color: c.textMuted }]} numberOfLines={1}>
            {selectedCustomerName || 'عميل نقدي (افتراضي)'}
          </Text>
          <Text style={styles.customerAction}>{selectedCustomerName ? 'تغيير' : 'اختيار'}</Text>
        </Pressable>
        <SalesChannelChips disabled={orderModeDisabled || Boolean(selectedTableId)} />
      </View>

      {shiftError ? (
        <View style={styles.alertDanger}>
          <MaterialIcons name="error-outline" size={16} color={c.danger} />
          <Text style={styles.alertDangerText}>{shiftError}</Text>
        </View>
      ) : null}
      {pendingCount > 0 ? (
        <View style={styles.alertInfo}>
          <Text style={styles.alertInfoText}>طلبات محلية معلقة: {numberText(pendingCount)}</Text>
        </View>
      ) : null}

      {cart.length === 0 ? (
        <View style={styles.emptyWrap}>
          <AppEmptyState
            title="السلة فارغة"
            message={isTablet ? 'اختر منتجات من الكتالوج على اليمين.' : 'اختر منتجات من الكتالوج.'}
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
            const isEditingNote = editingNoteLineKey === key;
            const hasLineNote = Boolean(item.notes?.trim());
            const unitPrice = Number(item.unit_price ?? 0);
            return (
              <View style={styles.line}>
                <View style={styles.lineRow}>
                  <View style={styles.lineLeading}>
                    <Text style={styles.lineSummary} numberOfLines={1} ellipsizeMode="tail">
                      {formatCartLineSummary(item)}
                      {item.discount > 0 ? ` · -${money(item.discount)}` : ''}
                    </Text>
                    <View style={styles.lineSubRow}>
                      <Text style={styles.lineUnitPrice}>{money(unitPrice)}</Text>
                      {hasLineNote ? (
                        <View style={styles.lineNoteBadge}>
                          <MaterialIcons name="sticky-note-2" size={10} color={c.brandAccent} />
                          <Text style={styles.lineNoteBadgeText} numberOfLines={1}>
                            {item.notes}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.lineControls}>
                    <View style={styles.qtyGroup}>
                      <Pressable onPress={() => onUpdateQty(key, -1)} style={styles.qtyBtn} hitSlop={4}>
                        <MaterialIcons name="remove" size={14} color={c.text} />
                      </Pressable>
                      <Text style={styles.qtyValue}>{numberText(item.quantity)}</Text>
                      <Pressable onPress={() => onUpdateQty(key, 1)} style={[styles.qtyBtn, styles.qtyBtnAdd]} hitSlop={4}>
                        <MaterialIcons name="add" size={14} color={c.primaryForeground} />
                      </Pressable>
                    </View>

                    <Text style={styles.lineTotal}>{money(lineTotal)}</Text>

                    {onUpdateLineNotes ? (
                      <Pressable
                        onPress={() => setEditingNoteLineKey((cur) => (cur === key ? null : key))}
                        style={[styles.lineActionBtn, (hasLineNote || isEditingNote) && styles.lineActionBtnActive]}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityLabel="ملاحظة الصنف"
                      >
                        <MaterialIcons
                          name="edit-note"
                          size={17}
                          color={hasLineNote || isEditingNote ? c.brandAccent : c.textMuted}
                        />
                      </Pressable>
                    ) : null}

                    <Pressable
                      onPress={() => onRemoveLine(key)}
                      style={styles.removeBtn}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel="حذف من السلة"
                    >
                      <MaterialIcons name="delete-outline" size={17} color={c.danger} />
                    </Pressable>
                  </View>
                </View>

                {isEditingNote && onUpdateLineNotes ? (
                  <View style={styles.lineNoteEditor}>
                    <TextInput
                      value={item.notes ?? ''}
                      onChangeText={(txt) => onUpdateLineNotes(key, txt)}
                      placeholder="أضف ملاحظة للصنف / المطبخ..."
                      placeholderTextColor={c.textCaption}
                      style={styles.lineNoteInput}
                    />
                    <Pressable onPress={() => setEditingNoteLineKey(null)} style={styles.lineNoteDoneBtn}>
                      <Text style={styles.lineNoteDoneText}>تم</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}

      <View style={styles.footer}>
        {allowManualDiscount || allowCoupons || onOrderNotesChange ? (
          <View style={styles.toolsWrap}>
            <View style={styles.toolPillsRow}>
              {allowManualDiscount ? (
                <View
                  style={[
                    styles.toolPillGroup,
                    activeTool === 'discount' && styles.toolPillActive,
                    manualDiscountVal > 0 && styles.toolPillApplied,
                  ]}
                >
                  <Pressable
                    onPress={() => setActiveTool((cur) => (cur === 'discount' ? null : 'discount'))}
                    style={styles.toolPillBtn}
                  >
                    <MaterialIcons
                      name="percent"
                      size={14}
                      color={manualDiscountVal > 0 || activeTool === 'discount' ? c.brandAccent : c.textMuted}
                    />
                    <Text
                      style={[
                        styles.toolPillText,
                        (manualDiscountVal > 0 || activeTool === 'discount') && { color: c.brandAccent },
                      ]}
                    >
                      خصم
                    </Text>
                    {manualDiscountVal > 0 ? (
                      <Text style={styles.toolPillAmount}>-{money(manualDiscountVal)}</Text>
                    ) : null}
                  </Pressable>
                  {manualDiscountVal > 0 && onManualDiscountChange ? (
                    <Pressable
                      onPress={() => onManualDiscountChange('0')}
                      style={styles.toolPillClear}
                      accessibilityLabel="إزالة الخصم"
                    >
                      <MaterialIcons name="close" size={13} color={c.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {allowCoupons ? (
                <View
                  style={[
                    styles.toolPillGroup,
                    activeTool === 'coupon' && styles.toolPillActive,
                    Boolean(appliedCoupon) && styles.toolPillApplied,
                  ]}
                >
                  <Pressable
                    onPress={() => setActiveTool((cur) => (cur === 'coupon' ? null : 'coupon'))}
                    style={styles.toolPillBtn}
                  >
                    <MaterialIcons
                      name="confirmation-number"
                      size={14}
                      color={appliedCoupon || activeTool === 'coupon' ? c.brandAccent : c.textMuted}
                    />
                    {appliedCoupon ? (
                      <>
                        <Text style={[styles.toolPillText, { color: c.brandAccent }]} numberOfLines={1}>
                          {appliedCoupon.coupon.code}
                        </Text>
                        <Text style={styles.toolPillAmount}>-{money(appliedCoupon.discount)}</Text>
                      </>
                    ) : (
                      <Text
                        style={[
                          styles.toolPillText,
                          activeTool === 'coupon' && { color: c.brandAccent },
                        ]}
                      >
                        كوبون
                      </Text>
                    )}
                  </Pressable>
                  {appliedCoupon && onRemoveCoupon ? (
                    <Pressable
                      onPress={onRemoveCoupon}
                      style={styles.toolPillClear}
                      accessibilityLabel="إزالة الكوبون"
                    >
                      <MaterialIcons name="close" size={13} color={c.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {onOrderNotesChange ? (
                <View
                  style={[
                    styles.toolPillGroup,
                    activeTool === 'notes' && styles.toolPillActive,
                    Boolean(orderNotes.trim()) && styles.toolPillApplied,
                  ]}
                >
                  <Pressable
                    onPress={() => setActiveTool((cur) => (cur === 'notes' ? null : 'notes'))}
                    style={styles.toolPillBtn}
                  >
                    <MaterialIcons
                      name="sticky-note-2"
                      size={14}
                      color={orderNotes.trim() || activeTool === 'notes' ? c.brandAccent : c.textMuted}
                    />
                    <Text
                      style={[
                        styles.toolPillText,
                        (orderNotes.trim() || activeTool === 'notes') && { color: c.brandAccent },
                      ]}
                    >
                      ملاحظات
                    </Text>
                    {orderNotes.trim() ? <View style={styles.noteDot} /> : null}
                  </Pressable>
                  {orderNotes.trim() ? (
                    <Pressable
                      onPress={() => onOrderNotesChange('')}
                      style={styles.toolPillClear}
                      accessibilityLabel="مسح الملاحظة"
                    >
                      <MaterialIcons name="close" size={13} color={c.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {onOpenPendingTakeaways && !selectedTableId ? (
                <View style={[styles.toolPillGroup, pendingTakeawayActive && styles.toolPillApplied]}>
                  <Pressable onPress={onOpenPendingTakeaways} style={styles.toolPillBtn} accessibilityRole="button">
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
                      طلبات السفري
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {activeTool === 'notes' && onOrderNotesChange ? (
              <View style={styles.toolDrawer}>
                <TextInput
                  value={orderNotes}
                  onChangeText={onOrderNotesChange}
                  placeholder="أضف ملاحظة للطلب أو المطبخ..."
                  placeholderTextColor={c.textCaption}
                  multiline
                  style={styles.orderNoteInput}
                />
              </View>
            ) : null}

            {activeTool === 'discount' && allowManualDiscount ? (
              <View style={styles.toolDrawer}>
                <View style={styles.presetRow}>
                  {discountPresets.map((pct) => {
                    const expectedAmt = pct === 0 ? 0 : Math.round(subtotal * (pct / 100) * 100) / 100;
                    const isPctActive =
                      pct === 0
                        ? manualDiscountVal === 0
                        : Math.abs(manualDiscountVal - expectedAmt) < 0.01;
                    return (
                      <Pressable
                        key={pct}
                        onPress={() => {
                          if (pct === 0) {
                            onManualDiscountChange?.('0');
                          } else {
                            onManualDiscountPercentChange?.(String(pct));
                          }
                        }}
                        style={[styles.presetChip, isPctActive && styles.presetChipActive]}
                      >
                        <Text style={[styles.presetChipText, isPctActive && styles.presetChipTextActive]}>
                          {pct === 0 ? 'بدون خصم' : `${pct}%`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.discountInputsRow}>
                  <View style={styles.discountField}>
                    <Text style={styles.discountFieldLabel}>خصم %</Text>
                    <TextInput
                      value={manualDiscountPercent}
                      onChangeText={onManualDiscountPercentChange}
                      placeholder="0"
                      placeholderTextColor={c.textCaption}
                      keyboardType="decimal-pad"
                      style={styles.discountInput}
                    />
                  </View>
                  <View style={styles.discountField}>
                    <Text style={styles.discountFieldLabel}>خصم مبلغ</Text>
                    <TextInput
                      value={manualDiscount}
                      onChangeText={onManualDiscountChange}
                      placeholder="0.00"
                      placeholderTextColor={c.textCaption}
                      keyboardType="decimal-pad"
                      style={styles.discountInput}
                    />
                  </View>
                </View>
              </View>
            ) : null}

            {activeTool === 'coupon' && allowCoupons ? (
              <View style={styles.toolDrawer}>
                {appliedCoupon ? (
                  <View style={styles.couponAppliedBanner}>
                    <Text style={styles.couponAppliedText}>
                      {`${appliedCoupon.coupon.code}: -${money(appliedCoupon.discount)}`}
                    </Text>
                    {onRemoveCoupon ? (
                      <Pressable onPress={onRemoveCoupon}>
                        <Text style={styles.couponRemoveLink}>إزالة</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.couponInputRow}>
                    <TextInput
                      value={couponCode}
                      onChangeText={onCouponCodeChange}
                      placeholder="أدخل كود الكوبون..."
                      placeholderTextColor={c.textCaption}
                      autoCapitalize="characters"
                      style={styles.couponInput}
                    />
                    <Pressable
                      onPress={onValidateCoupon}
                      disabled={!couponCode.trim()}
                      style={[
                        styles.couponApplyBtn,
                        !couponCode.trim() && { opacity: 0.45 },
                      ]}
                    >
                      <Text style={styles.couponApplyBtnText}>تطبيق</Text>
                    </Pressable>
                  </View>
                )}
                {couponMessage ? <Text style={styles.couponMsg}>{couponMessage}</Text> : null}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.totalsSection}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>المجموع الفرعي</Text>
            <Text style={styles.summaryValue}>{money(subtotal)}</Text>
          </View>
          {manualDiscountVal > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={[styles.feeLabel, { color: c.brandAccent }]}>خصم يدوي</Text>
              <Text style={[styles.feeValue, { color: c.brandAccent }]}>-{money(manualDiscountVal)}</Text>
            </View>
          ) : null}
          {couponDiscountVal > 0 && appliedCoupon ? (
            <View style={styles.summaryRow}>
              <Text style={[styles.feeLabel, { color: c.brandAccent }]}>
                {`كوبون (${appliedCoupon.coupon.code})`}
              </Text>
              <Text style={[styles.feeValue, { color: c.brandAccent }]}>-{money(couponDiscountVal)}</Text>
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
            <FinancialValue amount={effectiveTotal} currency="ج.م" level="large" />
          </View>
        </View>
        <View style={styles.checkoutRow}>
          <PosCartIconBtn
            size="lg"
            icon="delete-outline"
            accessibilityLabel="مسح السلة"
            onPress={handleClearCart}
            disabled={cart.length === 0}
            tone="danger"
          />
          {showTableInvoice ? (
            <PosCartIconBtn
              size="lg"
              icon="receipt"
              accessibilityLabel="طباعة فاتورة الطاولة"
              onPress={onPrintTableInvoice!}
              disabled={cart.length === 0}
              tone="accent"
            />
          ) : null}
          {showKitchenPrint ? (
            <PosCartIconBtn
              size="lg"
              icon="print"
              accessibilityLabel="طباعة للمطبخ"
              onPress={onPrintKitchen!}
              disabled={cart.length === 0}
              tone="accent"
            />
          ) : null}
          {showKitchenReprint ? (
            <PosCartIconBtn
              size="lg"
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
            size={isTablet ? 'xl' : 'lg'}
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
      borderWidth: 0,
      borderRadius: 0,
      minWidth: 0,
      minHeight: 0,
      overflow: 'hidden',
    },
    ticketBanner: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: c.heroNavy,
      borderBottomWidth: 1,
      borderBottomColor: c.elevatedNavy,
      flexShrink: 0,
    },
    controlsStrip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      backgroundColor: c.surface,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
      gap: spacing.xs,
      flexShrink: 0,
    },
    headerTop: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
    },
    headerIconWrap: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: c.elevatedNavy,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleBlock: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    headerTitle: {
      ...textStart,
      color: c.onPrimary,
      fontSize: typography.sectionTitle,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      letterSpacing: -0.3,
    },
    headerSubtitle: {
      ...textStart,
      color: c.iceSilver,
      fontSize: typography.tiny,
      fontFamily: fonts.medium,
      fontWeight: '500',
    },
    itemCountPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: c.primary,
    },
    itemCountText: {
      color: c.primaryForeground,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.small,
      writingDirection: appWritingDirection,
    },
    customerChip: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      width: '100%',
      paddingHorizontal: spacing.md,
      paddingVertical: 8,
      borderRadius: radius.md,
      backgroundColor: c.background,
      borderWidth: 1,
      borderColor: c.border,
    },
    customerName: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.caption,
      flex: 1,
    },
    customerAction: {
      color: c.primary,
      fontFamily: fonts.bold,
      fontSize: typography.tiny,
    },
    emptyWrap: {
      flex: 1,
      minHeight: 0,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      overflow: 'hidden',
    },
    list: { flex: 1, minHeight: 0 },
    listContent: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
    line: {
      borderBottomWidth: 1,
      borderBottomColor: c.borderSubtle,
      paddingVertical: isTablet ? spacing.sm : spacing.xs + 2,
      gap: 6,
    },
    lineRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
      minHeight: 38,
    },
    lineLeading: {
      flex: 1,
      minWidth: 0,
      justifyContent: 'center',
      gap: 2,
    },
    lineSummary: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.small,
    },
    lineSubRow: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    lineUnitPrice: {
      fontSize: 11,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    lineNoteBadge: {
      ...flexRow,
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: radius.pill,
      backgroundColor: c.softPrimary,
      maxWidth: '100%',
    },
    lineNoteBadgeText: {
      fontSize: 10,
      fontFamily: fonts.bold,
      color: c.brandAccent,
    },
    lineControls: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
      flexShrink: 0,
    },
    qtyGroup: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      padding: 3,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      flexShrink: 0,
    },
    lineTotal: {
      ...textLtr,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.small,
      minWidth: 50,
      textAlign: 'left',
      flexShrink: 0,
    },
    qtyBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qtyBtnAdd: {
      backgroundColor: c.primary,
      borderColor: c.primary,
    },
    qtyValue: {
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: 13,
      color: c.text,
      minWidth: 20,
      textAlign: 'center',
    },
    lineActionBtn: {
      width: 28,
      height: 28,
      borderRadius: radius.sm,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lineActionBtnActive: {
      backgroundColor: c.softPrimary,
      borderWidth: 1,
      borderColor: c.softPrimaryBorder,
    },
    removeBtn: {
      width: 28,
      height: 28,
      borderRadius: radius.sm,
      backgroundColor: c.softDanger,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lineNoteEditor: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
      paddingTop: 2,
    },
    lineNoteInput: {
      flex: 1,
      height: 32,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: c.softPrimaryBorder,
      backgroundColor: c.background,
      paddingHorizontal: 8,
      fontSize: 11.5,
      fontFamily: fonts.medium,
      color: c.text,
      textAlign: 'right',
    },
    lineNoteDoneBtn: {
      height: 32,
      paddingHorizontal: 12,
      borderRadius: radius.sm,
      backgroundColor: c.signatureNavy,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lineNoteDoneText: {
      fontSize: 11.5,
      fontFamily: fonts.bold,
      color: c.primaryForeground,
    },
    noteDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: c.brandAccent,
    },
    orderNoteInput: {
      minHeight: 48,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      paddingHorizontal: 10,
      paddingVertical: 6,
      fontSize: 12,
      fontFamily: fonts.medium,
      color: c.text,
      textAlign: 'right',
    },
    footer: {
      width: '100%',
      minWidth: 0,
      overflow: 'hidden',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
      paddingHorizontal: spacing.md,
      paddingVertical: isTablet ? spacing.md : spacing.xs,
      gap: isTablet ? spacing.md : spacing.xs,
      backgroundColor: c.surface,
      flexShrink: 0,
    },
    totalsSection: {
      width: '100%',
      minWidth: 0,
      gap: spacing.xs,
      paddingVertical: spacing.sm,
      backgroundColor: c.surface,
    },
    summaryRow: {
      ...flexRow,
      width: '100%',
      minWidth: 0,
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 24,
    },
    summaryLabel: {
      ...textStart,
      flex: 1,
      minWidth: 0,
      color: c.textMuted,
      fontSize: typography.small,
      fontFamily: fonts.medium,
      fontWeight: '500',
    },
    summaryValue: {
      flexShrink: 0,
      color: c.text,
      fontSize: typography.body,
      fontFamily: fonts.bold,
      fontWeight: '700',
      writingDirection: appWritingDirection,
    },
    feeLabel: {
      ...textStart,
      color: c.textCaption,
      fontSize: typography.tiny,
      fontFamily: fonts.medium,
      fontWeight: '500',
    },
    feeValue: {
      color: c.textMuted,
      fontSize: typography.small,
      fontFamily: fonts.bold,
      fontWeight: '700',
      writingDirection: appWritingDirection,
    },
    totalHighlight: {
      ...flexRow,
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: spacing.sm,
      paddingTop: spacing.md,
      paddingHorizontal: 0,
      paddingBottom: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
    totalLabel: {
      color: c.primary,
      fontSize: typography.body,
      fontFamily: fonts.bold,
      fontWeight: '700',
      writingDirection: appWritingDirection,
    },
    totalValue: {
      color: c.primary,
      fontSize: isTablet ? typography.posTotal : typography.sectionTitle,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      writingDirection: appWritingDirection,
      letterSpacing: -0.4,
    },
    alertDanger: {
      ...flexRow,
      gap: spacing.sm,
      backgroundColor: c.surface,
      borderRadius: radius.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.danger,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginHorizontal: spacing.md,
      alignItems: 'center',
    },
    alertDangerText: { ...textStart, color: c.danger, fontSize: typography.tiny, fontFamily: fonts.bold, fontWeight: '700', flex: 1 },
    alertInfo: {
      backgroundColor: c.surface,
      borderRadius: radius.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.info,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginHorizontal: spacing.md,
    },
    alertInfoText: { ...textStart, color: c.info, fontSize: typography.tiny, fontFamily: fonts.bold, fontWeight: '700' },
    checkoutRow: {
      ...flexRow,
      width: '100%',
      minWidth: 0,
      alignItems: 'center',
      gap: spacing.xs,
    },
    checkoutBtn: {
      flex: 1,
      minWidth: 0,
      flexShrink: 1,
      borderRadius: radius.md,
    },
    toolsWrap: {
      gap: spacing.xs,
    },
    toolPillsRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      flexWrap: 'wrap',
    },
    toolPillGroup: {
      ...flexRow,
      alignItems: 'center',
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.background,
      overflow: 'hidden',
    },
    toolPillActive: {
      borderColor: c.brandAccent,
      backgroundColor: c.softPrimary,
    },
    toolPillApplied: {
      borderColor: c.softPrimaryBorder,
      backgroundColor: c.softPrimary,
    },
    toolPillBtn: {
      ...flexRow,
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    toolPillText: {
      fontSize: 11.5,
      fontFamily: fonts.bold,
      color: c.textMuted,
    },
    toolPillAmount: {
      fontSize: 11,
      fontFamily: fonts.extraBold,
      color: c.brandAccent,
    },
    toolPillClear: {
      paddingHorizontal: 6,
      paddingVertical: 5,
      borderStartWidth: 1,
      borderStartColor: c.borderSubtle,
    },
    toolDrawer: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.background,
      padding: spacing.sm,
      gap: spacing.xs,
    },
    presetRow: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: 5,
    },
    presetChip: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    presetChipActive: {
      backgroundColor: c.primary,
      borderColor: c.primary,
    },
    presetChipText: {
      fontSize: 11,
      fontFamily: fonts.bold,
      color: c.textMuted,
    },
    presetChipTextActive: {
      color: c.primaryForeground,
    },
    discountInputsRow: {
      ...flexRow,
      gap: spacing.xs,
    },
    discountField: {
      flex: 1,
      gap: 2,
    },
    discountFieldLabel: {
      ...textStart,
      fontSize: 10,
      fontFamily: fonts.bold,
      color: c.textMuted,
    },
    discountInput: {
      height: 34,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      paddingHorizontal: 8,
      fontSize: 12,
      fontFamily: fonts.bold,
      color: c.text,
      textAlign: 'center',
    },
    couponInputRow: {
      ...flexRow,
      gap: spacing.xs,
      alignItems: 'center',
    },
    couponInput: {
      flex: 1,
      height: 34,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      paddingHorizontal: 10,
      fontSize: 12,
      fontFamily: fonts.bold,
      color: c.text,
      textAlign: 'right',
    },
    couponApplyBtn: {
      height: 34,
      paddingHorizontal: 14,
      borderRadius: radius.sm,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    couponApplyBtnText: {
      fontSize: 12,
      fontFamily: fonts.bold,
      color: c.primaryForeground,
    },
    couponAppliedBanner: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.sm,
      backgroundColor: c.softSuccess,
    },
    couponAppliedText: {
      fontSize: 12,
      fontFamily: fonts.bold,
      color: c.success,
    },
    couponRemoveLink: {
      fontSize: 11.5,
      fontFamily: fonts.bold,
      color: c.danger,
    },
    couponMsg: {
      ...textStart,
      fontSize: 11,
      fontFamily: fonts.medium,
      color: c.brandAccent,
    },
  });
}

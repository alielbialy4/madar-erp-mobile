import React, { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText as Text } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { PosOrderModeToggle } from '@/components/pos/PosOrderModeToggle';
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
  onCashMovement?: () => void;
  onUpdateQty: (lineKey: string, delta: number) => void;
  onEditLine?: (lineKey: string, line: CartLine) => void;
  onRemoveLine: (lineKey: string) => void;
  onPrintKitchen?: () => void;
  kitchenPrintEnabled?: boolean;
  onPrintTableInvoice?: () => void;
  pendingTakeawaysCount?: number;
  activePendingTakeawayRef?: string | null;
  unpaidTakeawayKitchenEnabled?: boolean;
  pendingTakeawayBusy?: boolean;
  onOpenPendingTakeaways?: () => void;
  onSendTakeawayToKitchen?: () => void;
  onCancelPendingTakeaway?: () => void;
  onPreviewLastReceipt?: () => void;
  /** Tablet split layout: denser cart chrome, utilities in top bar. */
  variant?: 'default' | 'tablet';
};

function splitFeeLabel(label: string): { name: string; value: string } {
  const idx = label.indexOf(':');
  if (idx === -1) return { name: label, value: '' };
  return { name: label.slice(0, idx).trim(), value: label.slice(idx + 1).trim() };
}

function formatCartLineSummary(item: CartLine): string {
  const parts = [item.product_name];
  if (item.unit_name) {
    const localizedUnit =
      item.unit_name.trim().toLowerCase() === 'piece' ? 'قطعة' : item.unit_name;
    parts.push(localizedUnit);
  }
  if (item.variant_name) parts.push(item.variant_name);
  for (const opt of item.selected_options ?? []) {
    parts.push(`${opt.group_title}: ${opt.options.map((o) => o.name).join(', ')}`);
  }
  if (item.notes?.trim()) parts.push(`ملاحظة: ${item.notes.trim()}`);
  return parts.join(' · ');
}

function PosCartIconBtn({
  icon,
  label,
  onPress,
  disabled,
  tone = 'default',
  accessibilityLabel,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger' | 'accent';
  accessibilityLabel: string;
  size?: 'md' | 'lg';
}) {
  const c = useColors();
  const bg = tone === 'danger' ? c.softDanger : tone === 'accent' ? c.selectedSurface : c.surfaceMuted;
  const border = tone === 'danger' ? c.softDangerBorder : tone === 'accent' ? c.softPrimaryBorder : c.borderSubtle;
  const fg = tone === 'danger' ? c.danger : tone === 'accent' ? c.accent : c.text;

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      style={({ pressed }) => [
        {
          flex: 1,
          minWidth: 52,
          minHeight: 42,
          paddingHorizontal: 6,
          paddingVertical: 4,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <AppIcon name={icon} size={17} color={fg} weight={tone !== 'default' ? 'duotone' : 'regular'} />
      <Text style={{ fontSize: 10, lineHeight: 12, fontFamily: fonts.bold, color: fg }} numberOfLines={1}>
        {label}
      </Text>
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
  onCashMovement,
  onUpdateQty,
  onEditLine,
  onRemoveLine,
  onPrintKitchen,
  kitchenPrintEnabled = false,
  onPrintTableInvoice,
  pendingTakeawaysCount = 0,
  activePendingTakeawayRef = null,
  unpaidTakeawayKitchenEnabled = false,
  pendingTakeawayBusy = false,
  onOpenPendingTakeaways,
  onSendTakeawayToKitchen,
  onCancelPendingTakeaway,
  onPreviewLastReceipt,
  variant = 'default',
}: Props) {
  const isTablet = variant === 'tablet';
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const c = useColors();
  const styles = useMemo(() => createStyles(c, isTablet), [c, isTablet]);
  const dialog = useAppDialog();
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) => (lang === 'fr' ? fr : lang === 'en' ? en : ar);

  const isPendingTakeawayActive = Boolean(activePendingTakeawayRef);
  const isDineIn = Boolean(selectedTableId);
  const showKitchenPrint =
    Boolean(onPrintKitchen) && kitchenPrintEnabled && (isDineIn || !unpaidTakeawayKitchenEnabled);
  const showTakeawayKitchenSend =
    Boolean(onSendTakeawayToKitchen) &&
    !isDineIn &&
    (unpaidTakeawayKitchenEnabled || isPendingTakeawayActive);
  const showTableInvoice = Boolean(onPrintTableInvoice) && Boolean(selectedTableId);

  const handleClearCart = () => {
    if (cart.length === 0) return;
    void dialog
      .confirm({
        title: L('مسح السلة', 'Clear cart', 'Vider le panier'),
        message: L('هل تريد مسح جميع الأصناف من السلة؟', 'Remove all items from the current cart?', 'Voulez-vous retirer tous les articles du panier ?'),
        confirmLabel: L('مسح', 'Clear', 'Vider'),
        cancelLabel: L('إلغاء', 'Cancel', 'Annuler'),
        tone: 'danger',
        icon: 'delete-outline',
      })
      .then((ok) => {
        if (ok) onClearCart();
      });
  };

  const cartSubtitle =
    itemCount > 0
      ? lang === 'fr'
        ? `${numberText(itemCount)} ${itemCount === 1 ? 'article dans le panier' : 'articles dans le panier'}`
        : lang === 'en'
          ? `${numberText(itemCount)} ${itemCount === 1 ? 'item in cart' : 'items in cart'}`
          : `${numberText(itemCount)} صنف في السلة`
      : L('لا توجد أصناف في السلة بعد', 'No items in cart yet', 'Aucun article dans le panier');

  return (
    <View style={[styles.panel, rtlDirection]}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.headerIconWrap}>
            <AppIcon name="receipt-long" size={20} color={c.accent} weight="duotone" />
          </View>
          <View style={styles.headerTitleBlock}>
            <Text translate={false} style={styles.headerTitle}>{L('الطلب الحالي', 'Current Order', 'Commande actuelle')}</Text>
            <Text translate={false} style={styles.headerSubtitle}>
              {cartSubtitle}
            </Text>
          </View>
          <View style={styles.itemCountPill}>
            <AppIcon name="shopping-cart" size={16} color={c.accent} weight="duotone" />
            <Text numeric style={styles.itemCountText}>{numberText(itemCount)}</Text>
          </View>
        </View>
        {selectedCustomerName ? (
          <View style={styles.customerChip}>
            <AppIcon name="person" size={16} color={c.accent} weight="duotone" />
            <Text style={styles.customerName} numberOfLines={1}>
              {selectedCustomerName}
            </Text>
          </View>
        ) : null}
        <PosOrderModeToggle
          isDineIn={isDineIn}
          dineInLabel={selectedTableName}
          onSelectTakeaway={onSelectTakeaway}
          onSelectDineIn={onSelectDineIn}
          disabled={orderModeDisabled}
        />
      </View>

      {shiftError ? (
        <View style={styles.alertDanger}>
          <AppIcon name="error-outline" size={16} color={c.danger} weight="fill" />
          <Text style={styles.alertDangerText}>{shiftError}</Text>
        </View>
      ) : null}
      {isPendingTakeawayActive ? (
        <View style={[styles.alertInfo, { borderColor: c.warning, justifyContent: 'space-between' }]}>
          <Text style={[styles.alertInfoText, { color: c.warning }]}>
            طلب تيك أواي معلق: {activePendingTakeawayRef}
          </Text>
          {onCancelPendingTakeaway ? (
            <Pressable onPress={onCancelPendingTakeaway} disabled={pendingTakeawayBusy} hitSlop={6}>
              <Text style={{ color: c.danger, fontFamily: fonts.bold, fontSize: typography.caption }}>إلغاء الطلب</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {pendingTakeawaysCount > 0 && onOpenPendingTakeaways ? (
        <Pressable
          onPress={onOpenPendingTakeaways}
          style={[styles.alertInfo, { justifyContent: 'space-between' }]}
          accessibilityRole="button"
        >
          <Text style={styles.alertInfoText}>
            طلبات تيك أواي معلقة بانتظار الدفع: {numberText(pendingTakeawaysCount)}
          </Text>
          <Text style={{ color: c.primary, fontFamily: fonts.bold, fontSize: typography.caption }}>استعراض</Text>
        </Pressable>
      ) : null}
      {pendingCount > 0 ? (
        <View style={styles.alertInfo}>
          <Text style={styles.alertInfoText}>طلبات محلية معلقة: {numberText(pendingCount)}</Text>
        </View>
      ) : null}

      {cart.length === 0 ? (
        <View style={[styles.emptyWrap, { gap: spacing.md }]}>
          <AppEmptyState
            title={L('السلة فارغة', 'Cart is empty', 'Le panier est vide')}
            message={L(
              'اختر الأصناف من كتالوج المنتجات لإضافتها إلى الطلب.',
              'Tap products in the catalog to add them to this order.',
              'Touchez les produits du catalogue pour les ajouter à la commande.',
            )}
          />
          {onPreviewLastReceipt ? (
            <AppButton
              title={L('معاينة الإيصال الأخير', 'Preview last receipt', 'Aperçu du dernier reçu')}
              variant="secondary"
              size="sm"
              onPress={onPreviewLastReceipt}
            />
          ) : null}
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
            const subParts: string[] = [];
            if (item.unit_name) {
              const u = item.unit_name.trim().toLowerCase() === 'piece' ? L('قطعة', 'Piece', 'Pièce') : item.unit_name;
              subParts.push(u);
            }
            if (item.variant_name) subParts.push(item.variant_name);
            for (const opt of item.selected_options ?? []) {
              subParts.push(`${opt.group_title}: ${opt.options.map((o) => o.name).join(', ')}`);
            }
            if (item.notes?.trim()) subParts.push(`${L('ملاحظة', 'Note', 'Note')}: ${item.notes.trim()}`);
            if (item.discount > 0) subParts.push(`${L('خصم', 'Disc.', 'Remise')} -${money(item.discount)}`);
            return (
              <View style={styles.line}>
                <View style={styles.lineTopRow}>
                  <Pressable
                    onPress={onEditLine ? () => onEditLine(key, item) : undefined}
                    disabled={!onEditLine}
                    style={[styles.lineLeading, { ...flexRow, alignItems: 'flex-start', gap: spacing.xs }]}
                    accessibilityRole={onEditLine ? 'button' : undefined}
                    accessibilityLabel={onEditLine ? `${L('تعديل', 'Edit', 'Modifier')} ${item.product_name}` : undefined}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text translate={false} style={[styles.lineSummary, { fontFamily: fonts.bold }]} numberOfLines={2}>
                        {item.product_name}
                      </Text>
                      {subParts.length > 0 ? (
                        <Text translate={false} style={[styles.lineMetaSub, { color: c.textMuted }]} numberOfLines={2}>
                          {subParts.join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    {onEditLine ? (
                      <AppIcon name="tune" size={14} color={c.textCaption} />
                    ) : null}
                  </Pressable>
                  <Text numeric translate={false} style={styles.lineTotal}>{money(lineTotal)}</Text>
                </View>
                <View style={styles.lineControlsRow}>
                  <View style={styles.qtyGroup}>
                    <Pressable onPress={() => onUpdateQty(key, -1)} style={styles.qtyBtn} hitSlop={4}>
                      <AppIcon name="remove" size={15} color={c.textMuted} weight="bold" />
                    </Pressable>
                    <Text numeric style={styles.qtyValue}>{numberText(item.quantity)}</Text>
                    <Pressable onPress={() => onUpdateQty(key, 1)} style={styles.qtyBtn} hitSlop={4}>
                      <AppIcon name="add" size={15} color={c.accent} weight="bold" />
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => onRemoveLine(key)}
                    style={styles.removeBtn}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={L('حذف من السلة', 'Remove from cart', 'Retirer du panier')}
                  >
                    <AppIcon name="delete-outline" size={17} color={c.danger} />
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      <View style={styles.footer}>
        <View style={styles.totalsSection}>
          <View style={styles.summaryRow}>
            <Text translate={false} style={styles.summaryLabel}>{L('المجموع الفرعي', 'Subtotal', 'Sous-total')}</Text>
            <Text numeric style={styles.summaryValue}>{money(subtotal)}</Text>
          </View>
          {taxLabel ? (() => {
            const fee = splitFeeLabel(taxLabel);
            return (
              <View style={styles.summaryRow}>
                <Text style={styles.feeLabel}>{fee.name}</Text>
                <Text numeric style={styles.feeValue}>{fee.value}</Text>
              </View>
            );
          })() : null}
          {serviceChargeLabel ? (() => {
            const fee = splitFeeLabel(serviceChargeLabel);
            return (
              <View style={styles.summaryRow}>
                <Text style={styles.feeLabel}>{fee.name}</Text>
                <Text numeric style={styles.feeValue}>{fee.value}</Text>
              </View>
            );
          })() : null}
          {deliveryFeeLabel ? (() => {
            const fee = splitFeeLabel(deliveryFeeLabel);
            return (
              <View style={styles.summaryRow}>
                <Text style={styles.feeLabel}>{fee.name}</Text>
                <Text numeric style={styles.feeValue}>{fee.value}</Text>
              </View>
            );
          })() : null}
          {splitPaid != null ? (
            <View style={styles.summaryRow}>
              <Text style={styles.feeLabel}>المدفوع</Text>
              <Text numeric style={styles.feeValue}>{money(splitPaid)}</Text>
            </View>
          ) : null}
          {splitRemaining != null ? (
            <View style={styles.summaryRow}>
              <Text style={styles.feeLabel}>المتبقي</Text>
              <Text numeric style={styles.feeValue}>{money(splitRemaining)}</Text>
            </View>
          ) : null}
          <View style={styles.totalHighlight}>
            <Text translate={false} style={styles.totalLabel}>{L('الإجمالي', 'Total', 'Total')}</Text>
            <FinancialValue amount={effectiveTotal} currency="ج.م" level="large" />
          </View>
        </View>
        <View style={styles.checkoutRow}>
          <View style={styles.checkoutIcons}>
            <PosCartIconBtn
              icon="person-outline"
              label={selectedCustomerName ? L('عميل ✓', 'Customer', 'Client') : L('العميل', 'Customer', 'Client')}
              accessibilityLabel={L('اختيار عميل', 'Select customer', 'Choisir un client')}
              onPress={onSelectCustomer}
              tone={selectedCustomerName ? 'accent' : 'default'}
            />
            {onOpenPendingTakeaways ? (
              <PosCartIconBtn
                icon="schedule"
                label={
                  pendingTakeawaysCount > 0
                    ? `${L('معلق', 'Pending', 'Attente')} (${numberText(pendingTakeawaysCount)})`
                    : L('معلق', 'Pending', 'Attente')
                }
                accessibilityLabel={L('التيك أواي المعلق', 'Pending takeaways', 'À emporter en attente')}
                onPress={onOpenPendingTakeaways}
                tone={pendingTakeawaysCount > 0 ? 'accent' : 'default'}
              />
            ) : null}
            {POS_HOLD_CARTS_ENABLED && onOpenHoldCarts ? (
              <PosCartIconBtn
                icon="inventory-2"
                label={L('السلات', 'Held', 'Paniers')}
                accessibilityLabel={L('السلات المحفوظة', 'Held carts', 'Paniers en attente')}
                onPress={onOpenHoldCarts}
              />
            ) : null}
            {POS_HOLD_CARTS_ENABLED && onSaveHoldCart ? (
              <PosCartIconBtn
                icon="pause-circle-outline"
                label={L('تعليق', 'Hold', 'Pause')}
                accessibilityLabel={L('حفظ السلة', 'Hold cart', 'Mettre en attente')}
                onPress={onSaveHoldCart}
                disabled={cart.length === 0}
              />
            ) : null}
            {showTableInvoice ? (
              <PosCartIconBtn
                icon="receipt"
                label={L('فاتورة', 'Bill', 'Addition')}
                accessibilityLabel={L('طباعة فاتورة الطاولة', 'Print table bill', 'Imprimer l’addition')}
                onPress={onPrintTableInvoice!}
                disabled={cart.length === 0}
                tone="accent"
              />
            ) : null}
            {showTakeawayKitchenSend ? (
              <PosCartIconBtn
                icon="soup-kitchen"
                label={L('للمطبخ', 'Kitchen', 'Cuisine')}
                accessibilityLabel={L('حفظ وإرسال للمطبخ', 'Save & send to kitchen', 'Enregistrer et envoyer en cuisine')}
                onPress={onSendTakeawayToKitchen!}
                disabled={cart.length === 0 || pendingTakeawayBusy}
                tone="accent"
              />
            ) : null}
            {showKitchenPrint ? (
              <PosCartIconBtn
                icon="print"
                label={L('مطبخ', 'Kitchen', 'Cuisine')}
                accessibilityLabel={L('طباعة للمطبخ', 'Print kitchen ticket', 'Imprimer bon cuisine')}
                onPress={onPrintKitchen!}
                disabled={cart.length === 0}
                tone="accent"
              />
            ) : onCashMovement ? (
              <PosCartIconBtn
                icon="payments"
                label={L('نقدية', 'Cash', 'Espèces')}
                accessibilityLabel={L('حركة نقدية', 'Cash movement', 'Mouvement espèces')}
                onPress={onCashMovement}
                tone="accent"
              />
            ) : null}
            <PosCartIconBtn
              icon="delete-outline"
              label={L('مسح', 'Clear', 'Vider')}
              accessibilityLabel={L('مسح السلة', 'Clear cart', 'Vider le panier')}
              onPress={handleClearCart}
              disabled={cart.length === 0}
              tone="danger"
            />
          </View>
          <AppButton
            title={`${
              isPendingTakeawayActive
                ? L('تحصيل الطلب المعلق', 'Collect pending order', 'Encaisser la commande')
                : L('الدفع', 'Pay', 'Payer')
            } — ${money(effectiveTotal)}`}
            disabled={cart.length === 0 || !hasShift || pendingTakeawayBusy}
            loading={pendingTakeawayBusy}
            onPress={onCheckout}
            size="xl"
            fullWidth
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
      backgroundColor: c.surface,
      borderWidth: 0,
      borderRadius: 0,
      minWidth: 0,
      minHeight: 0,
    },
    header: {
      paddingHorizontal: isTablet ? spacing.lg : spacing.md,
      paddingTop: isTablet ? spacing.md : spacing.sm,
      paddingBottom: isTablet ? spacing.md : spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
      backgroundColor: c.surface,
      gap: isTablet ? spacing.sm : spacing.xs + 2,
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
      backgroundColor: c.surfaceMuted,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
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
      color: c.text,
      fontSize: typography.sectionTitle,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      letterSpacing: -0.3,
    },
    headerSubtitle: {
      ...textStart,
      color: c.textCaption,
      fontSize: typography.tiny,
      fontFamily: fonts.medium,
      fontWeight: '500',
    },
    itemCountPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: radius.control,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    itemCountText: {
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.small,
      writingDirection: appWritingDirection,
    },
    customerChip: {
      ...flexRow,
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: spacing.xs,
      maxWidth: '100%',
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.control,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderSubtle,
    },
    customerName: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.small,
      flexShrink: 1,
    },
    emptyWrap: { flex: 1, justifyContent: 'center', padding: spacing.lg },
    list: { flex: 1, minHeight: 0 },
    listContent: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
    line: {
      borderBottomWidth: 1,
      borderBottomColor: c.borderSubtle,
      paddingVertical: spacing.sm,
      gap: spacing.xs + 2,
    },
    lineTopRow: {
      ...flexRow,
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    lineControlsRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    lineMetaSub: {
      ...textStart,
      fontSize: typography.micro,
      fontFamily: fonts.regular,
    },
    lineRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 36,
    },
    lineLeading: {
      flex: 1,
      minWidth: 0,
      justifyContent: 'center',
    },
    lineSummary: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.medium,
      fontSize: typography.small,
    },
    qtyGroup: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      flexShrink: 0,
      paddingHorizontal: spacing.xs,
    },
    lineTotal: {
      ...textLtr,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.small,
      flexShrink: 0,
      marginStart: spacing.xs,
    },
    qtyBtn: {
      width: 28,
      height: 28,
      borderRadius: radius.sm,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qtyValue: {
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.label,
      color: c.text,
      minWidth: 22,
      textAlign: 'center',
    },
    removeBtn: {
      width: 28,
      height: 28,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    footer: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
      paddingHorizontal: spacing.md,
      paddingVertical: isTablet ? spacing.md : spacing.sm,
      gap: isTablet ? spacing.md : spacing.xs + 2,
      backgroundColor: c.surface,
    },
    totalsSection: {
      gap: 2,
      paddingVertical: isTablet ? spacing.xs : 2,
      backgroundColor: c.surface,
    },
    summaryRow: {
      ...flexRow,
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 24,
    },
    summaryLabel: {
      ...textStart,
      color: c.textMuted,
      fontSize: typography.small,
      fontFamily: fonts.medium,
      fontWeight: '500',
    },
    summaryValue: {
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
      marginTop: isTablet ? spacing.sm : spacing.xs,
      paddingTop: isTablet ? spacing.md : spacing.xs + 2,
      paddingHorizontal: 0,
      paddingBottom: isTablet ? spacing.sm : spacing.xs,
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
      flexDirection: 'column',
      alignItems: 'stretch',
      gap: spacing.sm,
    },
    checkoutBtn: {
      width: '100%',
      minWidth: 0,
      borderRadius: radius.md,
    },
    checkoutIcons: {
      ...flexRow,
      flexWrap: 'nowrap',
      alignItems: 'stretch',
      gap: spacing.xs,
    },
  });
}

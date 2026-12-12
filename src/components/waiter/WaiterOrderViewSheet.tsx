import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppButton, AppIcon } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { numberText } from '@/utils/format';

import { getOrderStatusStyle } from '@/constants/statusColors';

type OrderItem = {
  id?: number;
  quantity?: number;
  unit_price?: number;
  subtotal?: number;
  notes?: string | null;
  kitchen_status?: string;
  product?: { name?: string };
  variant?: { name?: string } | null;
  unit?: { name?: string } | null;
  options?: Array<{
    product_option_group_title?: string;
    product_option_name?: string;
    group_title?: string;
    options?: Array<{ name?: string }>;
  }>;
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'قيد الانتظار',
  preparing: 'قيد التحضير',
  ready: 'جاهز',
  served: 'تم التقديم',
  completed: 'مكتمل',
  cancelled: 'ملغى',
};

type Props = {
  tableName: string;
  order: Record<string, unknown>;
  busy: boolean;
  canSettle: boolean;
  settleBlockedReason?: string | null;
  canSendKitchen?: boolean;
  canMarkServed?: boolean;
  onClose: () => void;
  onStartAdd: () => void;
  onSendKitchen: () => void;
  onMarkServed?: () => void;
  onSettle: () => void;
  onOpenTableOrder: () => void;
};

export function WaiterOrderViewSheet({
  tableName,
  order,
  busy,
  canSettle,
  settleBlockedReason,
  canSendKitchen = true,
  canMarkServed = false,
  onClose: _onClose,
  onStartAdd,
  onSendKitchen,
  onMarkServed,
  onSettle,
  onOpenTableOrder,
}: Props) {
  const c = useColors();
  const items = useMemo(() => (order.items as OrderItem[] | undefined) ?? [], [order.items]);
  const status = String(order.status ?? 'pending');
  const statusTheme = getOrderStatusStyle(c, status);
  const itemCount = useMemo(
    () => items.reduce((sum, it) => sum + Number(it.quantity ?? 0), 0),
    [items],
  );

  return (
    <View style={styles.root}>
      <View style={[styles.head, { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted }]}>
        <View style={styles.headTop}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <View style={styles.headLabel}>
              <AppIcon name="receipt-long" size={14} color={c.accent} weight="duotone" />
              <Text style={[styles.headLabelText, { color: c.textMuted }]}>إجمالي الطلب الحالي</Text>
            </View>
            <FinancialValue amount={Number(order.total ?? 0)} currency="ج.م" level="large" />
          </View>
          <View style={[styles.tableBadge, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}>
            <AppIcon name="table-restaurant" size={13} color={c.accent} />
            <Text style={[styles.tableBadgeText, { color: c.text }]} numberOfLines={1}>
              {tableName}
            </Text>
          </View>
        </View>
        <View style={[styles.metaRow, { borderTopColor: c.borderSubtle }]}>
          <Text style={[styles.orderId, { color: c.textMuted }]}>{`\u2066\u200E#${numberText(order.id)}\u2069`}</Text>
          <View style={[styles.statusPill, { backgroundColor: statusTheme.bg, borderColor: statusTheme.border }]}>
            <Text style={[styles.statusText, { color: statusTheme.fg }]}>
              {STATUS_LABELS[status] ?? status}
            </Text>
          </View>
          <View style={[styles.countPill, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}>
            <Text style={[styles.countText, { color: c.text }]}>{numberText(itemCount)} صنف</Text>
          </View>
        </View>
      </View>

      <ScrollView style={styles.linesScroll} contentContainerStyle={styles.linesInner}>
        {items.length === 0 ? (
          <Text style={{ textAlign: 'center', color: c.textMuted, paddingVertical: spacing.xl }}>
            لا توجد أصناف
          </Text>
        ) : (
          items.map((it, i) => {
            const qty = Number(it.quantity ?? 0);
            const lineTotal = Number(it.subtotal ?? qty * Number(it.unit_price ?? 0));
            return (
              <View
                key={String(it.id ?? i)}
                style={[styles.lineCard, { borderColor: c.borderSubtle, backgroundColor: c.surface }]}
              >
                <View style={[styles.lineQtyBadge, { backgroundColor: c.primary }]}>
                  <Text style={[styles.lineQtyText, { color: c.primaryForeground }]}>{numberText(qty)}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.lineRow}>
                    <Text style={[styles.lineName, { color: c.text }]} numberOfLines={2}>
                      {it.product?.name ?? 'صنف'}
                      {it.unit?.name ? ` (${it.unit.name})` : ''}
                      {it.variant?.name ? ` · ${it.variant.name}` : ''}
                    </Text>
                    <FinancialValue amount={lineTotal} currency="ج.م" level="inline" />
                  </View>
                  {Array.isArray(it.options) && it.options.length > 0 ? (
                    <Text style={[styles.lineNotes, { color: c.textCaption }]}>
                      {it.options
                        .map((o) =>
                          Array.isArray(o.options)
                            ? `${o.group_title ?? ''}: ${o.options.map((x) => x.name).filter(Boolean).join('، ')}`
                            : o.product_option_name ?? '',
                        )
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  ) : null}
                  {it.notes ? (
                    <Text style={[styles.lineNotes, { color: c.textMuted }]}>ملاحظة: {it.notes}</Text>
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <View style={[styles.summary, { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted, gap: 6 }]}>
        {Number(order.subtotal ?? 0) > 0 && Number(order.subtotal ?? 0) !== Number(order.total ?? 0) ? (
          <View style={styles.summaryRow}>
            <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>المجموع الفرعي</Text>
            <FinancialValue amount={Number(order.subtotal ?? 0)} currency="ج.م" level="inline" />
          </View>
        ) : null}
        {Number(order.promotion_discount ?? 0) > 0 ? (
          <View style={styles.summaryRow}>
            <Text style={{ ...textStart, color: c.success, fontSize: typography.small }}>خصم العروض</Text>
            <FinancialValue amount={Number(order.promotion_discount ?? 0)} currency="ج.م" level="inline" tone="positive" prefix="-" />
          </View>
        ) : null}
        {Number(order.discount ?? 0) - Number(order.promotion_discount ?? 0) > 0.009 ? (
          <View style={styles.summaryRow}>
            <Text style={{ ...textStart, color: c.success, fontSize: typography.small }}>الخصم</Text>
            <FinancialValue
              amount={Math.max(0, Number(order.discount ?? 0) - Number(order.promotion_discount ?? 0))}
              currency="ج.م"
              level="inline"
              tone="positive"
              prefix="-"
            />
          </View>
        ) : null}
        {Number(order.tax ?? 0) > 0 ? (
          <View style={styles.summaryRow}>
            <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>الضريبة</Text>
            <FinancialValue amount={Number(order.tax ?? 0)} currency="ج.م" level="inline" />
          </View>
        ) : null}
        {Number(order.service_charge ?? 0) > 0 ? (
          <View style={styles.summaryRow}>
            <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>رسوم الخدمة</Text>
            <FinancialValue amount={Number(order.service_charge ?? 0)} currency="ج.م" level="inline" />
          </View>
        ) : null}
        <View style={[styles.summaryRow, { paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSubtle }]}>
          <Text style={{ ...textStart, color: c.text, fontFamily: fonts.bold }}>الإجمالي</Text>
          <FinancialValue amount={Number(order.total ?? 0)} currency="ج.م" level="value" />
        </View>
      </View>

      <View style={styles.actions}>
        <View style={styles.actionRow}>
          <AppButton
            title="+ إضافة أصناف"
            variant="secondary"
            onPress={onStartAdd}
            disabled={busy}
            style={styles.halfBtn}
          />
          {canSendKitchen ? (
            <AppButton
              title="إرسال للمطبخ"
              variant="secondary"
              onPress={onSendKitchen}
              loading={busy}
              style={styles.halfBtn}
            />
          ) : null}
        </View>
        {canMarkServed && onMarkServed ? (
          <AppButton title="تأكيد التقديم" variant="secondary" onPress={onMarkServed} loading={busy} fullWidth />
        ) : null}
        <View style={styles.actionRow}>
          <AppButton title="شاشة الطاولة" variant="secondary" onPress={onOpenTableOrder} style={styles.halfBtn} />
          {canSettle ? (
            <AppButton title="تحصيل الطلب" onPress={onSettle} loading={busy} style={{ flex: 1.5 }} />
          ) : null}
        </View>
        {!canSettle && settleBlockedReason ? (
          <Text style={{ color: c.textMuted, fontSize: typography.small, textAlign: 'center' }}>
            {settleBlockedReason}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', gap: spacing.md, maxHeight: '85%' },
  head: { borderRadius: radius.xl, borderWidth: 1, overflow: 'hidden' },
  headTop: { ...flexRow, alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md },
  headLabel: { ...flexRow, alignItems: 'center', gap: 4, marginBottom: 4 },
  headLabelText: { fontSize: typography.tiny, fontFamily: fonts.bold },
  totalValue: { fontSize: 28, fontFamily: fonts.extraBold, ...textStart },
  tableBadge: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  tableBadgeText: { fontSize: typography.tiny, fontFamily: fonts.bold, maxWidth: 200 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
  },
  orderId: { fontSize: typography.tiny, fontFamily: fonts.bold },
  statusPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusText: { fontSize: 10, fontFamily: fonts.bold },
  countPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  countText: { fontSize: 10, fontFamily: fonts.bold },
  linesScroll: { maxHeight: 280 },
  linesInner: { gap: spacing.xs, paddingVertical: spacing.xs },
  lineCard: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  lineQtyBadge: {
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: radius.md,
    marginTop: 2,
  },
  lineQtyText: {
    fontSize: typography.small,
    fontFamily: fonts.extraBold,
    textAlign: 'center',
  },
  lineRow: { ...flexRow, justifyContent: 'space-between', gap: spacing.sm },
  lineName: { flex: 1, fontSize: typography.small, fontFamily: fonts.bold, ...textStart },
  linePrice: { fontSize: typography.small, fontFamily: fonts.extraBold },
  lineNotes: { fontSize: typography.tiny, fontFamily: fonts.medium, marginTop: 4, ...textStart },
  summary: { width: '100%', borderRadius: radius.lg, borderWidth: 1, padding: spacing.md },
  summaryRow: { width: '100%', ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  summaryTotal: { fontSize: typography.sectionTitle, fontFamily: fonts.extraBold },
  actions: { width: '100%', gap: spacing.sm, paddingTop: spacing.xs },
  actionRow: { width: '100%', ...flexRow, gap: spacing.sm },
  halfBtn: { flex: 1 },
});

import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppBottomSheet } from '@/components/layout';
import { AppEmptyState, useAppDialog } from '@/components/feedback';
import { AppBadge, AppButton, AppText as Text } from '@/components/ui';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import type { PendingTakeawaySale } from '@/api/pendingTakeaway';
import { pendingTakeawayItemCount, pendingTakeawayOrderRef } from '@/services/pos/pendingTakeawayPayload';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { money, numberText } from '@/utils/format';

type Props = {
  visible: boolean;
  online: boolean;
  loading: boolean;
  orders: PendingTakeawaySale[];
  currentSaleId: number | null;
  onRefresh: () => Promise<void>;
  onOpenOrder: (sale: PendingTakeawaySale, settleAfterOpen?: boolean) => Promise<void>;
  onCancelOrder: (sale: PendingTakeawaySale) => Promise<void>;
  onClose: () => void;
};

export function PendingTakeawaysSheet({
  visible,
  online,
  loading,
  orders,
  currentSaleId,
  onRefresh,
  onOpenOrder,
  onCancelOrder,
  onClose,
}: Props) {
  const c = useColors();
  const s = usePosSheetStyles();
  const dialog = useAppDialog();
  const [busyId, setBusyId] = useState<number | null>(null);

  const localStyles = useMemo(
    () =>
      StyleSheet.create({
        toolbar: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
        list: { maxHeight: 420 },
        card: {
          padding: spacing.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          gap: spacing.sm,
        },
        cardActive: {
          borderColor: c.primary,
          backgroundColor: c.softPrimary,
        },
        cardTop: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
        refText: { ...textStart, fontSize: typography.body, fontFamily: fonts.extraBold, color: c.text },
        metaRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
        metaText: { ...textStart, fontSize: typography.caption, fontFamily: fonts.medium, color: c.textMuted },
        amountText: { fontSize: typography.body, fontFamily: fonts.extraBold, color: c.primary },
        actionsRow: { ...flexRow, gap: spacing.xs, flexWrap: 'wrap', marginTop: spacing.xs },
      }),
    [c],
  );

  const handleOpen = async (sale: PendingTakeawaySale, settleAfterOpen = false) => {
    const id = Number(sale.id);
    if (!Number.isFinite(id)) return;
    setBusyId(id);
    try {
      await onOpenOrder(sale, settleAfterOpen);
      onClose();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = (sale: PendingTakeawaySale) => {
    const id = Number(sale.id);
    if (!Number.isFinite(id)) return;
    void dialog
      .confirm({
        title: 'إلغاء طلب تيك أواي معلق',
        message: `هل تريد إلغاء الطلب ${pendingTakeawayOrderRef(sale)} نهائياً؟`,
        confirmLabel: 'إلغاء الطلب',
        cancelLabel: 'تراجع',
        tone: 'danger',
        icon: 'cancel',
      })
      .then(async (ok) => {
        if (!ok) return;
        setBusyId(id);
        try {
          await onCancelOrder(sale);
        } finally {
          setBusyId(null);
        }
      });
  };

  return (
    <AppBottomSheet visible={visible} onClose={onClose} size="wide">
      <View style={s.root}>
        <PosSheetHeader
          title="طلبات التيك أواي المعلقة"
          subtitle="افتح أي طلب لإكمال الأصناف أو تحصيله أو إلغائه قبل إغلاق الوردية"
        />

        {!online ? (
          <View style={s.warningBanner}>
            <Text style={s.warningText}>استعراض طلبات التيك أواي المعلقة يتطلب اتصالاً بالخادم.</Text>
          </View>
        ) : null}

        <View style={localStyles.toolbar}>
          <Text style={localStyles.metaText}>الإجمالي: {numberText(orders.length)} طلب</Text>
          <AppButton
            title="تحديث"
            variant="outline"
            size="sm"
            loading={loading}
            disabled={!online}
            onPress={() => void onRefresh()}
          />
        </View>

        {loading && orders.length === 0 ? (
          <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={c.primary} />
          </View>
        ) : orders.length === 0 ? (
          <AppEmptyState
            title="لا توجد طلبات تيك أواي معلقة"
            message="عند إرسال طلب تيك أواي للمطبخ قبل الدفع سيظهر هنا لمتابعته أو تحصيله."
          />
        ) : (
          <ScrollView style={localStyles.list} contentContainerStyle={{ gap: spacing.sm }}>
            {orders.map((sale) => {
              const id = Number(sale.id);
              const due = Math.max(0, Number(sale.total ?? 0) - Number(sale.paid ?? 0));
              const isCurrent = currentSaleId != null && currentSaleId === id;
              const isBusy = busyId === id;
              const kitchenSent = Boolean(sale.kitchen_sent_at || sale.kitchen_status);
              const when = sale.created_at
                ? new Date(sale.created_at).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' })
                : '—';

              return (
                <View key={String(id)} style={[localStyles.card, isCurrent && localStyles.cardActive]}>
                  <View style={localStyles.cardTop}>
                    <Text style={localStyles.refText}>{pendingTakeawayOrderRef(sale)}</Text>
                    <Text style={localStyles.amountText}>{money(due)}</Text>
                  </View>

                  <View style={localStyles.metaRow}>
                    <Text style={localStyles.metaText}>{when}</Text>
                    <Text style={localStyles.metaText}>{numberText(pendingTakeawayItemCount(sale))} أصناف</Text>
                    {sale.customer?.name ? <Text style={localStyles.metaText}>· {sale.customer.name}</Text> : null}
                    <AppBadge label="بانتظار الدفع" tone="warning" />
                    {kitchenSent ? <AppBadge label="أُرسل للمطبخ" tone="info" /> : null}
                    {isCurrent ? <AppBadge label="مفتوح الآن" tone="success" /> : null}
                  </View>

                  <View style={localStyles.actionsRow}>
                    <AppButton
                      title="فتح للتعديل"
                      variant={isCurrent ? 'secondary' : 'outline'}
                      size="sm"
                      disabled={!online || isBusy}
                      loading={isBusy}
                      onPress={() => void handleOpen(sale, false)}
                    />
                    <AppButton
                      title="تحصيل الآن"
                      variant="primary"
                      size="sm"
                      disabled={!online || isBusy}
                      onPress={() => void handleOpen(sale, true)}
                    />
                    <Pressable
                      onPress={() => handleCancel(sale)}
                      disabled={!online || isBusy}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: spacing.sm,
                        paddingVertical: spacing.xs,
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="إلغاء الطلب"
                    >
                      <MaterialIcons name="close" size={16} color={c.danger} />
                      <Text style={{ fontSize: typography.caption, fontFamily: fonts.bold, color: c.danger }}>إلغاء</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>
    </AppBottomSheet>
  );
}

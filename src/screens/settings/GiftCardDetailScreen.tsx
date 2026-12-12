import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { giftCardsAPI } from '@/api/giftCards';
import { AppScreen } from '@/components/layout';
import { AppBanner, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppText as Text } from '@/components/ui/AppText';
import { DocumentHeader, MadarSection, MadarSurface, MetricBlock, QuickActionBar } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { money, calendarDateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';

function cardStatusLabel(status?: string): string {
  switch (status) {
    case 'active': return 'نشطة';
    case 'partially_used': return 'مستخدمة جزئياً';
    case 'used':
    case 'redeemed': return 'مستخدمة بالكامل';
    case 'expired': return 'منتهية';
    case 'cancelled': return 'ملغاة';
    default: return status || '—';
  }
}

export function GiftCardDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = String(route.params?.id ?? '');
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_gift_cards');
  const [card, setCard] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await giftCardsAPI.getById(id);
      setCard(extractData(res) as Record<string, unknown> | null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusRefresh(load);

  const cancelCard = async () => {
    if (!canManage) return;
    setBusy(true);
    try {
      await giftCardsAPI.cancel(id);
      toast.success('تم إلغاء بطاقة الهدية');
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setCancelConfirm(false);
    }
  };

  const status = String(card?.status ?? '');
  const tone =
    status === 'active'
      ? 'success'
      : status === 'partially_used' || status === 'used' || status === 'redeemed'
        ? 'info'
        : status === 'expired'
          ? 'warning'
          : 'danger';
  const curBalance = Number(card?.current_balance ?? card?.remaining_balance ?? 0);
  const initialBalance = Number(card?.initial_balance ?? 0);
  const usedAmount = Math.max(0, Number((initialBalance - curBalance).toFixed(2)));
  const branch = card?.branch as { name?: string } | undefined;
  const purchasedBy = card?.purchased_by as { name?: string } | undefined;
  const sale = card?.sale as { id?: number; invoice_number?: string } | undefined;
  const codeText = String(card?.code ?? 'بطاقة هدية');
  const canCancel = canManage && (status === 'active' || status === 'partially_used');

  const quickActions = [
    ...(sale?.id
      ? [
          {
            id: 'sale',
            label: `عرض فاتورة الاستخدام (\u2066${sale.invoice_number ?? `#${sale.id}`}\u2069)`,
            icon: 'receipt' as const,
            tone: 'accent' as const,
            onPress: () => navigation.navigate('SaleDetail', { id: Number(sale.id), invoice: sale.invoice_number }),
          },
        ]
      : []),
    ...(canCancel
      ? [
          {
            id: 'cancel',
            label: 'إلغاء البطاقة',
            icon: 'x-circle' as const,
            tone: 'danger' as const,
            onPress: () => setCancelConfirm(true),
          },
        ]
      : []),
  ];

  const detailCells: { label: string; value: string; full?: boolean }[] = card
    ? [
        { label: 'كود البطاقة', value: `\u2066${codeText}\u2069` },
        { label: 'الحالة', value: cardStatusLabel(status) },
        { label: 'الصلاحية', value: card.expires_at ? calendarDateText(String(card.expires_at)) : 'غير محدد' },
        { label: 'الفرع', value: branch?.name ?? 'كل الفروع' },
        ...(purchasedBy?.name ? [{ label: 'العميل المشتري', value: purchasedBy.name }] : []),
        ...(sale?.id
          ? [{ label: 'فاتورة الاستخدام', value: `\u2066${sale.invoice_number ?? `#${sale.id}`}\u2069` }]
          : []),
        ...(card.notes ? [{ label: 'ملاحظات', value: String(card.notes), full: true }] : []),
      ]
    : [];

  return (
    <AppScreen
      title={`\u2066${String(card?.code ?? 'بطاقة الهدية')}\u2069`}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      {loading && !card ? <AppLoadingState /> : null}
      {error && !card ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
      {card ? (
        <View style={styles.container}>
          <MadarSurface style={{ gap: spacing.md }}>
            <DocumentHeader
              title={`\u2066${codeText}\u2069`}
              subtitle={`القيمة الأصلية: ${money(initialBalance)}`}
              meta={card.expires_at ? `تنتهي ${calendarDateText(String(card.expires_at))}` : 'صلاحية مفتوحة'}
              statusLabel={cardStatusLabel(status)}
              statusTone={tone}
              amount={curBalance}
              currency="ج.م"
            />
            {quickActions.length > 0 ? (
              <View style={[styles.actionsWrap, { borderTopColor: c.borderSubtle }]}>
                <QuickActionBar actions={quickActions} />
              </View>
            ) : null}
          </MadarSurface>

          <View style={styles.kpiRow}>
            <MetricBlock label="الرصيد المتبقي" value={curBalance} currency="ج.م" level="B" tone="info" style={styles.kpiCell} />
            <MetricBlock label="القيمة الأصلية" value={initialBalance} currency="ج.م" level="B" style={styles.kpiCell} />
            <MetricBlock label="المبلغ المستبدل" value={usedAmount} currency="ج.م" level="B" tone="positive" style={styles.kpiCell} />
          </View>

          <MadarSection title="تفاصيل البطاقة">
            <MadarSurface padded={false}>
              <View style={styles.metaGrid}>
                {detailCells.map((cell) => (
                  <View
                    key={cell.label}
                    style={[
                      styles.metaCell,
                      cell.full && { width: '100%' },
                      { borderColor: c.borderSubtle },
                    ]}
                  >
                    <Text style={[styles.metaLabel, { color: c.textMuted }]}>{cell.label}</Text>
                    <Text style={[styles.metaValue, { color: c.text }]}>{cell.value}</Text>
                  </View>
                ))}
              </View>
            </MadarSurface>
          </MadarSection>

          <AppBanner
            tone="info"
            icon="card-giftcard"
            message="يتم استرداد رصيد بطاقة الهدية في نقطة البيع عبر التحقق بالكود — يتطلب اتصالاً بالشبكة عند الدفع."
          />
        </View>
      ) : null}
      <ConfirmDialog
        visible={cancelConfirm}
        title="إلغاء بطاقة الهدية"
        message="هل تريد إلغاء هذه البطاقة؟ لا يمكن التراجع عن هذا الإجراء."
        confirmLabel="إلغاء البطاقة"
        onConfirm={() => void cancelCard()}
        onCancel={() => setCancelConfirm(false)}
        loading={busy}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  actionsWrap: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  kpiRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  kpiCell: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 180,
  },
  metaGrid: {
    ...flexRow,
    flexWrap: 'wrap',
  },
  metaCell: {
    width: '50%',
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  metaLabel: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.tiny,
  },
  metaValue: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
});

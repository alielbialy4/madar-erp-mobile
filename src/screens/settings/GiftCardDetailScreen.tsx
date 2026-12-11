import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { giftCardsAPI } from '@/api/giftCards';
import { AppScreen } from '@/components/layout';
import { AppErrorState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge, AppButton } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DenseRow, DocumentHeader, FinancialRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { money, calendarDateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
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
  const branch = card?.branch as { name?: string } | undefined;
  const purchasedBy = card?.purchased_by as { name?: string } | undefined;
  const sale = card?.sale as { id?: number; invoice_number?: string } | undefined;

  return (
    <AppScreen title={String(card?.code ?? 'بطاقة الهدية')} onBack={navigation.goBack} onRefresh={() => void load()} refreshing={loading}>
      {error && !card ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
      {card ? (
        <View style={{ gap: spacing.md }}>
          <DocumentHeader
            title={String(card.code ?? 'بطاقة هدية')}
            subtitle={`من ${money(card.initial_balance ?? 0)}${card.expires_at ? ` · ينتهي ${calendarDateText(String(card.expires_at))}` : ''}`}
            statusLabel={cardStatusLabel(status)}
            statusTone={tone}
            amount={curBalance}
            currency="ج.م"
          />
          <MadarSection title="تفاصيل البطاقة">
            <MadarSurface padded={false}>
              <DenseRow primary="الكود" secondary={String(card.code)} status={<AppBadge label={cardStatusLabel(status)} tone={tone} />} />
              <FinancialRow primary="الرصيد المتبقي" secondary={`الأصلي: ${money(card.initial_balance ?? 0)}`} amount={curBalance} currency="ج.م" />
              <DenseRow primary="الصلاحية" secondary={card.expires_at ? calendarDateText(String(card.expires_at)) : 'غير محدد'} />
              <DenseRow primary="الفرع" secondary={branch?.name ?? 'كل الفروع'} showDivider={Boolean(purchasedBy?.name || card.notes)} />
              {purchasedBy?.name ? <DenseRow primary="العميل المشتري" secondary={purchasedBy.name} showDivider={Boolean(card.notes)} /> : null}
              {card.notes ? <DenseRow primary="ملاحظات" secondary={String(card.notes)} showDivider={false} /> : null}
            </MadarSurface>
          </MadarSection>
          {sale?.id ? (
            <AppButton
              title={`عرض فاتورة الاستخدام (${sale.invoice_number ?? `#${sale.id}`})`}
              variant="secondary"
              onPress={() => navigation.navigate('SaleDetail', { id: Number(sale.id), invoice: sale.invoice_number })}
            />
          ) : null}
          <Text style={{ color: c.textMuted, fontSize: 12, paddingHorizontal: spacing.xs }}>
            الاسترداد في نقطة البيع عبر التحقق بالكود — يتطلب اتصالاً عند الدفع.
          </Text>
          {canManage && (status === 'active' || status === 'partially_used') ? (
            <QuickActionBar
              actions={[{ id: 'cancel', label: 'إلغاء البطاقة', icon: 'x-circle', onPress: () => setCancelConfirm(true), tone: 'danger' }]}
            />
          ) : null}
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

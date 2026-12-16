import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { giftCardsAPI } from '@/api/giftCards';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge, AppButton, AppInput, AppListItem } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DocumentHeader, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { money, dateText } from '@/utils/format';
import { extractCalendarDate, giftCardStatusLabel, giftCardStatusTone } from '@/utils/marketingLabels';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';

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
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemAmount, setRedeemAmount] = useState('');
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await giftCardsAPI.getById(id);
      setCard(extractData(res) as Record<string, unknown> | null);
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const cancelCard = async () => {
    if (!canManage) return;
    setBusy(true);
    try {
      await giftCardsAPI.cancel(id);
      emitDomainInvalidation('marketing', 'sales');
      toast.success('تم إلغاء البطاقة');
      setMessage('تم إلغاء البطاقة');
      await load();
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setCancelConfirm(false);
    }
  };

  const redeemCard = async () => {
    const amt = Number(redeemAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setRedeemError('أدخل مبلغ استرداد صحيح');
      return;
    }
    setRedeemError(null);
    setBusy(true);
    try {
      await giftCardsAPI.redeem(id, { amount: amt });
      emitDomainInvalidation('marketing', 'sales', 'vaults');
      toast.success(`تم خصم ${money(amt)} من بطاقة الهدية`);
      setRedeemOpen(false);
      setRedeemAmount('');
      await load();
    } catch (err) {
      setRedeemError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const status = String(card?.status ?? '');
  const currentBalance = Number(card?.current_balance ?? card?.remaining_balance ?? 0);
  const statusText = giftCardStatusLabel(status);
  const statusBadgeTone = giftCardStatusTone(status);
  const expiresLabel = card?.expires_at ? dateText(extractCalendarDate(card.expires_at)) : 'بدون تاريخ انتهاء';
  const isRedeemable = (status === 'active' || status === 'partially_used') && currentBalance > 0;
  const isCancellable = status === 'active' || status === 'partially_used';

  return (
    <AppScreen title={String(card?.code ?? 'بطاقة')} onBack={navigation.goBack} onRefresh={() => void load()} refreshing={loading}>
      {message ? <Text style={{ color: c.info, paddingHorizontal: spacing.lg }}>{message}</Text> : null}
      {card ? (
        <View style={{ gap: spacing.md }}>
          <DocumentHeader
            title={String(card.code ?? 'بطاقة هدية')}
            subtitle={`من ${money(card.initial_balance ?? 0)} · ينتهي ${expiresLabel}`}
            statusLabel={statusText}
            statusTone={statusBadgeTone === 'success' ? 'success' : statusBadgeTone === 'warning' ? 'warning' : statusBadgeTone === 'info' ? 'info' : 'danger'}
            amount={currentBalance}
            currency="ج.م"
          />
          <MadarSection title="البطاقة">
            <MadarSurface padded={false}>
              <AppListItem title="الكود" subtitle={String(card.code)} badge={<AppBadge label={statusText} tone={statusBadgeTone} />} />
              <AppListItem title="الرصيد" meta={money(currentBalance)} subtitle={`من ${money(card.initial_balance ?? 0)}`} />
              <AppListItem title="الصلاحية" subtitle={expiresLabel} />
              {card.notes ? <AppListItem title="ملاحظات" subtitle={String(card.notes)} /> : null}
            </MadarSurface>
          </MadarSection>
          <Text style={{ color: c.textMuted, fontSize: 12, paddingHorizontal: spacing.xs }}>
            يحدّث الاسترداد المباشر رصيد البطاقة والالتزام المالي فوراً عند توفر الاتصال.
          </Text>
          {canManage && (isRedeemable || isCancellable) ? (
            <QuickActionBar
              actions={[
                ...(isRedeemable
                  ? [{
                      id: 'redeem',
                      label: 'استرداد رصيد',
                      icon: 'credit-card' as const,
                      onPress: () => {
                        setRedeemError(null);
                        setRedeemAmount('');
                        setRedeemOpen(true);
                      },
                    }]
                  : []),
                ...(isCancellable
                  ? [{ id: 'cancel', label: 'إلغاء البطاقة', icon: 'x-circle' as const, onPress: () => setCancelConfirm(true), tone: 'danger' as const }]
                  : []),
              ]}
            />
          ) : null}
        </View>
      ) : null}
      <AppBottomSheet visible={redeemOpen} onClose={() => setRedeemOpen(false)} title="استرداد رصيد بطاقة الهدية">
        <View style={{ gap: spacing.md }}>
          <Text style={{ color: c.textMuted }}>الرصيد المتاح: {money(currentBalance)}</Text>
          <AppInput label="المبلغ المطلوب خصمه" value={redeemAmount} onChangeText={setRedeemAmount} keyboardType="decimal-pad" required />
          {redeemError ? <Text style={{ color: c.danger }}>{redeemError}</Text> : null}
          <AppButton title="تأكيد الاسترداد" onPress={() => void redeemCard()} loading={busy} />
        </View>
      </AppBottomSheet>
      <ConfirmDialog
        visible={cancelConfirm}
        title="إلغاء بطاقة الهدية"
        message="إلغاء هذه البطاقة؟ لا يمكن التراجع."
        confirmLabel="تأكيد الإلغاء"
        onConfirm={() => void cancelCard()}
        onCancel={() => setCancelConfirm(false)}
        loading={busy}
      />
    </AppScreen>
  );
}

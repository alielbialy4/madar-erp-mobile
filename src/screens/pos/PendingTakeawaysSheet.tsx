import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppListItem } from '@/components/ui';
import { ConfirmDialog } from '@/components/feedback';
import { AppText as Text } from '@/components/ui/AppText';
import { pendingTakeawayAPI, type PendingTakeawaySale } from '@/api/pendingTakeaway';
import type { CartLine } from '@/utils/cartLine';
import type { Coupon, Customer } from '@/types/api';
import { money, dateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import {
  completeIdempotencyAttempt,
  idempotencyKeyForAttempt,
  resolveIdempotencyAttemptAfterError,
  type IdempotencyKeyHolder,
} from '@/utils/idempotencyAttempt';
import {
  PENDING_TAKEAWAY_CHANNEL_BLOCKED_AR,
  buildPendingTakeawayDraftFromCart,
  pendingTakeawaySaleToCart,
} from '@/utils/pendingTakeawayCart';
import {
  enqueueOfflinePendingTakeawayCreate,
  listPendingTakeawayJournalOrders,
} from '@/services/offline/pendingTakeawayJournal';
import { useBranchStore } from '@/store/branchStore';
import { spacing } from '@/constants/spacing';
import { textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';

type Props = {
  visible: boolean;
  onClose: () => void;
  isOnline: boolean;
  salesChannelId?: string | null;
  cart: CartLine[];
  customer: Customer | null;
  manualDiscount: number;
  appliedCoupon: { coupon: Coupon; discount: number } | null;
  promotionDiscount?: number;
  tax?: number;
  serviceCharge?: number;
  cartTotal: number;
  onCreated: () => void;
  onOpenSale: (data: {
    saleId: number;
    cartRevision: number | null;
    lines: CartLine[];
    customer: Customer | null;
    manualDiscount: number;
    notes: string;
  }) => void;
};

function pendingKitchenStatusLabel(status: unknown): string {
  const raw = String(status ?? '').trim().toLowerCase();
  switch (raw) {
    case '':
    case 'none':
      return 'غير مرسل للمطبخ';
    case 'pending':
      return 'قيد الانتظار';
    case 'sent':
    case 'printed':
      return 'مرسل للمطبخ';
    case 'partially_printed':
      return 'مرسل جزئياً';
    case 'preparing':
      return 'قيد التحضير';
    case 'ready':
      return 'جاهز';
    case 'completed':
      return 'مكتمل';
    default:
      return String(status);
  }
}

export function PendingTakeawaysSheet({
  visible,
  onClose,
  isOnline,
  salesChannelId = null,
  cart,
  customer,
  manualDiscount,
  appliedCoupon,
  promotionDiscount = 0,
  tax = 0,
  serviceCharge = 0,
  cartTotal,
  onCreated,
  onOpenSale,
}: Props) {
  const c = useColors();
  const channelBlocked = Boolean(salesChannelId && String(salesChannelId).trim());
  const [items, setItems] = useState<PendingTakeawaySale[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<PendingTakeawaySale | null>(null);
  const kitchenOpBySaleRef = useRef<Map<number, IdempotencyKeyHolder>>(new Map());
  const reprintOpBySaleRef = useRef<Map<number, IdempotencyKeyHolder>>(new Map());
  const cancelOpRef = useRef<IdempotencyKeyHolder>({ current: null });
  const createOpRef = useRef<IdempotencyKeyHolder>({ current: null });
  const createClientUuidRef = useRef<IdempotencyKeyHolder>({ current: null });

  const opHolderFor = (map: Map<number, IdempotencyKeyHolder>, saleId: number): IdempotencyKeyHolder => {
    let holder = map.get(saleId);
    if (!holder) {
      holder = { current: null };
      map.set(saleId, holder);
    }
    return holder;
  };

  const refresh = useCallback(async () => {
    const branchId = useBranchStore.getState().activeBranch?.id;
    setLoading(true);
    setMessage(null);
    try {
      if (!isOnline) {
        const local = await listPendingTakeawayJournalOrders(branchId);
        setItems(
          local.map((order) => ({
            id: order.saleId ?? undefined,
            client_uuid: order.clientUuid,
            invoice_number: order.label ?? `محلي ${order.clientUuid.slice(0, 8)}`,
            status: order.localStatus,
            total: order.total ?? 0,
            created_at: order.updatedAt,
            kitchen_status: 'offline_journal',
            items: [],
          })),
        );
        setMessage(
          local.length
            ? `وضع عدم اتصال: ${local.length} طلب في دفتر الانتظار المحلي (يُزامَن عند عودة الشبكة).`
            : 'وضع عدم اتصال: لا توجد طلبات محلية معلّقة. يمكن حفظ السلة محلياً.',
        );
        return;
      }
      setItems(await pendingTakeawayAPI.list());
    } catch (err) {
      setMessage(normalizeApiError(err).message);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [isOnline]);

  useEffect(() => {
    if (visible) {
      setMessage(null);
      void refresh();
    }
  }, [visible, refresh]);

  const handleCreate = async () => {
    if (channelBlocked) {
      setMessage(PENDING_TAKEAWAY_CHANNEL_BLOCKED_AR);
      return;
    }
    if (cart.length === 0) {
      setMessage('السلة فارغة');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const { payload } = buildPendingTakeawayDraftFromCart({
        cart,
        customer,
        manualDiscount,
        appliedCoupon,
        promotionDiscount,
        tax,
        serviceCharge,
        clientUuid: idempotencyKeyForAttempt(createClientUuidRef.current),
        clientOpId: idempotencyKeyForAttempt(createOpRef.current),
      });
      if (!isOnline) {
        const branchId = useBranchStore.getState().activeBranch?.id;
        if (!branchId) {
          setMessage('يجب اختيار فرع قبل الحفظ دون اتصال.');
          return;
        }
        await enqueueOfflinePendingTakeawayCreate({
          branchId,
          draft: payload,
          total: cartTotal,
        });
        completeIdempotencyAttempt(createOpRef.current);
        completeIdempotencyAttempt(createClientUuidRef.current);
        setMessage('حُفظ الطلب محلياً في دفتر التيك أواي وسيُزامَن عند عودة الشبكة.');
        onCreated();
        void refresh();
        return;
      }
      await pendingTakeawayAPI.create(payload);
      completeIdempotencyAttempt(createOpRef.current);
      completeIdempotencyAttempt(createClientUuidRef.current);
      setMessage('تم حفظ طلب التيك أواي كمعلق.');
      onCreated();
      void refresh();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(createOpRef.current, normalized);
      resolveIdempotencyAttemptAfterError(createClientUuidRef.current, normalized);
      setMessage(normalized.message);
    } finally {
      setSaving(false);
    }
  };

  const handleOpen = async (sale: PendingTakeawaySale) => {
    const id = Number(sale.id);
    if (!Number.isFinite(id) || id <= 0) {
      setMessage('طلب محلي غير مُزامَن بعد — افتحه بعد مزامنة الشبكة أو من دفتر الانتظار عند الاتصال.');
      return;
    }
    if (channelBlocked) {
      setMessage(PENDING_TAKEAWAY_CHANNEL_BLOCKED_AR);
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const fresh = await pendingTakeawayAPI.get(id);
      const mapped = pendingTakeawaySaleToCart(fresh);
      onOpenSale({
        saleId: id,
        cartRevision: fresh.cart_revision != null ? Number(fresh.cart_revision) : null,
        lines: mapped.lines,
        customer: mapped.customer,
        manualDiscount: mapped.manualDiscount,
        notes: mapped.notes,
      });
      onClose();
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!confirmCancel?.id) return;
    setLoading(true);
    try {
      await pendingTakeawayAPI.cancel(Number(confirmCancel.id), {
        client_op_id: idempotencyKeyForAttempt(cancelOpRef.current),
        expected_cart_revision:
          confirmCancel.cart_revision != null ? Number(confirmCancel.cart_revision) : null,
      });
      completeIdempotencyAttempt(cancelOpRef.current);
      setMessage('تم إلغاء الطلب المعلق.');
      void refresh();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(cancelOpRef.current, normalized);
      setMessage(normalized.message);
    } finally {
      setLoading(false);
      setConfirmCancel(null);
    }
  };

  return (
    <>
      <AppBottomSheet visible={visible} onClose={onClose} title="تيك أواي معلّق">
        <View style={{ gap: spacing.md }}>
          {message ? <Text style={{ ...textStart, color: c.warning }}>{message}</Text> : null}
          {channelBlocked ? (
            <Text style={{ ...textStart, color: c.danger }}>{PENDING_TAKEAWAY_CHANNEL_BLOCKED_AR}</Text>
          ) : null}

          <Text style={textStart}>
            السلة الحالية: {cart.length} صنف — الإجمالي {money(cartTotal)}
          </Text>
          <AppButton
            title={isOnline ? 'حفظ السلة كتيك أواي معلّق' : 'حفظ محلي (دون اتصال)'}
            onPress={() => void handleCreate()}
            loading={saving}
            disabled={cart.length === 0 || channelBlocked}
          />
          <AppButton title="تحديث القائمة" variant="outline" onPress={() => void refresh()} disabled={loading} />

          {loading && items.length === 0 ? (
            <Text style={textStart}>جاري التحميل...</Text>
          ) : items.length === 0 ? (
            <Text style={textStart}>لا توجد طلبات تيك أواي معلّقة</Text>
          ) : (
            items.map((item) => {
              const id = Number(item.id);
              const itemCount = Array.isArray(item.items) ? item.items.length : 0;
              return (
                <View key={String(item.id)} style={{ gap: spacing.xs }}>
                  <AppListItem
                    title={String(item.invoice_number ?? `طلب #${item.id}`)}
                    subtitle={`${itemCount} صنف • ${pendingKitchenStatusLabel(item.kitchen_status)}`}
                    meta={`${money(Number(item.total ?? 0))} • ${dateText(String(item.created_at ?? ''))}`}
                    onPress={() => void handleOpen(item)}
                  />
                  <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', paddingHorizontal: spacing.md }}>
                    <AppButton title="فتح" size="sm" onPress={() => void handleOpen(item)} disabled={channelBlocked} />
                    <AppButton
                      title="مطبخ"
                      size="sm"
                      variant="secondary"
                      disabled={!isOnline}
                      onPress={() => {
                        const id = Number(item.id);
                        if (!Number.isFinite(id)) return;
                        void (async () => {
                          const holder = opHolderFor(kitchenOpBySaleRef.current, id);
                          try {
                            await pendingTakeawayAPI.dispatchKitchen(id, {
                              client_op_id: idempotencyKeyForAttempt(holder),
                            });
                            completeIdempotencyAttempt(holder);
                            setMessage('تم إرسال تذكرة المطبخ للطلب المعلق.');
                            void refresh();
                          } catch (err) {
                            const normalized = normalizeApiError(err);
                            resolveIdempotencyAttemptAfterError(holder, normalized);
                            setMessage(normalized.message);
                          }
                        })();
                      }}
                    />
                    <AppButton
                      title="إعادة مطبخ"
                      size="sm"
                      variant="outline"
                      disabled={!isOnline}
                      onPress={() => {
                        const id = Number(item.id);
                        if (!Number.isFinite(id)) return;
                        void (async () => {
                          const holder = opHolderFor(reprintOpBySaleRef.current, id);
                          try {
                            await pendingTakeawayAPI.reprintKitchen(id, {
                              client_op_id: idempotencyKeyForAttempt(holder),
                            });
                            completeIdempotencyAttempt(holder);
                            setMessage('تم طلب إعادة طباعة المطبخ.');
                          } catch (err) {
                            const normalized = normalizeApiError(err);
                            resolveIdempotencyAttemptAfterError(holder, normalized);
                            setMessage(normalized.message);
                          }
                        })();
                      }}
                    />
                    <AppButton title="إلغاء" size="sm" variant="danger" onPress={() => setConfirmCancel(item)} />
                  </View>
                  {!Number.isFinite(id) ? null : null}
                </View>
              );
            })
          )}
          <AppButton title="إغلاق" variant="outline" onPress={onClose} />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={!!confirmCancel}
        title="إلغاء الطلب المعلق"
        message="سيتم إلغاء طلب التيك أواي المعلق. هل تريد المتابعة؟"
        confirmLabel="إلغاء الطلب"
        onConfirm={() => void handleCancel()}
        onCancel={() => setConfirmCancel(null)}
      />
    </>
  );
}

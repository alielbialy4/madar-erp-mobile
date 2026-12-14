import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppText } from '@/components/ui/AppText';
import { AppBadge, AppButton, AppInput, AppSelect } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { AppBanner, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useNetworkStore } from '@/store/networkStore';
import { usePosStore } from '@/store/posStore';
import { financialAccountsAPI } from '@/api/financialAccounts';
import { syncAPI, type OfflineRecoveryReview } from '@/api/sync';
import {
  getPendingOrders,
  markOrderSynced,
  removePendingOrders,
  retryFailedOrders,
  toApiOfflineOrder,
} from '@/services/offline/posOrders';
import { syncAll } from '@/services/sync/syncEngine';
import type { FinancialAccount } from '@/types/api';
import type { OfflinePosOrderRecord } from '@/types/offline';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money, numberText } from '@/utils/format';
import { shouldRetryOfflineConflict } from '@/utils/offlineSyncConflictPolicy';
import { hasPermission } from '@/utils/permissions';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type Props = {
  visible: boolean;
  onClose: () => void;
  onChanged?: () => void;
};

function classifyPreflightError(error: unknown): OfflineRecoveryReview {
  const normalized = normalizeApiError(error);
  if (!normalized.status) return { state: 'CONNECTIVITY_FAILURE' };
  if (normalized.status === 401) return { state: 'SESSION_EXPIRED' };
  if (normalized.status === 403) return { state: 'UNAUTHORIZED_OR_WRONG_SCOPE' };
  if (normalized.status === 422) return { state: 'VALIDATION_REJECTED' };
  if (normalized.status >= 500) return { state: 'SERVER_FAILURE' };
  return { state: 'PREFLIGHT_REQUEST_FAILED' };
}

export function FailedPosOrdersSheet({ visible, onClose, onChanged }: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const openShiftId = usePosStore((s) => s.openShiftId);
  const refreshPendingOrders = usePosStore((s) => s.refreshPendingOrders);

  const canSuperviseRecovery = useMemo(
    () =>
      Boolean(
        user?.is_super_admin ||
          hasPermission(user, ['resolve_offline_financial_conflict', 'manage_shifts', 'access_admin_routes']),
      ),
    [user],
  );

  const [orders, setOrders] = useState<OfflinePosOrderRecord[]>([]);
  const [busy, setBusy] = useState(false);

  const [reviewOrder, setReviewOrder] = useState<OfflinePosOrderRecord | null>(null);
  const [review, setReview] = useState<OfflineRecoveryReview | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewReason, setReviewReason] = useState('');
  const [replaceAccounts, setReplaceAccounts] = useState<FinancialAccount[]>([]);
  const [replacementAccountId, setReplacementAccountId] = useState('');
  const [dismissTarget, setDismissTarget] = useState<OfflinePosOrderRecord | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const reviewLockRef = useRef(false);

  const load = useCallback(async () => {
    const all = await getPendingOrders();
    setOrders(all.filter((o) => o.status === 'failed' || o.status === 'quarantined'));
  }, []);

  useEffect(() => {
    if (visible) void load();
  }, [load, visible]);

  const notify = useCallback(async () => {
    await refreshPendingOrders();
    await load();
    onChanged?.();
  }, [load, onChanged, refreshPendingOrders]);

  const retryOne = async (order: OfflinePosOrderRecord) => {
    if (!isOnline || busy) return;
    if (!shouldRetryOfflineConflict(order.conflict_code, order.allowed_actions)) {
      toast.error('هذا الطلب يتطلب مراجعة إشرافية ولا يُسمح بإعادة إرساله تلقائياً.');
      return;
    }
    setBusy(true);
    try {
      await retryFailedOrders(new Set([order.client_order_id]));
      await syncAll({ clearAuthQuarantine: true });
      await notify();
      toast.success(t('header.retry'));
    } catch {
      toast.error(t('header.syncFailed', { count: 1 }));
    } finally {
      setBusy(false);
    }
  };

  const openSupervisedReview = async (order: OfflinePosOrderRecord) => {
    if (reviewLockRef.current) return;
    reviewLockRef.current = true;
    setReviewOrder(order);
    setReview(null);
    setReviewReason('');
    setReplacementAccountId('');
    setReplaceAccounts([]);
    setReviewBusy(true);
    try {
      if (!isOnline) {
        setReview({ state: 'CONNECTIVITY_FAILURE' });
        return;
      }
      const apiOrder = toApiOfflineOrder(order, openShiftId) as unknown as Record<string, unknown>;
      const res = await syncAPI.recoveryPreflight(order.client_uuid, apiOrder, order.branch_id);
      setReview(res);
      if (res.state === 'ACCOUNT_REPAIR_REQUIRED' && canSuperviseRecovery && order.branch_id) {
        try {
          const accRes = await financialAccountsAPI.available({
            branch_id: order.branch_id,
            capability: 'sales',
          });
          const list = extractArray<FinancialAccount>(accRes);
          setReplaceAccounts(list);
          if (list[0]?.id) setReplacementAccountId(String(list[0].id));
        } catch {
          setReplaceAccounts([]);
        }
      }
    } catch (err) {
      setReview(classifyPreflightError(err));
    } finally {
      reviewLockRef.current = false;
      setReviewBusy(false);
    }
  };

  const handleAcknowledgePosted = async () => {
    if (!reviewOrder || review?.state !== 'ALREADY_POSTED_MATCH' || !canSuperviseRecovery || reviewLockRef.current) return;
    reviewLockRef.current = true;
    setReviewBusy(true);
    try {
      const apiOrder = toApiOfflineOrder(reviewOrder, openShiftId) as unknown as Record<string, unknown>;
      const rec = await syncAPI.reconcileOfflineOrder(reviewOrder.client_uuid, apiOrder, reviewOrder.branch_id);
      const saleId = Number(rec.data?.sale_id ?? rec.sale_id ?? review.receipt?.sale_id ?? 0);
      if (!Number.isFinite(saleId) || saleId <= 0) {
        throw new Error('لم يؤكد الخادم معرف الفاتورة النهائي');
      }
      await markOrderSynced(reviewOrder.client_order_id, saleId, rec.data?.invoice_number ?? null);
      setReviewOrder(null);
      setReview(null);
      await notify();
      toast.success(`تمت مطابقة الطلب مع الفاتورة المسجلة #${saleId}`);
    } catch (err) {
      toast.error(normalizeApiError(err).message || 'تعذر تأكيد المطابقة مع الخادم');
    } finally {
      reviewLockRef.current = false;
      setReviewBusy(false);
    }
  };

  const handleSupervisedRetry = async () => {
    if (
      !reviewOrder ||
      review?.state !== 'NOT_POSTED_MATCH' ||
      !review.decision ||
      !canSuperviseRecovery ||
      reviewLockRef.current
    ) {
      return;
    }
    const reason = reviewReason.trim();
    if (reason.length < 3) {
      toast.error('أدخل سبب الاستعادة الإشرافية (3 أحرف على الأقل).');
      return;
    }
    reviewLockRef.current = true;
    setReviewBusy(true);
    try {
      const apiOrder = toApiOfflineOrder(reviewOrder, openShiftId) as unknown as Record<string, unknown>;
      await syncAPI.supervisedOfflineRetry(
        reviewOrder.client_uuid,
        apiOrder,
        review.decision,
        reason,
        reviewOrder.branch_id,
      );
      const rec = await syncAPI.reconcileOfflineOrder(reviewOrder.client_uuid, apiOrder, reviewOrder.branch_id);
      const saleId = Number(rec.data?.sale_id ?? rec.sale_id ?? 0);
      if (!Number.isFinite(saleId) || saleId <= 0) {
        throw new Error('لم يؤكد الخادم تسجيل الفاتورة بعد الاستعادة');
      }
      await markOrderSynced(reviewOrder.client_order_id, saleId, rec.data?.invoice_number ?? null);
      setReviewOrder(null);
      setReview(null);
      await notify();
      toast.success(`تم تسجيل الطلب إشرافياً برقم فاتورة #${saleId}`);
    } catch (err) {
      toast.error(normalizeApiError(err).message || 'فشلت الاستعادة الإشرافية');
    } finally {
      reviewLockRef.current = false;
      setReviewBusy(false);
    }
  };

  const handleSupervisedAccountRepair = async () => {
    if (
      !reviewOrder ||
      review?.state !== 'ACCOUNT_REPAIR_REQUIRED' ||
      !canSuperviseRecovery ||
      reviewLockRef.current
    ) {
      return;
    }
    const reason = reviewReason.trim();
    if (!replacementAccountId) {
      toast.error('اختر الحساب المالي البديل أولاً.');
      return;
    }
    if (reason.length < 3) {
      toast.error('أدخل سبب استبدال الحساب (3 أحرف على الأقل).');
      return;
    }
    const lineId =
      review.account_line_id ||
      reviewOrder.payment_lines?.find((l) => l.client_line_id)?.client_line_id ||
      'line-1';
    reviewLockRef.current = true;
    setReviewBusy(true);
    try {
      const apiOrder = toApiOfflineOrder(reviewOrder, openShiftId) as unknown as Record<string, unknown>;
      await syncAPI.supervisedOfflineAccountRepair(
        reviewOrder.client_uuid,
        apiOrder,
        review.decision ?? 'repair_account',
        String(lineId),
        replacementAccountId,
        reason,
        reviewOrder.branch_id,
      );
      const rec = await syncAPI.reconcileOfflineOrder(reviewOrder.client_uuid, apiOrder, reviewOrder.branch_id);
      const saleId = Number(rec.data?.sale_id ?? rec.sale_id ?? 0);
      if (Number.isFinite(saleId) && saleId > 0) {
        await markOrderSynced(reviewOrder.client_order_id, saleId, rec.data?.invoice_number ?? null);
      }
      setReviewOrder(null);
      setReview(null);
      await notify();
      toast.success('تم إصلاح الحساب المالي ومزامنة الطلب');
    } catch (err) {
      toast.error(normalizeApiError(err).message || 'تعذر إصلاح الحساب المالي');
    } finally {
      reviewLockRef.current = false;
      setReviewBusy(false);
    }
  };

  const shareDiagnosticBundle = async (order: OfflinePosOrderRecord) => {
    const bundle = {
      client_uuid: order.client_uuid,
      branch_id: order.branch_id,
      shift_id: order.shift_id ?? null,
      pos_register_id: order.pos_register_id ?? null,
      register_session_id: order.register_session_id ?? null,
      conflict_code: order.conflict_code ?? null,
      allowed_actions: order.allowed_actions ?? null,
      total: order.totals_snapshot.total,
      created_at: order.created_at,
      review_state: review?.state ?? null,
      review_details: review?.details ?? null,
    };
    try {
      await Share.share({
        title: `pos-recovery-${order.client_uuid}`,
        message: JSON.stringify(bundle, null, 2),
      });
    } catch {
      /* user cancelled share */
    }
  };

  const confirmAuditedDismiss = async () => {
    if (!dismissTarget || !canSuperviseRecovery) return;
    const reason = dismissReason.trim();
    if (reason.length < 3) {
      toast.error('أدخل سبب الاستبعاد الإشرافي (3 أحرف على الأقل) لسجل التدقيق.');
      return;
    }
    setBusy(true);
    try {
      if (isOnline) {
        try {
          await syncAPI.cancelOfflineOrder(dismissTarget.client_uuid, reason, dismissTarget.branch_id);
        } catch {
          /* server may not hold a draft record if never received */
        }
        try {
          await syncAPI.logDismissedFailedSync(
            {
              client_uuids: [dismissTarget.client_uuid],
              action: 'supervised_dismiss',
              reason,
            },
            dismissTarget.branch_id,
          );
        } catch {
          /* best-effort audit post */
        }
      }
      await removePendingOrders(new Set([dismissTarget.client_order_id]));
      setDismissTarget(null);
      setDismissReason('');
      await notify();
      toast.success('تم استبعاد الطلب مع توثيق السبب');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AppBottomSheet visible={visible} onClose={onClose} title={t('header.failedPosOrders')} size="form">
        {!canSuperviseRecovery ? (
          <AppBanner
            tone="warning"
            message="المعالجة الإشرافية أو استبعاد الطلبات المتعارضة تتطلب صلاحية مشرف ورديات أو حل التعارضات المالية."
          />
        ) : null}
        {busy ? (
          <View style={styles.center}>
            <ActivityIndicator color={c.accent} />
          </View>
        ) : null}
        {orders.length === 0 ? (
          <AppText style={[styles.empty, { color: c.textMuted }]}>{t('header.emptyFailedPos')}</AppText>
        ) : (
          orders.map((order) => {
            const canSimpleRetry = shouldRetryOfflineConflict(order.conflict_code, order.allowed_actions);
            return (
              <View key={order.client_order_id} style={[styles.card, { borderColor: c.borderSubtle }]}>
                <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }]}>
                  <View style={[flexRow, { alignItems: 'center', gap: spacing.xs + 2, flexWrap: 'wrap' }]}>
                    <AppText style={[styles.title, { color: c.text }]}>
                      {`طلب \u2066#${order.local_order_id.slice(0, 8)}\u2069`}
                    </AppText>
                    <FinancialValue amount={order.totals_snapshot.total} currency="ج.م" level="inline" />
                  </View>
                  {order.conflict_code ? <AppBadge label={order.conflict_code} tone="warning" /> : null}
                </View>
                <AppText style={[styles.meta, { color: c.textMuted }]}>
                  {dateText(order.created_at)} • {numberText(order.items.length)} أصناف
                </AppText>
                <AppText style={[styles.reason, { color: c.danger }]}>
                  {order.error_message ?? '—'}
                </AppText>
                <View style={styles.actions}>
                  <AppButton
                    title="فحص واستعادة"
                    size="sm"
                    variant="primary"
                    disabled={!isOnline || busy}
                    onPress={() => void openSupervisedReview(order)}
                  />
                  {canSimpleRetry ? (
                    <AppButton
                      title={t('header.retry')}
                      size="sm"
                      variant="secondary"
                      disabled={!isOnline || busy}
                      onPress={() => void retryOne(order)}
                    />
                  ) : null}
                  <AppButton
                    title="تصدير التشخيص"
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onPress={() => void shareDiagnosticBundle(order)}
                  />
                  {canSuperviseRecovery ? (
                    <AppButton
                      title={t('header.dismiss')}
                      size="sm"
                      variant="dangerGhost"
                      disabled={busy}
                      onPress={() => {
                        setDismissTarget(order);
                        setDismissReason('');
                      }}
                    />
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </AppBottomSheet>

      <AppBottomSheet
        visible={Boolean(reviewOrder)}
        onClose={() => {
          if (!reviewBusy) {
            setReviewOrder(null);
            setReview(null);
          }
        }}
        title="مراجعة استعادة طلب أوفلاين"
        size="form"
      >
        {reviewOrder ? (
          <View style={{ gap: spacing.md }}>
            <AppText style={[styles.title, { color: c.text }]}>
              معرف الإيصال: {reviewOrder.client_uuid.slice(0, 12)} • {money(reviewOrder.totals_snapshot.total)}
            </AppText>
            {reviewBusy ? (
              <View style={styles.center}>
                <ActivityIndicator color={c.primary} />
              </View>
            ) : review ? (
              <>
                <AppBadge label={`حالة الفحص: ${review.state}`} tone="info" />
                {review.service_charge_recovery?.settings_drift_suspected ? (
                  <AppBanner
                    tone="warning"
                    message={
                      review.service_charge_recovery.guidance ||
                      `تغيّرت سياسة رسوم الخدمة بعد إنشاء الإيصال (حالة التوقيع: ${review.service_charge_recovery.policy_status ?? 'UNAVAILABLE'}). لا يتم تعديل قيم الإيصال التاريخية تلقائياً.`
                    }
                  />
                ) : null}

                {review.state === 'ALREADY_POSTED_MATCH' ? (
                  <>
                    <AppBanner
                      tone="success"
                      message={`الإيصال مسجّل بالفعل على الخادم برقم فاتورة #${review.receipt?.sale_id ?? '—'} وبقيم مالية متطابقة.`}
                    />
                    {canSuperviseRecovery ? (
                      <AppButton
                        title="تأكيد المطابقة وإغلاق التنبيه"
                        onPress={() => void handleAcknowledgePosted()}
                        loading={reviewBusy}
                      />
                    ) : null}
                  </>
                ) : null}

                {review.state === 'NOT_POSTED_MATCH' ? (
                  <>
                    <AppBanner
                      tone="info"
                      message="لم يُسجّل الإيصال بعد على الخادم ويمكن إعادة إرساله بإشراف المشرف مع توثيق السبب."
                    />
                    {canSuperviseRecovery && review.can_supervise !== false ? (
                      <>
                        <AppInput
                          label="سبب الاستعادة الإشرافية *"
                          value={reviewReason}
                          onChangeText={setReviewReason}
                          placeholder="مثال: مراجعة الفاتورة مع الكاشير وتأكيد تحصيل المبلغ"
                        />
                        <AppButton
                          title="إعادة إرسال بإشراف المشرف"
                          onPress={() => void handleSupervisedRetry()}
                          loading={reviewBusy}
                          disabled={reviewReason.trim().length < 3}
                        />
                      </>
                    ) : null}
                  </>
                ) : null}

                {review.state === 'ACCOUNT_REPAIR_REQUIRED' ? (
                  <>
                    <AppBanner
                      tone="warning"
                      message="الحساب المالي المرتبط بالطلب لم يعد متاحاً للفرع. يمكن للمشرف تعيين حساب بديل نشط مع توثيق السبب."
                    />
                    {canSuperviseRecovery ? (
                      <>
                        <AppSelect
                          label="الحساب المالي البديل *"
                          value={replacementAccountId}
                          onChange={setReplacementAccountId}
                          options={replaceAccounts.map((acc) => ({
                            label: acc.name,
                            value: String(acc.id),
                          }))}
                        />
                        <AppInput
                          label="سبب استبدال الحساب *"
                          value={reviewReason}
                          onChangeText={setReviewReason}
                          placeholder="مثال: إيقاف حساب الماكينة القديم وتحويل التسوية للحساب البديل"
                        />
                        <AppButton
                          title="تطبيق الحساب البديل ومزامنة الطلب"
                          onPress={() => void handleSupervisedAccountRepair()}
                          loading={reviewBusy}
                          disabled={!replacementAccountId || reviewReason.trim().length < 3}
                        />
                      </>
                    ) : null}
                  </>
                ) : null}

                {review.state !== 'ALREADY_POSTED_MATCH' &&
                review.state !== 'NOT_POSTED_MATCH' &&
                review.state !== 'ACCOUNT_REPAIR_REQUIRED' ? (
                  <AppBanner
                    tone="danger"
                    message={`يتعذر الإرسال التلقائي في الحالة (${review.state}). احتفظ بحزمة التشخيص أو راجع الفاتورة يدوياً دون تعديل الأرقام التاريخية.`}
                  />
                ) : null}

                <AppButton
                  title="مشاركة حزمة التشخيص"
                  variant="secondary"
                  onPress={() => void shareDiagnosticBundle(reviewOrder)}
                />
              </>
            ) : null}
          </View>
        ) : null}
      </AppBottomSheet>

      <AppBottomSheet
        visible={Boolean(dismissTarget)}
        onClose={() => !busy && setDismissTarget(null)}
        title="استبعاد إشرافي لطلب متعارض"
        size="form"
      >
        <View style={{ gap: spacing.md }}>
          <AppBanner
            tone="danger"
            message="يُسجّل هذا الاستبعاد في سجل التدقيق المالي. لا تستبعد الطلب إلا بعد التحقق من عدم تحصيل قيمته أو بعد قيده يدوياً."
          />
          <AppInput
            label="سبب الاستبعاد الموثق *"
            value={dismissReason}
            onChangeText={setDismissReason}
            placeholder="اكتب سبب الاستبعاد بوضوح (3 أحرف على الأقل)"
          />
          <View style={[flexRow, { gap: spacing.sm }]}>
            <AppButton
              title="تراجع"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setDismissTarget(null)}
              disabled={busy}
            />
            <AppButton
              title="تأكيد الاستبعاد"
              variant="danger"
              style={{ flex: 1 }}
              loading={busy}
              disabled={dismissReason.trim().length < 3}
              onPress={() => void confirmAuditedDismiss()}
            />
          </View>
        </View>
      </AppBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing.lg, alignItems: 'center' },
  empty: { ...textStart, fontFamily: fonts.regular, fontSize: typography.body, paddingVertical: spacing.lg },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  title: { ...textStart, fontFamily: fonts.bold, fontSize: typography.small },
  meta: { ...textStart, fontFamily: fonts.regular, fontSize: typography.tiny },
  reason: { ...textStart, fontFamily: fonts.bold, fontSize: typography.small },
  actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
});

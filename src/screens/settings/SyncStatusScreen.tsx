import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppInput } from '@/components/ui';
import { AttentionBand, DenseRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { flexRow, textStart } from '@/constants/layout';
import { AppBanner } from '@/components/feedback';
import { AppBottomSheet } from '@/components/layout';
import { FailedPosOrdersSheet } from '@/components/layout/header/FailedPosOrdersSheet';
import { syncAPI } from '@/api/sync';
import { syncAll } from '@/services/sync/syncEngine';
import { countByStatus, getPendingOrders, removePendingOrders, retryFailedOrders } from '@/services/offline/posOrders';
import type { OfflinePosOrderRecord } from '@/types/offline';
import { useAuthStore } from '@/store/authStore';
import { usePrintStore } from '@/store/printStore';
import { usePosStore } from '@/store/posStore';
import { useNetworkStore } from '@/store/networkStore';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { shouldRetryOfflineConflict } from '@/utils/offlineSyncConflictPolicy';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { dateText, money, numberText } from '@/utils/format';

export function SyncStatusScreen() {
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const canSuperviseRecovery = useMemo(
    () =>
      Boolean(
        user?.is_super_admin ||
          hasPermission(user, ['resolve_offline_financial_conflict', 'manage_shifts', 'access_admin_routes']),
      ),
    [user],
  );
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [clearOrderId, setClearOrderId] = useState<string | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const [recoverySheetOpen, setRecoverySheetOpen] = useState(false);
  const [orders, setOrders] = useState<OfflinePosOrderRecord[]>([]);
  const [clearing, setClearing] = useState(false);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const refreshPendingOrders = usePosStore((s) => s.refreshPendingOrders);
  const pendingOrders = usePosStore((s) => s.pendingOrders);

  const styles = useMemo(() => StyleSheet.create({
    statText: { color: c.text, fontSize: typography.body, fontWeight: '800', ...textStart },
    resultText: { color: c.info, fontSize: typography.small, ...textStart, fontWeight: '700', marginBottom: spacing.sm },
    actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
    failedCard: { gap: spacing.sm, marginTop: spacing.sm, borderWidth: 1, borderColor: c.borderSubtle, borderRadius: 12, padding: spacing.md },
    failedTitle: { color: c.text, fontSize: typography.small, fontWeight: '800', ...textStart },
    failedMeta: { color: c.textMuted, fontSize: typography.tiny, ...textStart },
    failedReason: { color: c.danger, fontSize: typography.small, fontWeight: '700', ...textStart },
    failedActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  }), [c]);

  const printPending = usePrintStore((s) => s.pendingCount);
  const printFailed = usePrintStore((s) => s.failedCount);
  const refreshPrint = usePrintStore((s) => s.refresh);

  const loadPending = useCallback(async () => {
    const orders = await getPendingOrders();
    const counts = countByStatus(orders);
    setOrders(orders);
    setPendingCount(counts.pending);
    setFailedCount(counts.failed);
    await refreshPrint();
  }, [refreshPrint]);

  useEffect(() => {
    void loadPending();
  }, [loadPending, pendingOrders.length]);

  const handleSync = async () => {
    if (!isOnline) {
      setResult('لا يوجد اتصال بالإنترنت');
      return;
    }
    setSyncing(true);
    setResult(null);
    try {
      const res = await syncAll({ clearAuthQuarantine: true });
      setResult(`تم مزامنة ${numberText(res.pushed)} طلب بنجاح.${res.errors.length > 0 ? ` أخطاء: ${res.errors.join(' | ')}` : ''}`);
      await refreshPendingOrders();
      await loadPending();
    } catch {
      setResult('فشلت المزامنة');
    } finally {
      setSyncing(false);
    }
  };

  const handleClearFailed = async () => {
    if (!canSuperviseRecovery || dismissReason.trim().length < 3) return;
    setClearing(true);
    try {
      const currentOrders = await getPendingOrders();
      const failedList = currentOrders.filter((o) => o.status === 'failed');
      const failedIds = new Set(failedList.map((o) => o.client_order_id));
      if (isOnline && failedList.length > 0) {
        try {
          await syncAPI.logDismissedFailedSync(
            {
              client_uuids: failedList.map((o) => o.client_uuid),
              action: 'supervised_bulk_dismiss',
              reason: dismissReason.trim(),
            },
            failedList[0]?.branch_id,
          );
        } catch {
          /* best-effort audit */
        }
      }
      await removePendingOrders(failedIds);
      await refreshPendingOrders();
      await loadPending();
      setDismissReason('');
      setResult(failedIds.size > 0 ? `تم استبعاد ${numberText(failedIds.size)} طلب متعارض مع توثيق السبب` : 'لا توجد طلبات فاشلة للحذف');
    } finally {
      setClearing(false);
      setClearConfirm(false);
    }
  };

  const handleClearOneFailed = async () => {
    if (!clearOrderId || !canSuperviseRecovery || dismissReason.trim().length < 3) return;
    setClearing(true);
    try {
      const target = orders.find((o) => o.client_order_id === clearOrderId);
      if (isOnline && target) {
        try {
          await syncAPI.cancelOfflineOrder(target.client_uuid, dismissReason.trim(), target.branch_id);
        } catch {
          /* optional */
        }
        try {
          await syncAPI.logDismissedFailedSync(
            {
              client_uuids: [target.client_uuid],
              action: 'supervised_dismiss',
              reason: dismissReason.trim(),
            },
            target.branch_id,
          );
        } catch {
          /* best-effort audit */
        }
      }
      await removePendingOrders(new Set([clearOrderId]));
      await refreshPendingOrders();
      await loadPending();
      setDismissReason('');
      setResult('تم استبعاد الطلب المتعارض وتوثيق السبب في سجل التدقيق');
    } finally {
      setClearing(false);
      setClearOrderId(null);
    }
  };

  const handleRetryFailed = async () => {
    if (!isOnline) {
      setResult('لا يوجد اتصال بالإنترنت');
      return;
    }
    setSyncing(true);
    setResult(null);
    try {
      const retried = await retryFailedOrders();
      await refreshPendingOrders();
      await loadPending();
      const res = await syncAll();
      setResult(
        retried > 0
          ? `تمت إعادة محاولة ${numberText(retried)} طلب فاشل. تمت مزامنة ${numberText(res.pushed)} طلب.${res.errors.length > 0 ? ` أخطاء: ${res.errors.join(' | ')}` : ''}`
          : 'لا توجد طلبات فاشلة لإعادة المحاولة',
      );
      await refreshPendingOrders();
      await loadPending();
    } catch {
      setResult('فشلت إعادة المحاولة');
    } finally {
      setSyncing(false);
    }
  };

  const handleRetryOne = async (order: OfflinePosOrderRecord) => {
    if (!isOnline) {
      setResult('لا يوجد اتصال بالإنترنت');
      return;
    }
    setSyncing(true);
    setResult(null);
    try {
      const retried = await retryFailedOrders(new Set([order.client_order_id]));
      await refreshPendingOrders();
      const res = await syncAll();
      setResult(
        retried > 0
          ? `تمت إعادة محاولة الطلب ${order.local_order_id.slice(0, 8)}. تمت مزامنة ${numberText(res.pushed)} طلب.${res.errors.length > 0 ? ` أخطاء: ${res.errors.join(' | ')}` : ''}`
          : 'لا يمكن إعادة محاولة هذا الطلب حالياً',
      );
      await refreshPendingOrders();
      await loadPending();
    } catch {
      setResult('فشلت إعادة المحاولة');
    } finally {
      setSyncing(false);
    }
  };

  const failedOrders = orders.filter((order) => order.status === 'failed');

  return (
    <AppScreen title="حالة المزامنة">
      <AttentionBand
        title="نطاق المزامنة"
        items={[{
          id: 'scope',
          title: 'POS والطباعة فقط',
          detail: 'تعديل المشتريات أو العملاء أو المصروفات يتطلب اتصالاً مباشراً (مثل الويب).',
          tone: 'info',
        }]}
      />
      <MadarSection title="حالة الاتصال">
        <MadarSurface padded={false}>
          <DenseRow
            primary="الاتصال"
            secondary={isOnline ? 'يمكن مزامنة الطلبات المعلقة' : 'المزامنة متوقفة حتى يعود الاتصال'}
            status={<AppBadge label={isOnline ? 'متصل' : 'غير متصل'} tone={isOnline ? 'success' : 'warning'} />}
            showDivider={false}
          />
        </MadarSurface>
      </MadarSection>
      <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
        <MetricBlock label="بانتظار المزامنة" value={numberText(pendingCount)} level="B" style={{ flex: 1, minWidth: 140 }} />
        <MetricBlock label="فاشلة" value={numberText(failedCount)} level="B" tone="negative" style={{ flex: 1, minWidth: 140 }} />
        <MetricBlock label="طباعة معلقة" value={numberText(printPending)} level="C" style={{ flex: 1, minWidth: 140 }} />
        <MetricBlock label="طباعة فاشلة" value={numberText(printFailed)} level="C" tone="warning" style={{ flex: 1, minWidth: 140 }} />
      </View>
      <MadarSection title="إجراءات">
        <MadarSurface>
          {result ? <Text style={styles.resultText}>{result}</Text> : null}
          <View style={styles.actions}>
            <AppButton title="مزامنة الآن" onPress={handleSync} loading={syncing} disabled={!isOnline} />
            {failedCount > 0 ? (
              <AppButton
                title="مراجعة واستعادة الطلبات المتعارضة"
                variant="secondary"
                onPress={() => setRecoverySheetOpen(true)}
              />
            ) : null}
            <AppButton title="إعادة محاولة المسموح بها" variant="secondary" onPress={handleRetryFailed} loading={syncing} disabled={!isOnline || failedCount === 0} />
            {canSuperviseRecovery ? (
              <AppButton
                title="استبعاد الطلبات الفاشلة (بإشراف)"
                variant="danger"
                onPress={() => {
                  setDismissReason('');
                  setClearConfirm(true);
                }}
                disabled={failedCount === 0}
              />
            ) : null}
          </View>
        </MadarSurface>
      </MadarSection>
      {failedOrders.length > 0 ? (
        <MadarSection title="تفاصيل التعارضات والفشل">
          <MadarSurface>
            {failedOrders.map((order) => (
              <View key={order.client_order_id} style={styles.failedCard}>
                <Text style={styles.failedTitle}>
                  طلب محلي {order.local_order_id.slice(0, 8)} • {money(order.totals_snapshot.total)}
                </Text>
                <Text style={styles.failedMeta}>
                  {dateText(order.created_at)} • {numberText(order.items.length)} أصناف
                </Text>
                {order.coupon_snapshot ? (
                  <Text style={styles.failedMeta}>
                    كوبون بانتظار التحقق: {order.coupon_snapshot.coupon_code ?? order.coupon_snapshot.coupon_id ?? '—'} • خصم {money(order.coupon_snapshot.coupon_discount)}
                  </Text>
                ) : null}
                <Text style={styles.failedReason}>
                  سبب الخادم: {order.error_message ?? 'لم يرجع الخادم سبباً محدداً.'}
                </Text>
                <View style={styles.failedActions}>
                  <AppButton
                    title="فحص واستعادة"
                    variant="primary"
                    size="sm"
                    onPress={() => setRecoverySheetOpen(true)}
                    disabled={!isOnline || syncing}
                  />
                  {shouldRetryOfflineConflict(order.conflict_code, order.allowed_actions) ? (
                    <AppButton
                      title="إعادة المحاولة"
                      variant="secondary"
                      size="sm"
                      onPress={() => void handleRetryOne(order)}
                      disabled={!isOnline || syncing}
                    />
                  ) : null}
                  {canSuperviseRecovery ? (
                    <AppButton
                      title="استبعاد بإشراف"
                      variant="danger"
                      size="sm"
                      onPress={() => {
                        setDismissReason('');
                        setClearOrderId(order.client_order_id);
                      }}
                      disabled={syncing || clearing}
                    />
                  ) : null}
                </View>
              </View>
            ))}
          </MadarSurface>
        </MadarSection>
      ) : null}
      <FailedPosOrdersSheet
        visible={recoverySheetOpen}
        onClose={() => setRecoverySheetOpen(false)}
        onChanged={() => void loadPending()}
      />
      <AppBottomSheet
        visible={clearConfirm}
        onClose={() => !clearing && setClearConfirm(false)}
        title="استبعاد إشرافي للطلبات الفاشلة"
        size="form"
      >
        <View style={{ gap: spacing.md }}>
          <AppBanner
            tone="danger"
            message="يُسجّل استبعاد الطلبات المتعارضة في سجل التدقيق المالي ويتطلب سبباً موثقاً."
          />
          <AppInput
            label="سبب الاستبعاد *"
            value={dismissReason}
            onChangeText={setDismissReason}
            placeholder="أدخل سبب الاستبعاد (3 أحرف على الأقل)"
          />
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} onPress={() => setClearConfirm(false)} disabled={clearing} />
            <AppButton
              title="تأكيد الاستبعاد"
              variant="danger"
              style={{ flex: 1 }}
              loading={clearing}
              disabled={dismissReason.trim().length < 3}
              onPress={() => void handleClearFailed()}
            />
          </View>
        </View>
      </AppBottomSheet>
      <AppBottomSheet
        visible={clearOrderId !== null}
        onClose={() => !clearing && setClearOrderId(null)}
        title="استبعاد إشرافي لطلب متعارض"
        size="form"
      >
        <View style={{ gap: spacing.md }}>
          <AppBanner
            tone="danger"
            message="استخدم الاستبعاد فقط بعد معالجة سبب الرفض أو قيد البيع يدوياً."
          />
          <AppInput
            label="سبب الاستبعاد *"
            value={dismissReason}
            onChangeText={setDismissReason}
            placeholder="أدخل سبب الاستبعاد (3 أحرف على الأقل)"
          />
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} onPress={() => setClearOrderId(null)} disabled={clearing} />
            <AppButton
              title="تأكيد الاستبعاد"
              variant="danger"
              style={{ flex: 1 }}
              loading={clearing}
              disabled={dismissReason.trim().length < 3}
              onPress={() => void handleClearOneFailed()}
            />
          </View>
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}

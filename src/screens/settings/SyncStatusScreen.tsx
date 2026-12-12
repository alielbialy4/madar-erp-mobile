import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppText as Text } from '@/components/ui/AppText';
import { AppBottomSheet, AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppIcon, AppInput } from '@/components/ui';
import { AttentionBand, DenseRow, FinancialValue, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { flexRow, textStart } from '@/constants/layout';
import { AppBanner, AppInlineAlert } from '@/components/feedback';
import { FailedPosOrdersSheet } from '@/components/layout/header/FailedPosOrdersSheet';
import { resolveReportKpiBasis } from '@/screens/reports/ReportSummaryCards';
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
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { dateText, money, numberText } from '@/utils/format';

export function SyncStatusScreen() {
  const c = useColors();
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const isTablet = width >= 680;
  const kpiBasis = resolveReportKpiBasis(4, width);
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

  const printPending = usePrintStore((s) => s.pendingCount);
  const printFailed = usePrintStore((s) => s.failedCount);
  const refreshPrint = usePrintStore((s) => s.refresh);

  const loadPending = useCallback(async () => {
    const list = await getPendingOrders();
    const counts = countByStatus(list);
    setOrders(list);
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
      setResult(
        `تمت مزامنة ${numberText(res.pushed)} طلب بنجاح.${
          res.errors.length > 0 ? ` أخطاء: ${res.errors.join(' | ')}` : ''
        }`,
      );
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
      setResult(
        failedIds.size > 0
          ? `تم استبعاد ${numberText(failedIds.size)} طلب متعارض مع توثيق السبب`
          : 'لا توجد طلبات فاشلة للحذف',
      );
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
          ? `تمت إعادة محاولة ${numberText(retried)} طلب فاشل. تمت مزامنة ${numberText(res.pushed)} طلب.${
              res.errors.length > 0 ? ` أخطاء: ${res.errors.join(' | ')}` : ''
            }`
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
          ? `تمت إعادة محاولة الطلب \u2066#${order.local_order_id.slice(0, 8)}\u2069. تمت مزامنة ${numberText(res.pushed)} طلب.${
              res.errors.length > 0 ? ` أخطاء: ${res.errors.join(' | ')}` : ''
            }`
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
    <AppScreen
      title="حالة المزامنة"
      noHeader
      refreshing={syncing}
      onRefresh={() => void loadPending()}
    >
      <ModuleHeader
        eyebrow="نقطة البيع والعمل دون اتصال"
        title="حالة الاتصال والمزامنة"
        subtitle="متابعة طابور طلبات نقطة البيع غير المتصلة وأوامر الطباعة المحلية"
        onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
        onRefresh={() => void loadPending()}
        refreshing={syncing}
        compact
      />

      <AttentionBand
        title="نطاق العمل دون اتصال"
        items={[
          {
            id: 'scope',
            title: 'مبيعات نقطة البيع والطباعة المحلية فقط',
            detail: 'تتطلب عمليات المشتريات والعملاء والمصروفات والتعديلات الإدارية اتصالاً مباشراً بالخادم.',
            tone: 'info',
          },
        ]}
      />

      <MadarSection title="حالة الاتصال بالخادم">
        <MadarSurface padded={false}>
          <DenseRow
            leading={
              <View
                style={[
                  styles.iconWell,
                  {
                    backgroundColor: isOnline ? c.softSuccess : c.softWarning,
                    borderColor: isOnline ? c.softSuccessBorder : c.softWarningBorder,
                  },
                ]}
              >
                <AppIcon
                  name={isOnline ? 'wifi' : 'wifi-off'}
                  size={18}
                  color={isOnline ? c.success : c.warning}
                  weight="duotone"
                />
              </View>
            }
            primary={isOnline ? 'متصل بالخادم وجاهز للمزامنة' : 'وضع العمل دون اتصال نشط'}
            secondary={isOnline ? 'يمكن مزامنة الطلبات المعلقة فوراً' : 'تُحفظ طلبات نقطة البيع محلياً وتُرسل تلقائياً فور عودة الاتصال'}
            status={<AppBadge label={isOnline ? 'متصل' : 'غير متصل'} tone={isOnline ? 'success' : 'warning'} dot />}
            showDivider={false}
          />
        </MadarSurface>
      </MadarSection>

      <View style={styles.kpiGrid}>
        <MetricBlock
          label="بانتظار المزامنة"
          value={`\u2066${numberText(pendingCount)}\u2069`}
          level="C"
          tone={pendingCount > 0 ? 'info' : 'neutral'}
          style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: isTablet ? 168 : 138 }}
        />
        <MetricBlock
          label="طلبات متعارضة / فاشلة"
          value={`\u2066${numberText(failedCount)}\u2069`}
          level="C"
          tone={failedCount > 0 ? 'negative' : 'neutral'}
          style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: isTablet ? 168 : 138 }}
        />
        <MetricBlock
          label="طباعة معلقة"
          value={`\u2066${numberText(printPending)}\u2069`}
          level="C"
          style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: isTablet ? 168 : 138 }}
        />
        <MetricBlock
          label="طباعة فاشلة"
          value={`\u2066${numberText(printFailed)}\u2069`}
          level="C"
          tone={printFailed > 0 ? 'warning' : 'neutral'}
          style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: isTablet ? 168 : 138 }}
        />
      </View>

      <MadarSection title="إجراءات المزامنة والاستعادة">
        <MadarSurface style={{ gap: spacing.md }}>
          {result ? (
            <AppInlineAlert
              tone={result.includes('فشل') || result.includes('أخطاء') || result.includes('لا يوجد اتصال') ? 'warning' : 'success'}
              message={result}
            />
          ) : null}
          <View style={styles.actions}>
            <AppButton
              title="مزامنة الآن"
              leftIcon="sync"
              onPress={() => void handleSync()}
              loading={syncing}
              disabled={!isOnline}
            />
            {failedCount > 0 ? (
              <AppButton
                title="مراجعة واستعادة الطلبات المتعارضة"
                variant="secondary"
                leftIcon="fact-check"
                onPress={() => setRecoverySheetOpen(true)}
              />
            ) : null}
            <AppButton
              title="إعادة محاولة المسموح بها"
              variant="secondary"
              leftIcon="refresh"
              onPress={() => void handleRetryFailed()}
              loading={syncing}
              disabled={!isOnline || failedCount === 0}
            />
            {canSuperviseRecovery ? (
              <AppButton
                title="استبعاد الطلبات الفاشلة (بإشراف)"
                variant="dangerGhost"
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
        <MadarSection
          title="تفاصيل التعارضات والفشل"
          action={<AppBadge label={String(failedOrders.length)} tone="danger" />}
        >
          <View style={{ gap: spacing.sm + 2 }}>
            {failedOrders.map((order) => (
              <MadarSurface key={order.client_order_id} style={{ gap: spacing.sm }}>
                <View style={styles.failedHeader}>
                  <Text style={[styles.failedTitle, { color: c.text }]}>
                    {`طلب محلي \u2066#${order.local_order_id.slice(0, 8)}\u2069`}
                  </Text>
                  <FinancialValue amount={order.totals_snapshot.total} currency="ج.م" level="inline" />
                </View>
                <Text style={[styles.failedMeta, { color: c.textMuted }]}>
                  {`${dateText(order.created_at)} · \u2066${numberText(order.items.length)}\u2069 أصناف`}
                </Text>
                {order.coupon_snapshot ? (
                  <Text style={[styles.failedMeta, { color: c.textMuted }]}>
                    {`كوبون بانتظار التحقق: \u2066${order.coupon_snapshot.coupon_code ?? order.coupon_snapshot.coupon_id ?? '—'}\u2069 · خصم ${money(order.coupon_snapshot.coupon_discount)}`}
                  </Text>
                ) : null}
                <AppInlineAlert
                  tone="danger"
                  message={`سبب الخادم: ${order.error_message ?? 'لم يرجع الخادم سبباً محدداً.'}`}
                />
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
                      variant="dangerGhost"
                      size="sm"
                      onPress={() => {
                        setDismissReason('');
                        setClearOrderId(order.client_order_id);
                      }}
                      disabled={syncing || clearing}
                    />
                  ) : null}
                </View>
              </MadarSurface>
            ))}
          </View>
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
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setClearConfirm(false)}
              disabled={clearing}
            />
            <AppButton
              title="تأكيد الاستبعاد"
              variant="danger"
              style={{ flex: 1 }}
              loading={clearing}
              disabled={dismissReason.trim().length < 3}
              onPress={() => void handleClearFailed()}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppBanner
            tone="danger"
            message="يُسجّل استبعاد الطلبات المتعارضة في سجل التدقيق المالي ويتطلب سبباً موثقاً."
          />
          <AppInput
            label="سبب الاستبعاد"
            required
            value={dismissReason}
            onChangeText={setDismissReason}
            placeholder="أدخل سبب الاستبعاد (3 أحرف على الأقل)"
          />
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={clearOrderId !== null}
        onClose={() => !clearing && setClearOrderId(null)}
        title="استبعاد إشرافي لطلب متعارض"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setClearOrderId(null)}
              disabled={clearing}
            />
            <AppButton
              title="تأكيد الاستبعاد"
              variant="danger"
              style={{ flex: 1 }}
              loading={clearing}
              disabled={dismissReason.trim().length < 3}
              onPress={() => void handleClearOneFailed()}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppBanner
            tone="danger"
            message="استخدم الاستبعاد فقط بعد معالجة سبب الرفض أو قيد البيع يدوياً."
          />
          <AppInput
            label="سبب الاستبعاد"
            required
            value={dismissReason}
            onChangeText={setDismissReason}
            placeholder="أدخل سبب الاستبعاد (3 أحرف على الأقل)"
          />
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  kpiGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  actions: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  failedHeader: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  failedTitle: {
    ...textStart,
    fontSize: typography.body,
    fontFamily: fonts.bold,
  },
  failedMeta: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  failedActions: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { AppBadge } from '@/components/ui';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { useNetworkStore } from '@/store/networkStore';
import { usePosStore } from '@/store/posStore';
import { usePrintStore } from '@/store/printStore';
import { countByStatus } from '@/services/offline/posOrders';
import { numberText } from '@/utils/format';

export function OfflinePrintIndicators({ compact }: { compact?: boolean }) {
  const c = useColors();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const pendingOrders = usePosStore((s) => s.pendingOrders);
  const hasCachedCatalog = usePosStore((s) => s.products.length > 0);
  const printPending = usePrintStore((s) => s.pendingCount);
  const printFailed = usePrintStore((s) => s.failedCount);
  const lastError = usePrintStore((s) => s.diagnostics.last_error);
  const refreshPrint = usePrintStore((s) => s.refresh);

  useEffect(() => {
    void refreshPrint();
  }, [refreshPrint]);

  const syncCounts = countByStatus(pendingOrders);
  const failedTotal = syncCounts.failed + syncCounts.quarantined;
  const showOffline = !isOnline;
  const showSync = syncCounts.pending > 0 || failedTotal > 0;
  const showPrint = printPending > 0 || printFailed > 0 || !!lastError;

  if (!showOffline && !showSync && !showPrint) return null;

  const hasError = failedTotal > 0 || printFailed > 0 || Boolean(lastError);
  const bg = hasError ? c.softDanger : showOffline ? c.softWarning : c.softInfo;
  const border = hasError ? c.softDangerBorder : showOffline ? c.softWarningBorder : c.softInfoBorder;
  const iconColor = hasError ? c.danger : showOffline ? c.warning : c.info;
  const iconName = hasError ? 'error-outline' : showOffline ? 'wifi-off' : 'sync';

  const offlineMessage = hasCachedCatalog
    ? 'العمل أوفلاين بالكتالوج المحلي — ستُزامَن الطلبات تلقائياً عند عودة الاتصال.'
    : 'غير متصل ولا يوجد كتالوج محلي مخزّن — أعد الاتصال لتحميل المنتجات.';

  const hasBadges =
    syncCounts.pending > 0 || failedTotal > 0 || printPending > 0 || printFailed > 0;

  return (
    <View
      style={[
        styles.card,
        compact && styles.cardCompact,
        { backgroundColor: bg, borderColor: border },
      ]}
    >
      <View style={[styles.iconWell, { backgroundColor: c.surface, borderColor: border }]}>
        <MaterialIcons name={iconName} size={16} color={iconColor} />
      </View>

      <View style={styles.body}>
        {showOffline ? (
          <Text style={[styles.message, { color: c.text }, textStart]}>
            {offlineMessage}
          </Text>
        ) : null}

        {hasBadges ? (
          <View style={[flexRow, styles.badgeRow]}>
            {syncCounts.pending > 0 ? (
              <AppBadge label={`مزامنة معلقة: ${numberText(syncCounts.pending)}`} tone="warning" />
            ) : null}
            {failedTotal > 0 ? (
              <AppBadge label={`فشلت المزامنة: ${numberText(failedTotal)}`} tone="danger" />
            ) : null}
            {printPending > 0 ? (
              <AppBadge label={`طباعة معلقة: ${numberText(printPending)}`} tone="info" />
            ) : null}
            {printFailed > 0 ? (
              <AppBadge label={`فشلت الطباعة: ${numberText(printFailed)}`} tone="danger" />
            ) : null}
          </View>
        ) : null}

        {lastError ? (
          <Text style={[styles.errorLine, { color: c.danger }, textStart]} numberOfLines={compact ? 1 : 3}>
            {lastError}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.surface,
    borderWidth: 1,
  },
  cardCompact: {
    paddingVertical: spacing.xs + 2,
  },
  iconWell: {
    width: 30,
    height: 30,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  message: {
    fontSize: typography.small,
    fontFamily: fonts.bold,
    fontWeight: '700',
    lineHeight: 19,
  },
  badgeRow: {
    flexWrap: 'wrap',
    gap: spacing.xs,
    alignItems: 'center',
  },
  errorLine: {
    fontSize: typography.metadata,
    fontFamily: fonts.medium,
  },
});

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { AppBadge, AppIcon } from '@/components/ui';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useNetworkStore } from '@/store/networkStore';
import { usePosStore } from '@/store/posStore';
import { usePrintStore } from '@/store/printStore';
import { countByStatus } from '@/services/offline/posOrders';
import { numberText } from '@/utils/format';

export function OfflinePrintIndicators({ compact }: { compact?: boolean }) {
  const c = useColors();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const pendingOrders = usePosStore((s) => s.pendingOrders);
  const printPending = usePrintStore((s) => s.pendingCount);
  const printFailed = usePrintStore((s) => s.failedCount);
  const lastError = usePrintStore((s) => s.diagnostics.last_error);
  const refreshPrint = usePrintStore((s) => s.refresh);

  useEffect(() => {
    void refreshPrint();
  }, [refreshPrint]);

  const syncCounts = countByStatus(pendingOrders);
  const showOffline = !isOnline;
  const showSync = syncCounts.pending > 0 || syncCounts.failed > 0;
  const showPrint = printPending > 0 || printFailed > 0 || !!lastError;

  if (!showOffline && !showSync && !showPrint) return null;

  const hasError = syncCounts.failed > 0 || printFailed > 0 || Boolean(lastError);

  return (
    <View
      style={[
        styles.wrap,
        compact && styles.compact,
        {
          backgroundColor: hasError ? c.softDanger : c.softWarning,
          borderColor: hasError ? c.softDangerBorder : c.softWarningBorder,
        },
      ]}
    >
      <View style={styles.pillRow}>
        <View
          style={[
            styles.iconWell,
            { backgroundColor: hasError ? c.solidDanger : c.solidWarning },
          ]}
        >
          <AppIcon
            name={showOffline ? 'cloud-off' : 'print'}
            size={14}
            color={c.primaryForeground}
            weight="bold"
          />
        </View>
        {showOffline ? (
          <Text style={[styles.line, { color: c.warning }, textStart]} numberOfLines={1}>
            غير متصل — وضع نقطة البيع المحلي نشط
          </Text>
        ) : null}
        {syncCounts.pending > 0 ? (
          <AppBadge label={`مزامنة معلقة: ${numberText(syncCounts.pending)}`} tone="warning" />
        ) : null}
        {syncCounts.failed > 0 ? (
          <AppBadge label={`فشلت المزامنة: ${numberText(syncCounts.failed)}`} tone="danger" />
        ) : null}
        {printPending > 0 ? (
          <AppBadge label={`طباعة معلقة: ${numberText(printPending)}`} tone="info" />
        ) : null}
        {printFailed > 0 ? (
          <Text style={[styles.line, { color: c.danger }, textStart]} numberOfLines={1}>
            طابور الطباعة: {numberText(printFailed)} مهمة فاشلة بانتظار إعادة المحاولة
          </Text>
        ) : null}
        {lastError && printFailed === 0 ? (
          <Text style={[styles.line, { color: c.danger }, textStart]} numberOfLines={1}>
            {lastError}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
  },
  compact: {
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  pillRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconWell: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  line: {
    fontSize: typography.caption,
    fontFamily: fonts.bold,
    flexShrink: 1,
  },
});

import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppIcon } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { dateText, numberText, asText } from '@/utils/format';
import { flexRow, textStart, textLtr } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { movementTypeLabel, resolveMovementLink } from '@/services/inventory/movementLinks';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'InventoryMovementDetail'>;
type Route = RouteProp<MoreStackParamList, 'InventoryMovementDetail'>;

export function InventoryMovementDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const m = route.params.movement;
  const link = useMemo(() => resolveMovementLink(m), [m]);

  const rawDelta = Number(m.delta ?? m.quantity ?? 0);
  const signedDelta = rawDelta > 0 ? `+${numberText(rawDelta)}` : numberText(rawDelta);
  const deltaTone = rawDelta > 0 ? 'success' : rawDelta < 0 ? 'danger' : 'default';
  const productName = asText(m.product_name ?? (m.product as Record<string, unknown>)?.name, 'صنف مخزني');
  const warehouseName = asText(m.warehouse_name ?? (m.warehouse as Record<string, unknown>)?.name, '—');
  const moveLabel = movementTypeLabel(m);
  const occurredStr = dateText(String(m.occurred_at ?? m.created_at ?? ''));
  const batchStr = asText((m.batch as Record<string, unknown>)?.batch_number ?? m.batch_number, '—');
  const refStr = asText(m.reference_label_ar ?? m.reference_no ?? m.reference_type, '—');
  const pid = Number(m.product_id ?? (m.product as Record<string, unknown> | undefined)?.id ?? 0);

  const rows: { label: string; value: string; ltr?: boolean }[] = [
    { label: 'المنتج', value: productName },
    { label: 'المخزن / المستودع', value: warehouseName },
    { label: 'نوع الحركة', value: moveLabel },
    { label: 'التغير في الكمية', value: signedDelta, ltr: true },
    { label: 'المرجع التشغيلي', value: refStr },
    { label: 'التاريخ والوقت', value: occurredStr },
    { label: 'رقم الدفعة', value: batchStr, ltr: batchStr !== '—' },
    { label: 'معرف السجل', value: `#${asText(m.id, '—')}`, ltr: true },
  ];

  const actions = [
    ...(link
      ? [
          {
            id: 'ref',
            label: link.label,
            icon: 'file-text' as const,
            tone: 'accent' as const,
            onPress: () => {
              if (link.screen === 'PurchaseDetail') navigation.navigate('PurchaseDetail', link.params);
              else if (link.screen === 'PurchaseReturnDetail') navigation.navigate('PurchaseReturnDetail', link.params);
              else if (link.screen === 'SaleDetail') navigation.navigate('SaleDetail', link.params);
              else if (link.screen === 'StockTransferDetail') navigation.navigate('StockTransferDetail', link.params);
              else if (link.screen === 'StockAdjustmentDetail') navigation.navigate('StockAdjustmentDetail', link.params);
              else if (link.screen === 'StockCountDetail') navigation.navigate('StockCountDetail', link.params);
              else navigation.navigate('RequisitionDetail', link.params);
            },
          },
        ]
      : []),
    ...(pid > 0
      ? [
          {
            id: 'balance',
            label: 'رصيد المنتج',
            icon: 'package' as const,
            onPress: () =>
              navigation.navigate('StockBalanceDetail', {
                product_id: pid,
                warehouse_id: String(m.warehouse_id ?? ''),
                product_name: productName,
              }),
          },
          {
            id: 'insights',
            label: 'تحليلات المنتج',
            icon: 'chart-bar' as const,
            onPress: () =>
              (navigation as any).navigate('ProductsTab', {
                screen: 'ProductInsights',
                params: { id: pid, name: productName },
              }),
          },
        ]
      : []),
  ];

  return (
    <AppScreen title="تفاصيل الحركة المخزنية" onBack={navigation.goBack}>
      <View style={{ maxWidth: 1040, width: '100%', alignSelf: 'center', gap: spacing.lg }}>
        <MadarSurface style={{ gap: spacing.md }}>
          <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' }}>
            <View style={{ ...flexRow, alignItems: 'center', gap: spacing.md, flex: 1, minWidth: 220 }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: radius.xl,
                  backgroundColor: rawDelta >= 0 ? c.softSuccess : c.softWarning,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon
                  name={rawDelta >= 0 ? 'arrow-downward' : 'arrow-upward'}
                  size={24}
                  color={rawDelta >= 0 ? c.success : c.warning}
                  weight="bold"
                />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs + 2, flexWrap: 'wrap' }}>
                  <AppBadge label={moveLabel} tone={rawDelta >= 0 ? 'success' : 'warning'} dot />
                  <Text style={{ fontFamily: fonts.medium, fontSize: typography.tiny, color: c.textMuted }}>
                    {occurredStr}
                  </Text>
                </View>
                <Text style={{ ...textStart, fontFamily: fonts.extraBold, fontSize: typography.sectionTitle, color: c.text }}>
                  {productName}
                </Text>
                <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.small, color: c.textMuted }}>
                  {warehouseName}
                </Text>
              </View>
            </View>

            <View
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm + 2,
                borderRadius: radius.xl,
                backgroundColor: rawDelta > 0 ? c.softSuccess : rawDelta < 0 ? c.softDanger : c.surfaceMuted,
                borderWidth: 1,
                borderColor: c.borderSubtle,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: typography.tiny, color: c.textMuted }}>
                أثر الكمية
              </Text>
              <Text
                numeric
                style={{
                  ...textLtr,
                  fontFamily: fonts.extraBold,
                  fontSize: typography.pageTitle,
                  color: deltaTone === 'success' ? c.success : deltaTone === 'danger' ? c.danger : c.text,
                }}
              >
                {`\u2066${signedDelta}\u2069`}
              </Text>
            </View>
          </View>

          {actions.length > 0 ? (
            <View style={{ borderTopWidth: 1, borderTopColor: c.borderSubtle, paddingTop: spacing.sm }}>
              <QuickActionBar actions={actions} />
            </View>
          ) : null}
        </MadarSurface>

        <MadarSection title="بيانات قيد الحركة">
          <MadarSurface padded={false} style={{ overflow: 'hidden' }}>
            <View style={{ ...flexRow, flexWrap: 'wrap' }}>
              {rows.map((r, idx) => (
                <View
                  key={r.label}
                  style={{
                    width: isTablet ? '50%' : '100%',
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.md,
                    borderBottomWidth: idx < rows.length - (isTablet && rows.length % 2 === 0 ? 2 : 1) ? StyleSheet.hairlineWidth : 0,
                    borderRightWidth: isTablet ? StyleSheet.hairlineWidth : 0,
                    borderColor: c.borderSubtle,
                    gap: 4,
                  }}
                >
                  <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.tiny, color: c.textMuted }}>
                    {r.label}
                  </Text>
                  <Text
                    numeric={r.ltr}
                    style={{
                      ...textStart,
                      fontFamily: fonts.bold,
                      fontSize: typography.body,
                      color: c.text,
                    }}
                  >
                    {r.ltr ? `\u2066${r.value}\u2069` : r.value}
                  </Text>
                </View>
              ))}
            </View>
          </MadarSurface>
        </MadarSection>
      </View>
    </AppScreen>
  );
}

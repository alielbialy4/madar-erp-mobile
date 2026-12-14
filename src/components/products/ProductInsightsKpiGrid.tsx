import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { MetricBlock, type MetricBlockProps } from '@/components/madar';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { money, numberText } from '@/utils/format';
import { formatReturnRate } from './productInsightsUtils';
import type { ProductInsightsPayload } from '@/types/productInsights';
import { Text } from '@/components/ui/AppText';

type Props = {
  payload: ProductInsightsPayload;
};

type KpiItem = {
  key: string;
  label: string;
  value: string | number;
  currency?: string;
  hint?: string;
  icon: string;
  tone: NonNullable<MetricBlockProps['tone']>;
};

function KpiGroup({ title, subtitle, items }: { title: string; subtitle?: string; items: KpiItem[] }) {
  const c = useColors();

  return (
    <View style={groupStyles.wrap}>
      <View style={groupStyles.header}>
        <Text style={[groupStyles.groupTitle, { color: c.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[groupStyles.groupSubtitle, { color: c.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View style={groupStyles.grid}>
        {items.map((item) => (
          <MetricBlock
            key={item.key}
            label={item.label}
            value={item.value}
            currency={item.currency}
            hint={item.hint}
            icon={item.icon}
            tone={item.tone}
            level="B"
            style={{ flexGrow: 1, flexBasis: '30%', minWidth: 180 }}
          />
        ))}
      </View>
    </View>
  );
}

export function ProductInsightsKpiGrid({ payload }: Props) {
  const { product, inventory, sales, purchases, returns } = payload;

  const lowStock =
    product.track_inventory &&
    inventory.total_quantity > 0 &&
    product.min_stock_alert > 0 &&
    inventory.total_quantity <= product.min_stock_alert;
  const outOfStock = product.track_inventory && inventory.total_quantity <= 0;

  const stockHint = outOfStock ? 'نفد المخزون' : lowStock ? 'مخزون منخفض' : 'متوفر';
  const stockTone: NonNullable<MetricBlockProps['tone']> = outOfStock ? 'negative' : lowStock ? 'warning' : 'positive';

  const inventoryItems = useMemo(
    (): KpiItem[] => [
      {
        key: 'qty',
        label: 'كمية المخزون الحالية',
        value: numberText(inventory.total_quantity),
        hint: stockHint,
        icon: 'inventory-2',
        tone: stockTone,
      },
      {
        key: 'branches',
        label: 'فروع بها مخزون',
        value: numberText(inventory.branches_count),
        icon: 'storefront',
        tone: 'info',
      },
      {
        key: 'warehouses',
        label: 'مخازن نشطة',
        value: numberText(inventory.warehouses_count),
        icon: 'warehouse',
        tone: 'neutral',
      },
    ],
    [inventory, stockHint, stockTone],
  );

  const periodItems = useMemo(
    (): KpiItem[] => [
      {
        key: 'sold',
        label: 'كمية مباعة',
        value: numberText(sales.qty_sold),
        hint: `إجمالي المبيعات: ${money(sales.total_amount)}`,
        icon: 'trending-up',
        tone: 'positive',
      },
      {
        key: 'purchased',
        label: 'كمية مشتراة',
        value: numberText(purchases.qty_purchased),
        hint: `تكلفة المشتريات: ${money(purchases.total_cost)}`,
        icon: 'shopping-cart',
        tone: 'warning',
      },
      {
        key: 'returned',
        label: 'كمية مرتجعة',
        value: numberText(returns.qty_refunded),
        hint: `نسبة المرتجع: ${formatReturnRate(returns.return_rate)}`,
        icon: 'assignment-return',
        tone: returns.qty_refunded > 0 ? 'negative' : 'neutral',
      },
      {
        key: 'avg-sale',
        label: 'متوسط البيع / وحدة',
        value: Number(sales.avg_unit_price ?? 0),
        currency: 'ج.م',
        icon: 'sell',
        tone: 'info',
      },
      {
        key: 'avg-cost',
        label: 'متوسط الشراء / وحدة',
        value: Number(purchases.avg_unit_cost ?? 0),
        currency: 'ج.م',
        icon: 'receipt-long',
        tone: 'warning',
      },
    ],
    [sales, purchases, returns],
  );

  return (
    <View style={{ gap: spacing.md }}>
      <KpiGroup title="المخزون الآن" subtitle="الكميات الحالية في الفروع والمخازن" items={inventoryItems} />
      <KpiGroup title="حركة الفترة" subtitle="مجموع المبيعات والمشتريات والمرتجعات ضمن النطاق المحدد" items={periodItems} />
    </View>
  );
}

const groupStyles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  header: {
    gap: 2,
  },
  groupTitle: {
    ...textStart,
    fontSize: typography.sectionTitle,
    fontFamily: fonts.bold,
  },
  groupSubtitle: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  grid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});

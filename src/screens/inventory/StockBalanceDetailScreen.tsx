import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { inventoryAPI } from '@/api/inventory';
import { productsAPI } from '@/api/products';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money, numberText, asText } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'StockBalanceDetail'>;
type Route = RouteProp<MoreStackParamList, 'StockBalanceDetail'>;

export function StockBalanceDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const { product_id, warehouse_id, product_name } = route.params;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [balances, setBalances] = useState<Record<string, unknown>[]>([]);
  const [product, setProduct] = useState<Record<string, unknown> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [balRes, prodRes] = await Promise.all([
        inventoryAPI.balances({
          product_id,
          ...(warehouse_id ? { warehouse_id } : {}),
          per_page: 100,
        }),
        productsAPI.getById(product_id),
      ]);
      setBalances(extractArray(balRes));
      setProduct(extractData(prodRes) ?? null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [product_id, warehouse_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalQty = balances.reduce((s, b) => s + Number(b.quantity ?? 0), 0);

  return (
    <AppScreen
      title={product_name ?? asText(product?.name, 'رصيد المنتج')}
      subtitle="تفاصيل الرصيد حسب المخزن"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      {loading && !balances.length ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
      {!error ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ ...flexRow, gap: spacing.md }}>
            <MetricBlock label="إجمالي الكمية" value={numberText(totalQty)} level="B" style={{ flex: 1 }} />
            <MetricBlock label="سعر البيع" value={money(product?.selling_price ?? 0)} level="B" style={{ flex: 1 }} />
          </View>
          <MadarSection title="أرصدة حسب المخزن">
            <MadarSurface padded={false}>
              {balances.length ? (
                balances.map((b, i) => {
                  const batchObj = b.batch as Record<string, unknown> | undefined;
                  const batchNumber = batchObj?.batch_number ?? b.batch_number;
                  return (
                    <DenseRow
                      key={String(b.id ?? i)}
                      primary={asText(b.warehouse_name ?? (b.warehouse as Record<string, unknown>)?.name, 'مخزن')}
                      secondary={batchNumber ? `دفعة: ${String(batchNumber)}` : undefined}
                      trailing={<AppBadge label={numberText(b.quantity)} tone="info" />}
                      showDivider={i < balances.length - 1}
                    />
                  );
                })
              ) : (
                <AppEmptyState title="لا يوجد رصيد لهذا المنتج" />
              )}
            </MadarSurface>
          </MadarSection>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            <AppButton
              title="حركات المخزون"
              variant="secondary"
              onPress={() =>
                navigation.navigate('InventoryList', {
                  preset: 'movements',
                  ...(warehouse_id ? { warehouse_id } : {}),
                })
              }
            />
            <AppButton
              title="تحليلات المنتج"
              variant="secondary"
              onPress={() =>
                (navigation as any).navigate('ProductsTab', {
                  screen: 'ProductInsights',
                  params: { id: product_id, name: product_name ?? asText(product?.name, '') },
                })
              }
            />
          </View>
        </View>
      ) : null}
    </AppScreen>
  );
}

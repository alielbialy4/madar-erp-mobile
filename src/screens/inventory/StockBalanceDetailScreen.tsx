import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { inventoryAPI } from '@/api/inventory';
import { productsAPI } from '@/api/products';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppIcon } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { EntityRow, MadarSection, MadarSurface, MetricBlock, QuickActionBar } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { numberText, asText } from '@/utils/format';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'StockBalanceDetail'>;
type Route = RouteProp<MoreStackParamList, 'StockBalanceDetail'>;

export function StockBalanceDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const c = useColors();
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
  const resolvedName = product_name || asText(product?.name, 'رصيد المنتج');
  const barcode = asText(product?.barcode, '');
  const categoryName = asText((product?.category as Record<string, unknown> | undefined)?.name ?? product?.category_name, '');
  const sellingPrice = Number(product?.selling_price ?? 0);
  const costPrice = Number(product?.cost_price ?? 0);

  return (
    <AppScreen
      title={resolvedName}
      subtitle="تفاصيل الرصيد حسب المخزن والدفعات"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      {loading && !balances.length ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
      {!error ? (
        <View style={{ maxWidth: 1080, width: '100%', alignSelf: 'center', gap: spacing.lg }}>
          <MadarSurface style={{ gap: spacing.md }}>
            <View style={{ ...flexRow, alignItems: 'center', gap: spacing.md }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: radius.xl,
                  backgroundColor: c.softPrimary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name="inventory-2" size={24} color={c.accent} weight="duotone" />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
                  <Text style={{ ...textStart, fontFamily: fonts.extraBold, fontSize: typography.sectionTitle, color: c.text }}>
                    {resolvedName}
                  </Text>
                  <AppBadge
                    label={totalQty <= 0 ? 'نفد المخزون' : 'متوفر بالمخزون'}
                    tone={totalQty <= 0 ? 'danger' : 'success'}
                    dot
                  />
                </View>
                <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.small, color: c.textMuted }}>
                  {[
                    categoryName ? `التصنيف: ${categoryName}` : null,
                    barcode ? `الباركود: \u2066${barcode}\u2069` : null,
                    `${balances.length} سجل مخزني`,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
              </View>
            </View>

            <View style={{ borderTopWidth: 1, borderTopColor: c.borderSubtle, paddingTop: spacing.sm }}>
              <QuickActionBar
                actions={[
                  {
                    id: 'movements',
                    label: 'حركات المخزون',
                    icon: 'arrows-left-right',
                    tone: 'accent',
                    onPress: () =>
                      navigation.navigate('InventoryList', {
                        preset: 'movements',
                        ...(warehouse_id ? { warehouse_id } : {}),
                      }),
                  },
                  {
                    id: 'insights',
                    label: 'تحليلات المنتج',
                    icon: 'chart-bar',
                    onPress: () =>
                      (navigation as any).navigate('ProductsTab', {
                        screen: 'ProductInsights',
                        params: { id: product_id, name: resolvedName },
                      }),
                  },
                ]}
              />
            </View>
          </MadarSurface>

          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
            <MetricBlock label="إجمالي الكمية المتاحة" value={totalQty} level="B" style={{ flex: 1, minWidth: 180 }} />
            <MetricBlock label="سعر البيع" value={sellingPrice} currency="ج.م" level="B" style={{ flex: 1, minWidth: 180 }} />
            <MetricBlock label="تكلفة الوحدة" value={costPrice} currency="ج.م" level="B" style={{ flex: 1, minWidth: 180 }} />
          </View>

          <MadarSection title={`أرصدة حسب المخزن (${balances.length})`}>
            <MadarSurface padded={false}>
              {balances.length ? (
                balances.map((b, i) => {
                  const batchObj = b.batch as Record<string, unknown> | undefined;
                  const batchNumber = batchObj?.batch_number ?? b.batch_number;
                  const expiryDate = batchObj?.expiry_date ?? b.expiry_date;
                  const qty = Number(b.quantity ?? 0);
                  return (
                    <View
                      key={String(b.id ?? i)}
                      style={{
                        borderBottomWidth: i < balances.length - 1 ? 1 : 0,
                        borderBottomColor: c.borderSubtle,
                        paddingHorizontal: spacing.sm,
                      }}
                    >
                      <EntityRow
                        primary={asText(b.warehouse_name ?? (b.warehouse as Record<string, unknown>)?.name, 'مخزن')}
                        secondary={
                          [
                            batchNumber ? `دفعة: \u2066${String(batchNumber)}\u2069` : 'الرصيد العام',
                            expiryDate ? `صلاحية: \u2066${String(expiryDate).slice(0, 10)}\u2069` : null,
                          ]
                            .filter(Boolean)
                            .join(' • ')
                        }
                        badgeLabel={`\u2066${numberText(qty)}\u2069 وحدة`}
                        badgeTone={qty <= 0 ? 'danger' : 'info'}
                        fallback={<AppIcon name="warehouse" size={18} color={c.accent} weight="duotone" />}
                      />
                    </View>
                  );
                })
              ) : (
                <View style={{ padding: spacing.lg }}>
                  <AppEmptyState title="لا يوجد رصيد لهذا المنتج" message="لم يتم تسجيل كميات في المخازن المحددة." />
                </View>
              )}
            </MadarSurface>
          </MadarSection>
        </View>
      ) : null}
    </AppScreen>
  );
}

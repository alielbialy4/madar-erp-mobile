import React, { useCallback, useMemo, useState } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { inventoryAPI } from '@/api/inventory';
import { InventoryHero } from '@/components/inventory/InventoryHero';
import { InventoryListShell } from '@/components/inventory/InventoryListShell';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'InventoryProducts'>;

export function InventoryProductsScreen({ navigation }: { navigation: Nav }) {
  const [listItems, setListItems] = useState<Record<string, unknown>[]>([]);
  const [refreshingHero, setRefreshingHero] = useState(false);
  const [shellKey, setShellKey] = useState(0);

  const { lowCount, outCount } = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const r of listItems) {
      // The API marks non-inventory products as in_stock even when their
      // quantity is zero, so use its stock status instead of quantity alone.
      if (r.status === 'out_of_stock' || r.status === 'out') out += 1;
      else if (r.status === 'low_stock' || r.status === 'low') low += 1;
    }
    return { lowCount: low, outCount: out };
  }, [listItems]);

  const hero = (
    <InventoryHero
      eyebrow="المخزون"
      title="منتجات المخزون"
      subtitle="عرض المنتجات حسب المخزن وحالة التوفر والكمية الحالية."
      stats={[
        { label: 'منتجات', value: listItems.length },
        { label: 'منخفض', value: lowCount, tone: 'warning' },
        { label: 'نفد', value: outCount, tone: 'danger' },
      ]}
      metaLabel={`${listItems.length} منتج`}
      isLoading={refreshingHero}
      onRefresh={() => {
        setRefreshingHero(true);
        setShellKey((k) => k + 1);
        setTimeout(() => setRefreshingHero(false), 400);
      }}
      compact
      onBack={navigation.goBack}
    />
  );

  const openItem = useCallback(
    (item: Record<string, unknown>) => {
      navigation.navigate('StockBalanceDetail', {
        product_id: Number(item.product_id ?? item.id),
        warehouse_id: String(item.warehouse_id ?? ''),
        product_name: String(item.name ?? item.product_name ?? ''),
      });
    },
    [navigation],
  );

  return (
    <InventoryListShell
      key={`inv-products-${shellKey}`}
      title="منتجات المخزون"
      onBack={navigation.goBack}
      surface="products"
      loader={(params) =>
        inventoryAPI.products(params) as Promise<import('@/types/api').ApiEnvelope<Record<string, unknown>[]>>
      }
      searchParam="search"
      searchPlaceholder="بحث بالاسم أو الباركود..."
      supportedFilters={['warehouse_id', 'stock_status']}
      listHeader={hero}
      emptyTitle="لا توجد منتجات"
      emptyMessage="غيّر المخزن أو حالة المخزون للبحث."
      onItemsChange={setListItems}
      layout="table"
      onItemPress={openItem}
    />
  );
}

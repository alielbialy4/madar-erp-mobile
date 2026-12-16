import React, { useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { purchasesAPI } from '@/api/purchases';
import { inventoryAPI } from '@/api/inventory';
import { ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { AppButton, AppSelect } from '@/components/ui';
import { OperationalRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { PurchaseDetail } from '@/screens/purchases/PurchaseDetailScreen';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { isTablet } from '@/constants/responsive';
import { saleStatusBadgeTone, saleStatusLabel } from '@/utils/saleStatus';
import { dateText } from '@/utils/format';
import { extractArray } from '@/utils/data';
import { spacing } from '@/constants/spacing';

const STATUS_FILTERS = [
  { label: 'كل الحالات', value: 'all' },
  { label: 'معلقة', value: 'pending' },
  { label: 'مكتملة', value: 'completed' },
  { label: 'ملغاة', value: 'cancelled' },
];

const PAYMENT_FILTERS = [
  { label: 'كل الدفع', value: 'all' },
  { label: 'مدفوعة', value: 'paid' },
  { label: 'جزئية', value: 'partial' },
  { label: 'آجل', value: 'credit' },
  { label: 'غير مدفوعة', value: 'unpaid' },
];

const RETURN_FILTERS = [
  { label: 'كل المرتجعات', value: 'all' },
  { label: 'بدون مرتجع', value: 'none' },
  { label: 'مرتجع جزئي', value: 'partial' },
  { label: 'مرتجع كامل', value: 'full' },
];

export function PurchasesScreen({ navigation }: { navigation: any }) {
  const { width } = useWindowDimensions();
  const tablet = isTablet(width);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [returnFilter, setReturnFilter] = useState('all');
  const [warehouseOptions, setWarehouseOptions] = useState<{ label: string; value: string }[]>([
    { label: 'كل المخازن', value: 'all' },
  ]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const debounced = useDebouncedValue(query);
  const listParams = useMemo(() => {
    const params: Record<string, string> = {};
    if (debounced) params.search = debounced;
    if (statusFilter !== 'all') params.status = statusFilter;
    if (paymentFilter !== 'all') params.payment_status = paymentFilter;
    if (warehouseFilter !== 'all') params.warehouse_id = warehouseFilter;
    if (returnFilter !== 'all') params.return_status = returnFilter;
    return params;
  }, [debounced, statusFilter, paymentFilter, warehouseFilter, returnFilter]);
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    purchasesAPI.getAll,
    listParams,
    { refreshOnFocus: true, invalidateDomains: ['purchases'] },
  );

  useEffect(() => {
    let cancelled = false;
    void inventoryAPI
      .warehouses()
      .then((res) => {
        if (cancelled) return;
        const rows = extractArray<{ id?: string | number; name?: string }>(res);
        setWarehouseOptions([
          { label: 'كل المخازن', value: 'all' },
          ...rows.map((row) => ({
            label: String(row.name ?? row.id ?? 'مخزن'),
            value: String(row.id),
          })),
        ]);
      })
      .catch(() => {
        if (!cancelled) setWarehouseOptions([{ label: 'كل المخازن', value: 'all' }]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openPurchase = (id: number) => {
    if (tablet) {
      setSelectedId(id);
      return;
    }
    navigation.navigate('PurchaseDetail', { id });
  };

  return (
    <ListScreenLayout
      title="المشتريات"
      subtitle="فواتير الشراء ومرتجعاتها"
      noHeader
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم الفاتورة أو المورد..."
      onRefresh={refresh}
      refreshing={refreshing}
      contentStyle={tablet ? { flex: 1 } : undefined}
      fab={{ onPress: () => navigation.navigate('CreatePurchase'), label: 'إنشاء شراء' }}
      filters={
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <AppSelect label="الحالة" value={statusFilter} options={STATUS_FILTERS} onChange={setStatusFilter} />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <AppSelect label="الدفع" value={paymentFilter} options={PAYMENT_FILTERS} onChange={setPaymentFilter} />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <AppSelect
              label="المخزن"
              value={warehouseFilter}
              options={warehouseOptions}
              onChange={setWarehouseFilter}
            />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <AppSelect label="المرتجع" value={returnFilter} options={RETURN_FILTERS} onChange={setReturnFilter} />
          </View>
        </View>
      }
      headerRight={
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          <AppButton title="مرتجعات" variant="secondary" size="sm" onPress={() => navigation.navigate('PurchaseReturnsList')} />
        </View>
      }
      hero={{
        eyebrow: 'المشتريات',
        title: 'المشتريات',
        subtitle: 'فواتير الشراء ومرتجعاتها',
        stats: [{ label: 'فواتير ظاهرة', value: items.length }],
        compact: true,
      }}
    >
      <MasterDetailLayout
        emptyTitle="اختر فاتورة شراء"
        emptyMessage="اختر فاتورة من القائمة لمراجعة الأصناف والمدفوعات دون مغادرة الشاشة."
        master={
          <ResourceList
            data={items}
            loading={loading}
            refreshing={refreshing}
            error={error}
            onRefresh={refresh}
            onEndReached={loadMore}
            emptyTitle="لا توجد مشتريات"
            emptyCtaLabel="إنشاء شراء"
            onEmptyCta={() => navigation.navigate('CreatePurchase')}
            keyExtractor={(item, index) => `purchase-${String(item.id ?? index)}`}
            renderItem={({ item }) => {
              const id = Number(item.id);
              return (
                <OperationalRow
                  primary={String(item.invoice_number ?? item.reference_no ?? `شراء ${item.id}`)}
                  secondary={`${dateText(String(item.purchase_date ?? item.created_at ?? ''))} · ${String((item.supplier as { name?: string } | undefined)?.name ?? item.supplier_name ?? 'مورد')}`}
                  amount={Number(item.total ?? item.subtotal ?? 0)}
                  currency="ج.م"
                  statusLabel={[
                    saleStatusLabel(String(item.status ?? '')),
                    item.payment_status ? saleStatusLabel(String(item.payment_status)) : null,
                  ]
                    .filter((part) => part && part !== '—')
                    .join(' · ') || '—'}
                  statusTone={saleStatusBadgeTone(String(item.status ?? ''))}
                  selected={tablet && selectedId === id}
                  onPress={() => openPurchase(id)}
                />
              );
            }}
          />
        }
        detail={
          selectedId != null ? (
            <PurchaseDetail
              key={selectedId}
              id={selectedId}
              navigation={navigation}
              embedded
              onBack={() => setSelectedId(null)}
            />
          ) : null
        }
      />
    </ListScreenLayout>
  );
}

import React, { useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { salesAPI } from '@/api/sales';
import { ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { SaleInvoiceCard } from '@/components/sales/SaleInvoiceCard';
import { SaleDetail } from '@/screens/sales/SaleDetailScreen';
import { AppDatePicker, AppSelect } from '@/components/ui';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { isTablet } from '@/constants/responsive';
import { spacing } from '@/constants/spacing';
import { money } from '@/utils/format';
import {
  EMPTY_SALES_LIST_FILTERS,
  buildSalesListParams,
  countSalesListFilters,
  type SalesListFilterState,
} from '@/utils/salesListFilters';
import type { Sale } from '@/types/api';

function amount(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isCompletedStatus(status: string | null | undefined): boolean {
  const key = String(status ?? '').trim().toLowerCase();
  return key === 'completed' || key === 'complete';
}

const STATUS_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'معلق', value: 'pending' },
  { label: 'ملغى', value: 'cancelled' },
  { label: 'مسترد', value: 'refunded' },
  { label: 'مسترد جزئياً', value: 'partially_refunded' },
];

const PAYMENT_OPTIONS = [
  { label: 'كل طرق الدفع', value: '' },
  { label: 'نقدي', value: 'cash' },
  { label: 'بطاقة', value: 'card' },
  { label: 'آجل', value: 'credit' },
  { label: 'تقسيط', value: 'layaway' },
  { label: 'محفظة', value: 'wallet' },
  { label: 'مقسّم', value: 'split' },
  { label: 'تحويل بنكي', value: 'bank_transfer' },
  { label: 'إنستا باي', value: 'instapay' },
  { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
];

const ORDER_TYPE_OPTIONS = [
  { label: 'كل أنواع الطلب', value: '' },
  { label: 'تيك أواي', value: 'takeaway' },
  { label: 'صالة', value: 'dine_in' },
  { label: 'توصيل', value: 'delivery' },
];

export function SalesScreen({ navigation }: { navigation: { navigate: (a: string, b?: object) => void } }) {
  const { width } = useWindowDimensions();
  const tablet = isTablet(width);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SalesListFilterState>({ ...EMPTY_SALES_LIST_FILTERS });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<string | undefined>();
  const debounced = useDebouncedValue(query);
  const listParams = useMemo(() => buildSalesListParams(debounced, filters), [debounced, filters]);
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Sale & Record<string, unknown>>(
    salesAPI.getAll,
    listParams,
  );

  const activeFilterCount = countSalesListFilters(filters);

  const heroStats = useMemo(() => {
    let completed = 0;
    let pageTotal = 0;
    for (const item of items) {
      if (isCompletedStatus(item.status)) completed += 1;
      pageTotal += amount(item.total);
    }
    return [
      { label: 'الفواتير', value: items.length },
      { label: 'مكتملة', value: completed, tone: 'success' as const },
      { label: 'إجمالي الصفحة', value: money(pageTotal), tone: 'default' as const },
      ...(activeFilterCount > 0
        ? [{ label: 'فلاتر نشطة', value: activeFilterCount, tone: 'warning' as const }]
        : []),
    ];
  }, [items, activeFilterCount]);

  const openSale = (sale: Sale) => {
    if (tablet) {
      setSelectedId(Number(sale.id));
      setSelectedInvoice(sale.invoice_number ?? undefined);
      return;
    }
    navigation.navigate('SaleDetail', { id: sale.id, invoice: sale.invoice_number });
  };

  const patchFilter = <K extends keyof SalesListFilterState>(key: K, value: SalesListFilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <ListScreenLayout
      title="المبيعات"
      subtitle="فواتير، حالات الدفع، وتفاصيل العملاء"
      noHeader
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم الفاتورة أو العميل..."
      onRefresh={refresh}
      refreshing={refreshing}
      contentStyle={tablet ? { flex: 1 } : undefined}
      filters={
        <View style={styles.filters}>
          <AppSelect
            label="الحالة"
            value={filters.status || null}
            onChange={(value) => patchFilter('status', value ?? '')}
            options={STATUS_OPTIONS}
          />
          <AppSelect
            label="طريقة الدفع"
            value={filters.payment_type || null}
            onChange={(value) => patchFilter('payment_type', value ?? '')}
            options={PAYMENT_OPTIONS}
          />
          <AppSelect
            label="نوع الطلب"
            value={filters.order_type || null}
            onChange={(value) => patchFilter('order_type', value ?? '')}
            options={ORDER_TYPE_OPTIONS}
          />
          <AppDatePicker
            label="من تاريخ"
            value={filters.from_date}
            onChange={(value) => patchFilter('from_date', value ?? '')}
          />
          <AppDatePicker
            label="إلى تاريخ"
            value={filters.to_date}
            onChange={(value) => patchFilter('to_date', value ?? '')}
          />
        </View>
      }
      hero={{
        eyebrow: 'الإيرادات',
        title: 'المبيعات',
        subtitle: 'فواتير، حالات الدفع، وتفاصيل العملاء',
        stats: heroStats,
        compact: true,
      }}
    >
      <MasterDetailLayout
        emptyTitle="اختر فاتورة"
        emptyMessage="اختر فاتورة من القائمة لمراجعة الأصناف والمدفوعات دون مغادرة الشاشة."
        master={
          <ResourceList
            data={items}
            loading={loading}
            refreshing={refreshing}
            error={error}
            onRefresh={refresh}
            onEndReached={loadMore}
            emptyTitle="لا توجد مبيعات"
            keyExtractor={(item, index) => `sale-${String(item.id ?? index)}-${index}`}
            renderItem={({ item }) => {
              const sale = item as Sale;
              return (
                <SaleInvoiceCard
                  sale={sale}
                  selected={tablet && selectedId === Number(sale.id)}
                  onPress={() => openSale(sale)}
                />
              );
            }}
          />
        }
        detail={
          selectedId != null ? (
            <SaleDetail
              key={selectedId}
              id={selectedId}
              invoice={selectedInvoice}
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

const styles = StyleSheet.create({
  filters: { gap: spacing.sm },
});

import React, { useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { salesAPI } from '@/api/sales';
import { customersAPI } from '@/api/customers';
import { shiftsAPI } from '@/api/shifts';
import { AppBottomSheet, ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppButton, AppChip, AppDateRangePicker, AppSelect } from '@/components/ui';
import { SaleInvoiceCard } from '@/components/sales/SaleInvoiceCard';
import { SaleDetail } from '@/screens/sales/SaleDetailScreen';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useBranchStore } from '@/store/branchStore';
import { isTablet } from '@/constants/responsive';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { extractArray } from '@/utils/data';
import { dateText, money } from '@/utils/format';
import { buildSalesListParams, countSalesListFilters } from '@/utils/salesListFilters';
import type { Sale } from '@/types/api';

const STATUS_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'معلق', value: 'pending' },
  { label: 'مسترد كلياً', value: 'refunded' },
  { label: 'مسترد جزئياً', value: 'partially_refunded' },
  { label: 'ملغي', value: 'cancelled' },
];

const PAYMENT_OPTIONS = [
  { label: 'كل طرق الدفع', value: '' },
  { label: 'نقدي', value: 'cash' },
  { label: 'بطاقة', value: 'card' },
  { label: 'محفظة العميل', value: 'wallet' },
  { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
  { label: 'إنستا باي', value: 'instapay' },
  { label: 'آجل / حساب عميل', value: 'credit' },
  { label: 'مقسم', value: 'split' },
  { label: 'تقسيط', value: 'layaway' },
  { label: 'بوابة دفع', value: 'payment_gateway' },
];

const ORDER_TYPE_OPTIONS = [
  { label: 'كل أنواع الطلب', value: '' },
  { label: 'صالة', value: 'dine_in' },
  { label: 'تيك أواي', value: 'takeaway' },
  { label: 'توصيل', value: 'delivery' },
];

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'sale_date:desc' },
  { label: 'الأقدم أولاً', value: 'sale_date:asc' },
  { label: 'الأعلى إجمالياً', value: 'total:desc' },
  { label: 'الأقل إجمالياً', value: 'total:asc' },
  { label: 'رقم الفاتورة', value: 'invoice_number:desc' },
];

function amount(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isCompletedStatus(status: string | null | undefined): boolean {
  const key = String(status ?? '').trim().toLowerCase();
  return key === 'completed' || key === 'complete';
}

export function SalesScreen({ navigation }: { navigation: { navigate: (a: string, b?: object) => void } }) {
  const { width } = useWindowDimensions();
  const tablet = isTablet(width);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global' || !activeBranch?.id;

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [orderTypeFilter, setOrderTypeFilter] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [userId, setUserId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [branchFilterId, setBranchFilterId] = useState('');
  const [sortChoice, setSortChoice] = useState('sale_date:desc');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<string | undefined>();

  const [customerOpts, setCustomerOpts] = useState<{ label: string; value: string }[]>([
    { label: 'كل العملاء', value: '' },
  ]);
  const [userOpts, setUserOpts] = useState<{ label: string; value: string }[]>([
    { label: 'كل الكاشيرية', value: '' },
  ]);
  const [shiftOpts, setShiftOpts] = useState<{ label: string; value: string }[]>([
    { label: 'كل الورديات', value: '' },
  ]);

  const effectiveScopeBranchId = activeBranch?.id ?? (branchFilterId || undefined);

  useEffect(() => {
    customersAPI
      .getAll({ per_page: 100 })
      .then((res) => {
        const rows = extractArray<{ id: number; name: string }>(res);
        setCustomerOpts([
          { label: 'كل العملاء', value: '' },
          ...rows.map((r) => ({ label: String(r.name ?? r.id), value: String(r.id) })),
        ]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    shiftsAPI
      .filterUsers(effectiveScopeBranchId ? { branch_id: effectiveScopeBranchId } : undefined)
      .then((res) => {
        const rows = extractArray<{ id: number; name: string }>(res);
        setUserOpts([
          { label: 'كل الكاشيرية', value: '' },
          ...rows.map((r) => ({ label: String(r.name ?? r.id), value: String(r.id) })),
        ]);
      })
      .catch(() => {});

    shiftsAPI
      .list({ per_page: 50, ...(effectiveScopeBranchId ? { branch_id: effectiveScopeBranchId } : {}) })
      .then((res) => {
        const rows = extractArray<Record<string, unknown>>(res);
        setShiftOpts([
          { label: 'كل الورديات', value: '' },
          ...rows.map((row) => {
            const id = String(row.id ?? '');
            const cashier = (row.user as { name?: string } | undefined)?.name ?? '';
            const opened = row.opened_at ? dateText(String(row.opened_at)) : '';
            return {
              label: [id ? `\u2066#${id.slice(0, 8)}\u2069` : 'وردية', cashier, opened].filter(Boolean).join(' · '),
              value: id,
            };
          }),
        ]);
      })
      .catch(() => {});
  }, [effectiveScopeBranchId]);

  const branchOpts = useMemo(
    () => [
      { label: 'كل الفروع', value: '' },
      ...branches.map((b) => ({ label: String(b.name ?? b.id), value: String(b.id) })),
    ],
    [branches],
  );

  const debounced = useDebouncedValue(query);
  const filterState = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      status: statusFilter,
      payment_type: paymentFilter,
      order_type: orderTypeFilter,
      from_date: fromDate,
      to_date: toDate,
      customer_id: customerId,
      user_id: userId,
      shift_id: shiftId,
      branch_id: isGlobalView ? branchFilterId : '',
      sort_by,
      sort_dir,
    };
  }, [branchFilterId, customerId, fromDate, isGlobalView, orderTypeFilter, paymentFilter, shiftId, sortChoice, statusFilter, toDate, userId]);

  const listParams = useMemo(() => buildSalesListParams(debounced, filterState), [debounced, filterState]);
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Sale & Record<string, unknown>>(
    salesAPI.getAll,
    listParams,
  );
  useFocusRefresh(refresh);

  useEffect(() => {
    if (!tablet || items.length === 0) return;
    if (selectedId == null || !items.some((it) => Number((it as Sale).id) === selectedId)) {
      const first = items[0] as Sale;
      setSelectedId(Number(first.id));
      setSelectedInvoice(first.invoice_number ?? undefined);
    }
  }, [tablet, items, selectedId]);

  const activeFilterCount = countSalesListFilters(filterState);

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('');
    setPaymentFilter('');
    setOrderTypeFilter('');
    setCustomerId('');
    setUserId('');
    setShiftId('');
    setBranchFilterId('');
    setSortChoice('sale_date:desc');
    setFromDate('');
    setToDate('');
  };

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
    ];
  }, [items]);

  const openSale = (sale: Sale) => {
    if (tablet) {
      setSelectedId(Number(sale.id));
      setSelectedInvoice(sale.invoice_number ?? undefined);
      return;
    }
    navigation.navigate('SaleDetail', { id: sale.id, invoice: sale.invoice_number });
  };

  return (
    <ListScreenLayout
      title="المبيعات"
      subtitle="فواتير، حالات الدفع، وتفاصيل العملاء"
      noHeader
      commandsInlineOnPhone
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم الفاتورة أو العميل..."
      onRefresh={refresh}
      refreshing={refreshing}
      contentStyle={tablet ? { flex: 1 } : undefined}
      filters={
        <View style={{ ...flexRow, alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs }}>
          {[
            { label: 'الكل', value: '' },
            { label: 'مكتمل', value: 'completed' },
            { label: 'معلق', value: 'pending' },
            { label: 'مسترد', value: 'refunded' },
          ].map((pill) => (
            <AppChip
              key={pill.value || 'all'}
              label={pill.label}
              active={statusFilter === pill.value}
              onPress={() => setStatusFilter(pill.value)}
            />
          ))}
          <AppButton
            title={activeFilterCount > 0 ? `تصفية (${activeFilterCount})` : 'تصفية'}
            size="sm"
            leftIcon="tune"
            variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
            onPress={() => setFiltersOpen(true)}
          />
          {activeFilterCount > 0 ? (
            <AppButton title="مسح" size="sm" variant="ghost" onPress={clearFilters} />
          ) : null}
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

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية الفواتير"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="مسح الفلاتر" variant="secondary" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق الفلاتر" onPress={() => setFiltersOpen(false)} style={{ flex: 2 }} />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
          {isGlobalView ? (
            <AppSelect label="الفرع" value={branchFilterId} options={branchOpts} onChange={setBranchFilterId} />
          ) : null}
          <AppSelect label="الحالة" value={statusFilter} options={STATUS_OPTIONS} onChange={setStatusFilter} />
          <AppSelect label="طريقة الدفع" value={paymentFilter} options={PAYMENT_OPTIONS} onChange={setPaymentFilter} />
          <AppSelect label="نوع الطلب" value={orderTypeFilter} options={ORDER_TYPE_OPTIONS} onChange={setOrderTypeFilter} />
          <AppSelect label="العميل" value={customerId} options={customerOpts} onChange={setCustomerId} />
          <AppSelect label="الكاشير" value={userId} options={userOpts} onChange={setUserId} />
          <AppSelect label="الوردية" value={shiftId} options={shiftOpts} onChange={setShiftId} />
          <AppSelect label="الترتيب" value={sortChoice} options={SORT_OPTIONS} onChange={setSortChoice} />
          <AppDateRangePicker
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

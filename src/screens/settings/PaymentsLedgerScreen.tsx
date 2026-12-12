import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { paymentsAPI, type PaymentLedgerRow } from '@/api/payments';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppInput, AppSelect } from '@/components/ui';
import { FinancialRow, MetricBlock } from '@/components/madar';
import { AppErrorState } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText } from '@/utils/format';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';

function methodLabel(method?: string | null) {
  switch (method) {
    case 'cash':
      return 'نقدي';
    case 'card':
      return 'بطاقة';
    case 'credit':
      return 'آجل';
    case 'instapay':
      return 'إنستا باي';
    case 'bank':
    case 'bank_transfer':
      return 'تحويل بنكي';
    case 'wallet':
    case 'electronic_wallet':
      return 'محفظة إلكترونية';
    case 'payment_gateway':
      return 'بوابة دفع';
    case 'balance_adjustment':
      return 'تسوية رصيد';
    case 'debt_collection':
      return 'تحصيل دين';
    case 'gift_card':
      return 'بطاقة هدية';
    default:
      return method || 'غير محدد';
  }
}

const METHOD_OPTIONS = [
  { label: 'كل طرق الدفع', value: '' },
  { label: 'نقدي', value: 'cash' },
  { label: 'بطاقة بنكية', value: 'card' },
  { label: 'إنستا باي', value: 'instapay' },
  { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
  { label: 'آجل', value: 'credit' },
  { label: 'تحويل بنكي', value: 'bank_transfer' },
  { label: 'بوابة دفع', value: 'payment_gateway' },
];

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'id:desc' },
  { label: 'الأقدم أولاً', value: 'id:asc' },
  { label: 'الأعلى مبلغاً', value: 'amount:desc' },
  { label: 'الأقل مبلغاً', value: 'amount:asc' },
];

export function PaymentsLedgerScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortKey, setSortKey] = useState('id:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [grandTotalAmount, setGrandTotalAmount] = useState<number>(0);
  const [totalsError, setTotalsError] = useState<string | null>(null);

  const debouncedInvoice = useDebouncedValue(invoiceNumber);
  const [sortBy, sortDirection] = sortKey.split(':') as [string, 'asc' | 'desc'];

  const params = useMemo(
    () => ({
      limit: 20,
      sort_by: sortBy || 'id',
      sort_direction: sortDirection || 'desc',
      filter: {
        invoice_number: debouncedInvoice.trim() || null,
        phone_number: phoneNumber.trim() || null,
        payment_method: paymentMethod || null,
        start_date: fromDate || null,
        end_date: toDate || null,
      },
    }),
    [debouncedInvoice, fromDate, paymentMethod, phoneNumber, sortBy, sortDirection, toDate],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<
    PaymentLedgerRow & Record<string, unknown>
  >(paymentsAPI.getAll, params);

  const loadTotals = useCallback(async () => {
    try {
      const response = await paymentsAPI.getSafeTotals({
        start_date: fromDate || null,
        end_date: toDate || null,
      });
      const data = extractData(response);
      setGrandTotalAmount(Number(data?.grand_total ?? 0));
      setTotalsError(null);
    } catch (err) {
      setTotalsError(normalizeApiError(err).message);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    void loadTotals();
  }, [loadTotals]);

  const refreshAll = useCallback(async () => {
    await Promise.all([refresh(), loadTotals()]);
  }, [loadTotals, refresh]);

  useFocusRefresh(refreshAll);

  const advancedFilterCount = [
    phoneNumber.trim(),
    fromDate,
    toDate,
    sortKey !== 'id:desc' ? sortKey : '',
  ].filter(Boolean).length;

  const hasAnyFilter = Boolean(invoiceNumber.trim() || paymentMethod || advancedFilterCount > 0);

  const clearFilters = () => {
    setInvoiceNumber('');
    setPhoneNumber('');
    setPaymentMethod('');
    setFromDate('');
    setToDate('');
    setSortKey('id:desc');
  };

  const visibleSum = useMemo(
    () => items.reduce((acc, row) => acc + Number(row.amount ?? 0), 0),
    [items],
  );

  return (
    <ListScreenLayout
      title="سجل المدفوعات"
      subtitle="دفعات الفواتير المسجلة عبر نقاط البيع والأقساط"
      noHeader
      commandsInlineOnPhone
      onBack={navigation.goBack}
      searchValue={invoiceNumber}
      onSearchChange={setInvoiceNumber}
      searchPlaceholder="بحث برقم الفاتورة..."
      onRefresh={() => void refreshAll()}
      refreshing={refreshing}
      filters={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
          {METHOD_OPTIONS.slice(0, 6).map((opt) => (
            <AppChip
              key={opt.value || 'all'}
              label={opt.label}
              active={paymentMethod === opt.value}
              onPress={() => setPaymentMethod(opt.value)}
            />
          ))}
          <AppChip
            label="الفلاتر"
            count={advancedFilterCount > 0 ? advancedFilterCount : undefined}
            active={advancedFilterCount > 0}
            onPress={() => setFiltersOpen(true)}
          />
          {hasAnyFilter ? <AppChip label="مسح" active={false} onPress={clearFilters} /> : null}
        </ScrollView>
      }
      hero={{
        eyebrow: 'المالية والتحصيل',
        title: 'سجل المدفوعات',
        subtitle: 'سجل قراءة موحد لتحصيلات المبيعات وطرق السداد',
        compact: true,
        stats: [{ label: 'دفعات معروضة', value: items.length }],
      }}
    >
      {totalsError ? <AppErrorState message={totalsError} onRetry={() => void loadTotals()} /> : null}
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={() => void refreshAll()}
        onEndReached={loadMore}
        emptyTitle="لا توجد مدفوعات مطابقة"
        keyExtractor={(item, index) => `${String(item.id)}-${index}`}
        header={
          <View style={styles.kpiRow}>
            <MetricBlock
              label="الإجمالي الكلي للمدفوعات"
              value={grandTotalAmount}
              currency="ج.م"
              level="B"
              tone="info"
              style={styles.kpiCell}
            />
            <MetricBlock
              label="إجمالي النتائج المعروضة"
              value={visibleSum}
              currency="ج.م"
              level="B"
              tone="positive"
              style={styles.kpiCell}
            />
          </View>
        }
        renderItem={({ item, index }) => {
          const row = item as PaymentLedgerRow & {
            sale_id?: number;
            invoice?: {
              id?: number;
              invoice_number?: string | null;
              client?: { name?: string | null; phone_number?: string | null } | null;
            } | null;
          };
          const rawInvoice = row.invoice?.invoice_number;
          const displayTitle = rawInvoice
            ? `فاتورة \u2066${rawInvoice}\u2069`
            : `دفعة تحصيل \u2066#${row.id}\u2069`;
          const saleId = Number(row.sale_id ?? row.invoice?.id ?? 0);
          const clientName = row.invoice?.client?.name ?? row.client_name ?? 'عميل نقدي';
          const clientPhone = row.invoice?.client?.phone_number ?? row.client_phone ?? '';
          const method = row.payment_method ?? row.payment_type;
          return (
            <FinancialRow
              primary={displayTitle}
              secondary={[clientName, clientPhone ? `\u2066${clientPhone}\u2069` : null].filter(Boolean).join('\u200F · \u200F')}
              meta={dateText(row.created_at)}
              leading={
                <View style={[styles.iconBox, { backgroundColor: c.softSuccess, borderColor: c.softSuccessBorder }]}>
                  <AppIcon name="payments" size={18} color={c.success} weight="duotone" />
                </View>
              }
              amount={Number(row.amount ?? 0)}
              currency="ج.م"
              amountTone="positive"
              status={
                <AppBadge
                  label={methodLabel(method)}
                  tone={method === 'cash' ? 'success' : 'info'}
                  dot
                />
              }
              showDivider={index < items.length - 1}
              onPress={
                saleId ? () => navigation.navigate('SaleDetail', { id: saleId, invoice: rawInvoice ?? `#${row.id}` }) : undefined
              }
            />
          );
        }}
      />

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية وترتيب المدفوعات"
        size="form"
        footer={
          <View style={styles.actions}>
            <AppButton
              title="مسح الفلاتر"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                clearFilters();
                setFiltersOpen(false);
              }}
            />
            <AppButton
              title="تطبيق"
              style={{ flex: 1 }}
              onPress={() => {
                setFiltersOpen(false);
                void refreshAll();
              }}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label="رقم الفاتورة"
            value={invoiceNumber}
            onChangeText={setInvoiceNumber}
            placeholder="بحث برقم الفاتورة..."
          />
          <AppInput
            label="رقم الهاتف"
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
            placeholder="بحث برقم هاتف العميل..."
          />
          <AppSelect
            label="طريقة الدفع"
            value={paymentMethod}
            options={METHOD_OPTIONS}
            onChange={setPaymentMethod}
          />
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
          <AppSelect label="الترتيب" value={sortKey} options={SORT_OPTIONS} onChange={setSortKey} />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  kpiCell: {
    flex: 1,
    minWidth: 190,
  },
  actions: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: spacing.xs,
  },
});

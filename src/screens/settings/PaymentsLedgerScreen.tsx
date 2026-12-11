import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { paymentsAPI, type PaymentLedgerRow } from '@/api/payments';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppInput, AppSelect } from '@/components/ui';
import { FinancialRow, MadarSurface, MetricBlock } from '@/components/madar';
import { AppErrorState } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money, numberText } from '@/utils/format';
import { spacing } from '@/constants/spacing';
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

/** Matches Web `POS_PAYMENT_TYPES` (`electronic_wallet`, `credit`, etc.) */
const METHOD_OPTIONS = [
  { label: 'كل طرق الدفع', value: '' },
  { label: 'نقدي', value: 'cash' },
  { label: 'بطاقة بنكية', value: 'card' },
  { label: 'آجل', value: 'credit' },
  { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
  { label: 'إنستا باي', value: 'instapay' },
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
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortKey, setSortKey] = useState('id:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [grandTotal, setGrandTotal] = useState<string>('0 ج.م');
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
      setGrandTotal(money(data?.grand_total ?? 0));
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

  const activeFilterCount = [
    phoneNumber.trim(),
    paymentMethod,
    fromDate,
    toDate,
    sortKey !== 'id:desc' ? sortKey : '',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setInvoiceNumber('');
    setPhoneNumber('');
    setPaymentMethod('');
    setFromDate('');
    setToDate('');
    setSortKey('id:desc');
  };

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
        <View style={styles.actions}>
          <AppButton
            title={
              activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'
            }
            size="sm"
            variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
            onPress={() => setFiltersOpen(true)}
          />
          {activeFilterCount > 0 || invoiceNumber.trim() ? (
            <AppButton title="مسح" size="sm" variant="outline" onPress={clearFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'المالية',
        title: 'سجل المدفوعات',
        subtitle: 'سجل قراءة موحد لتحصيلات المبيعات وطرق السداد',
        compact: true,
        stats: [{ label: 'إجمالي الفترة', value: grandTotal }],
      }}
    >
      <View style={styles.statWrap}>
        <MadarSurface>
          <MetricBlock label="الإجمالي الكلي للمدفوعات" value={grandTotal} level="A" tone="info" />
        </MadarSurface>
      </View>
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
        renderItem={({ item, index }) => {
          const row = item as PaymentLedgerRow & {
            sale_id?: number;
            invoice?: {
              id?: number;
              invoice_number?: string | null;
              client?: { name?: string | null; phone_number?: string | null } | null;
            } | null;
          };
          const invoice = row.invoice?.invoice_number ?? `#${row.id}`;
          const saleId = Number(row.sale_id ?? row.invoice?.id ?? 0);
          const clientName = row.invoice?.client?.name ?? row.client_name ?? 'عميل نقدي';
          const clientPhone = row.invoice?.client?.phone_number ?? row.client_phone ?? '';
          const method = row.payment_method ?? row.payment_type;
          return (
            <FinancialRow
              primary={invoice}
              secondary={[clientName, clientPhone || null].filter(Boolean).join(' · ')}
              meta={dateText(row.created_at)}
              amount={Number(row.amount ?? 0)}
              currency="ج.م"
              amountTone="positive"
              status={
                <AppBadge
                  label={methodLabel(method)}
                  tone={method === 'cash' ? 'success' : 'info'}
                />
              }
              showDivider={index < items.length - 1}
              onPress={
                saleId ? () => navigation.navigate('SaleDetail', { id: saleId, invoice }) : undefined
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
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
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
          <View style={styles.actions}>
            <AppButton
              title="مسح الفلاتر"
              variant="outline"
              style={{ flex: 1 }}
              onPress={clearFilters}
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
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  statWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
});

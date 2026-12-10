import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { paymentsAPI, type PaymentLedgerRow } from '@/api/payments';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppInput, AppSelect } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import { MadarSurface, MetricBlock } from '@/components/madar';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useColors } from '@/hooks/useColors';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';

function methodLabel(method?: string | null) {
  switch (method) {
    case 'cash': return 'نقدي';
    case 'card': return 'بطاقة';
    case 'instapay': return 'إنستا باي';
    case 'bank':
    case 'bank_transfer': return 'تحويل بنكي';
    case 'wallet':
    case 'electronic_wallet': return 'محفظة إلكترونية';
    case 'payment_gateway': return 'بوابة دفع';
    default: return method || 'غير محدد';
  }
}

const METHOD_OPTIONS = [
  { label: 'كل الطرق', value: '' },
  { label: 'نقدي', value: 'cash' },
  { label: 'بطاقة', value: 'card' },
  { label: 'محفظة إلكترونية', value: 'wallet' },
  { label: 'إنستا باي', value: 'instapay' },
  { label: 'تحويل بنكي', value: 'bank_transfer' },
  { label: 'بوابة دفع', value: 'payment_gateway' },
];

export function PaymentsLedgerScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [grandTotal, setGrandTotal] = useState<string>('0 ج.م');
  const [totalsError, setTotalsError] = useState<string | null>(null);

  const params = useMemo(() => ({
    limit: 20,
    filter: {
      invoice_number: invoiceNumber || null,
      phone_number: phoneNumber || null,
      payment_method: paymentMethod || null,
      start_date: fromDate || null,
      end_date: toDate || null,
    },
  }), [fromDate, invoiceNumber, paymentMethod, phoneNumber, toDate]);

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<PaymentLedgerRow & Record<string, unknown>>(
    paymentsAPI.getAll,
    params,
  );

  const loadTotals = useCallback(async () => {
    try {
      const response = await paymentsAPI.getSafeTotals({ start_date: fromDate || null, end_date: toDate || null });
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

  return (
    <AppScreen
      title="المدفوعات"
      subtitle="دفعات الفواتير مع فلاتر الويب الأساسية"
      scroll={false}
      onBack={navigation.goBack}
      headerRight={(
        <View style={styles.headerActions}>
          <Pressable onPress={() => setFiltersOpen(true)} accessibilityRole="button" accessibilityLabel="فلاتر">
            <MaterialIcons name="filter-list" size={24} color={c.text} />
          </Pressable>
          <Pressable onPress={() => void refreshAll()} accessibilityRole="button" accessibilityLabel="تحديث">
            <MaterialIcons name="refresh" size={24} color={c.accent} />
          </Pressable>
        </View>
      )}
    >
      <View style={styles.statWrap}>
        <MetricBlock label="الإجمالي" value={grandTotal} level="A" tone="info" />
      </View>
      {totalsError ? <AppErrorState message={totalsError} onRetry={() => void loadTotals()} /> : null}
      {loading && items.length === 0 ? <AppLoadingState variant="skeleton" skeletonRows={8} /> : null}
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={() => void refreshAll()}
        onEndReached={loadMore}
        emptyTitle="لا توجد مدفوعات"
        keyExtractor={(item, index) => `${String(item.id)}-${index}`}
        renderItem={({ item }) => {
          const row = item as PaymentLedgerRow & { sale_id?: number; invoice?: { id?: number; invoice_number?: string | null; client?: { name?: string | null; phone_number?: string | null } | null } | null };
          const invoice = row.invoice?.invoice_number ?? `Payment #${row.id}`;
          const saleId = Number(row.sale_id ?? row.invoice?.id ?? 0);
          const clientName = row.invoice?.client?.name ?? row.client_name ?? 'عميل نقدي';
          const clientPhone = row.invoice?.client?.phone_number ?? row.client_phone ?? '';
          const method = row.payment_method ?? row.payment_type;
          return (
            <Pressable
              disabled={!saleId}
              onPress={saleId ? () => navigation.navigate('SaleDetail', { id: saleId, invoice }) : undefined}
            >
              <MadarSurface style={styles.card}>
                <View style={styles.cardTop}>
                  <AppBadge label={methodLabel(method)} tone={method === 'cash' ? 'success' : 'info'} />
                  <AppText style={styles.invoice}>{invoice}</AppText>
                </View>
                <AppText style={styles.title}>{clientName}</AppText>
                <AppText style={styles.meta}>{clientPhone || 'بدون هاتف'} • {dateText(row.created_at)}</AppText>
                <AppText style={styles.amount}>{money(row.amount ?? 0)}</AppText>
              </MadarSurface>
            </Pressable>
          );
        }}
      />

      <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="تصفية المدفوعات">
        <View style={{ gap: spacing.md }}>
          <AppInput label="رقم الفاتورة" value={invoiceNumber} onChangeText={setInvoiceNumber} />
          <AppInput label="رقم الهاتف" value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad" />
          <AppSelect label="طريقة الدفع" value={paymentMethod} options={METHOD_OPTIONS} onChange={setPaymentMethod} />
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
          <View style={styles.actions}>
            <AppButton title="مسح" variant="outline" onPress={() => { setInvoiceNumber(''); setPhoneNumber(''); setPaymentMethod(''); setFromDate(''); setToDate(''); }} />
            <AppButton title="تطبيق" onPress={() => { setFiltersOpen(false); void refreshAll(); }} />
          </View>
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    headerActions: { ...flexRow, gap: spacing.md },
    statWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
    card: { gap: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.sm },
    cardTop: { ...flexRow, justifyContent: 'space-between', alignItems: 'center' },
    invoice: { color: c.textMuted, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.label },
    title: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body },
    meta: { ...textStart, color: c.textMuted, fontSize: typography.small },
    amount: { ...textStart, color: c.success, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body },
    actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  });
}

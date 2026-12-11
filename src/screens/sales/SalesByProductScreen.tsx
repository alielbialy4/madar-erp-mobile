import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { salesAPI } from '@/api/sales';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppInput, AppSelect } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { AppText } from '@/components/ui/AppText';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { asText, dateText, money, numberText } from '@/utils/format';
import { saleStatusBadgeTone, saleStatusLabel } from '@/utils/saleStatus';
import { normalizeApiError } from '@/utils/errors';
import { decideRefundClientUuidLifecycle } from '@/utils/refundClientUuidLifecycle';
import { createUuid } from '@/utils/uuid';

type SoldProductItem = {
  id: string;
  sale_id: number;
  product_id?: number | null;
  product_name: string;
  product_barcode: string;
  invoice_number: string;
  sale_date?: string;
  customer_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  status?: string;
};

const STATUS_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'معلق', value: 'pending' },
  { label: 'مسترد جزئياً', value: 'partially_refunded' },
  { label: 'مسترد كلياً', value: 'refunded' },
  { label: 'ملغي', value: 'cancelled' },
];

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'sale_date:desc' },
  { label: 'الأقدم أولاً', value: 'sale_date:asc' },
  { label: 'الأعلى إجمالياً', value: 'subtotal:desc' },
  { label: 'الأعلى كمية', value: 'quantity:desc' },
  { label: 'اسم المنتج (أ-ي)', value: 'product_name:asc' },
];

function numeric(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  return Number.isFinite(n) ? n : 0;
}

function normalizeSoldRow(raw: Record<string, unknown>, idx: number): SoldProductItem {
  const saleId = numeric(raw.sale_id);
  const quantity = numeric(raw.quantity);
  const unitPrice = numeric(raw.unit_price);
  return {
    id: `${String(raw.id ?? idx)}-${saleId}`,
    sale_id: saleId,
    product_id: raw.product_id != null ? numeric(raw.product_id) : null,
    product_name: asText(raw.product_name, 'منتج غير معروف'),
    product_barcode: asText(raw.product_barcode, '-'),
    invoice_number: asText(raw.invoice_number, saleId ? `#${saleId}` : '-'),
    sale_date: asText(raw.sale_date ?? raw.created_at, ''),
    customer_name: asText(raw.customer_name, 'عميل عابر'),
    quantity,
    unit_price: unitPrice,
    subtotal: numeric(raw.subtotal) || quantity * unitPrice,
    status: asText(raw.status, 'completed'),
  };
}

export function SalesByProductScreen({ navigation }: { navigation: any }) {
  const refundClientUuidRef = useRef<string | null>(null);
  const c = useColors();
  const toast = useToast();
  const { can } = usePermissions();
  const activeBranchId = useBranchStore((s) => s.activeBranch?.id);
  const viewMode = useBranchStore((s) => s.viewMode);
  const isGlobalView = viewMode === 'global' || !activeBranchId;
  const canVoid = !isGlobalView && can(['void_receipt', 'refund_to_original_account', 'access_admin_routes']);

  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortChoice, setSortChoice] = useState('sale_date:desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [refundTarget, setRefundTarget] = useState<SoldProductItem | null>(null);
  const [refunding, setRefunding] = useState(false);

  const debouncedQuery = useDebouncedValue(query);

  const listParams = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      per_page: 20,
      sort_by,
      sort_dir,
      ...(debouncedQuery.trim() ? { search: debouncedQuery.trim() } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
    };
  }, [debouncedQuery, fromDate, sortChoice, statusFilter, toDate]);

  const { items: rawItems, loading, refreshing, error, refresh, loadMore } =
    useListResource<Record<string, unknown>>(salesAPI.soldItems, listParams);

  const rows = useMemo(() => rawItems.map((item, idx) => normalizeSoldRow(item, idx)), [rawItems]);
  const activeFilterCount = useMemo(
    () => [fromDate, toDate, statusFilter, sortChoice !== 'sale_date:desc' ? sortChoice : ''].filter(Boolean).length,
    [fromDate, sortChoice, statusFilter, toDate],
  );

  const openSale = useCallback((row: SoldProductItem) => {
    if (navigation.getParent?.()) {
      navigation.getParent().navigate('SalesTab', {
        screen: 'SaleDetail',
        params: { id: row.sale_id, invoice: row.invoice_number },
      });
      return;
    }
    navigation.navigate('SaleDetail', { id: row.sale_id, invoice: row.invoice_number });
  }, [navigation]);

  const confirmRefund = useCallback(async () => {
    if (!refundTarget) return;
    setRefunding(true);
    try {
      if (!refundClientUuidRef.current) refundClientUuidRef.current = createUuid();
      await salesAPI.refund(refundTarget.sale_id, { client_uuid: refundClientUuidRef.current });
      refundClientUuidRef.current = null;
      setRefundTarget(null);
      toast.success('تم استرداد الفاتورة بنجاح');
      await refresh();
    } catch (err) {
      const normalized = normalizeApiError(err);
      const decision = decideRefundClientUuidLifecycle({
        status: normalized.status,
        code: normalized.code,
      });
      if (decision.action === 'clear') {
        refundClientUuidRef.current = null;
      }
      toast.error(normalized.message);
    } finally {
      setRefunding(false);
    }
  }, [refresh, refundTarget, toast]);

  const clearFilters = () => {
    setQuery('');
    setFromDate('');
    setToDate('');
    setStatusFilter('');
    setSortChoice('sale_date:desc');
  };

  const styles = useMemo(() => createStyles(c), [c]);

  return (
    <AppScreen
      title="مبيعات المنتجات"
      subtitle="أسطر المنتجات المباعة مع بحث وتصفية بالتاريخ والحالة"
      scroll={false}
      onBack={navigation.goBack}
      headerRight={(
        <View style={styles.headerActions}>
          <AppButton
            title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
            size="sm"
            variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
            onPress={() => setFilterOpen(true)}
          />
          <Pressable onPress={() => void refresh()} accessibilityRole="button" accessibilityLabel="تحديث">
            <MaterialIcons name="refresh" size={24} color={c.accent} />
          </Pressable>
        </View>
      )}
    >
      <View style={styles.searchWrap}>
        <AppInput value={query} onChangeText={setQuery} placeholder="بحث باسم المنتج أو الباركود أو الفاتورة..." />
      </View>
      <ResourceList
        data={rows}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد منتجات مباعة"
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable onPress={() => openSale(item)}>
            <MadarSurface style={styles.card}>
              <View style={styles.cardTop}>
                <AppBadge label={saleStatusLabel(item.status)} tone={saleStatusBadgeTone(item.status)} />
                <AppText style={styles.invoiceText}>{item.invoice_number}</AppText>
              </View>
              <AppText style={styles.title}>{item.product_name}</AppText>
              <AppText style={styles.meta}>
                {item.product_barcode !== '-' ? `${item.product_barcode} • ` : ''}
                {item.customer_name} • {dateText(item.sale_date)}
              </AppText>
              <View style={styles.metrics}>
                <AppText style={styles.metric}>الكمية: {numberText(item.quantity)}</AppText>
                <AppText style={styles.metric}>السعر: {money(item.unit_price)}</AppText>
                <AppText style={styles.metricStrong}>الإجمالي: {money(item.subtotal)}</AppText>
              </View>
              <View style={styles.actions}>
                <AppButton title="فتح الفاتورة" size="sm" variant="secondary" onPress={() => openSale(item)} />
                {canVoid && (item.status === 'completed' || item.status === 'partially_refunded') ? (
                  <AppButton
                    title="مرتجع كامل"
                    size="sm"
                    variant="danger"
                    onPress={() => {
                      refundClientUuidRef.current = null;
                      setRefundTarget(item);
                    }}
                  />
                ) : null}
              </View>
            </MadarSurface>
          </Pressable>
        )}
      />

      <AppBottomSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="تصفية مبيعات المنتجات">
        <View style={{ gap: spacing.md }}>
          <AppSelect label="الحالة" value={statusFilter} options={STATUS_OPTIONS} onChange={setStatusFilter} />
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
          <View style={styles.actions}>
            <AppButton title="مسح الفلاتر" variant="outline" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق" onPress={() => setFilterOpen(false)} style={{ flex: 1 }} />
          </View>
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={Boolean(refundTarget)}
        title="تأكيد المرتجع"
        message={`سيتم تنفيذ مرتجع كامل للفاتورة ${refundTarget?.invoice_number ?? ''}. هذه عملية مالية ولا يمكن اعتبارها مراجعة فقط.`}
        confirmLabel="تنفيذ المرتجع"
        loading={refunding}
        onConfirm={() => void confirmRefund()}
        onCancel={() => setRefundTarget(null)}
      />
    </AppScreen>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    headerActions: { ...flexRow, gap: spacing.md },
    searchWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
    card: { gap: spacing.sm },
    cardTop: { ...flexRow, justifyContent: 'space-between', alignItems: 'center' },
    invoiceText: { color: c.textMuted, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.label },
    title: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body },
    meta: { ...textStart, color: c.textMuted, fontSize: typography.small },
    metrics: { gap: 4 },
    metric: { ...textStart, color: c.textMuted, fontSize: typography.small },
    metricStrong: { ...textStart, color: c.success, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small },
    actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  });
}

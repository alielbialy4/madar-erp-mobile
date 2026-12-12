import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { salesAPI } from '@/api/sales';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppSelect } from '@/components/ui';
import { FinancialValue, MadarSurface } from '@/components/madar';
import { AppText } from '@/components/ui/AppText';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { radius, spacing } from '@/constants/spacing';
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
  const { width } = useWindowDimensions();
  const isTwoCol = width >= 960;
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

  const heroStats = useMemo(() => {
    let totalQty = 0;
    let totalAmount = 0;
    for (const row of rows) {
      totalQty += row.quantity;
      totalAmount += row.subtotal;
    }
    return [
      { label: 'عدد الأسطر', value: rows.length },
      { label: 'إجمالي الكميات', value: numberText(totalQty), tone: 'default' as const },
      { label: 'إجمالي المبيعات', value: money(totalAmount), tone: 'success' as const },
    ];
  }, [rows]);

  const styles = useMemo(() => createStyles(c), [c]);

  return (
    <ListScreenLayout
      title="مبيعات المنتجات"
      subtitle="أسطر المنتجات المباعة مع بحث وتصفية بالتاريخ والحالة"
      noHeader
      commandsInlineOnPhone
      onBack={navigation.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم المنتج أو الباركود أو الفاتورة..."
      filters={
        <View style={styles.filterBar}>
          {[
            { label: 'الكل', value: '' },
            { label: 'مكتمل', value: 'completed' },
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
            title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
            size="sm"
            variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
            leftIcon="tune"
            onPress={() => setFilterOpen(true)}
          />
          {activeFilterCount > 0 ? (
            <AppButton title="مسح" size="sm" variant="ghost" onPress={clearFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'تحليل المبيعات',
        title: 'مبيعات المنتجات',
        subtitle: 'أسطر الأصناف المباعة عبر الفواتير مع الانتقال الفوري للفاتورة الأصلية',
        stats: heroStats,
        compact: true,
      }}
    >
      <ResourceList
        key={isTwoCol ? 'cols-2' : 'cols-1'}
        numColumns={isTwoCol ? 2 : 1}
        columnWrapperStyle={isTwoCol ? { gap: spacing.md } : undefined}
        itemGap={spacing.sm}
        data={rows}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد منتجات مباعة"
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable onPress={() => openSale(item)} style={isTwoCol ? { flex: 1 } : undefined}>
            <MadarSurface style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.productHead}>
                  <View style={styles.iconWell}>
                    <AppIcon name="inventory-2" size={18} color={c.accent} weight="duotone" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <AppText style={styles.title} numberOfLines={1}>
                      {item.product_name}
                    </AppText>
                    <AppText style={styles.meta} numberOfLines={1}>
                      {item.product_barcode !== '-' ? `\u2066${item.product_barcode}\u2069 · ` : ''}
                      {item.customer_name} · {dateText(item.sale_date)}
                    </AppText>
                  </View>
                </View>
                <AppBadge label={saleStatusLabel(item.status)} tone={saleStatusBadgeTone(item.status)} dot />
              </View>

              <View style={styles.metricsStrip}>
                <View style={styles.metricCell}>
                  <AppText style={styles.metricLabel}>الكمية</AppText>
                  <AppText numeric style={styles.metricVal}>{numberText(item.quantity)}</AppText>
                </View>
                <View style={styles.metricCell}>
                  <AppText style={styles.metricLabel}>سعر الوحدة</AppText>
                  <FinancialValue amount={item.unit_price} currency="ج.م" level="inline" />
                </View>
                <View style={[styles.metricCell, { alignItems: 'flex-end' }]}>
                  <AppText style={styles.metricLabel}>الإجمالي</AppText>
                  <FinancialValue amount={item.subtotal} currency="ج.م" level="inline" tone="positive" />
                </View>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.invoicePill}>
                  <AppIcon name="receipt" size={13} color={c.textMuted} />
                  <AppText style={styles.invoiceText} numberOfLines={1}>
                    {`\u2066${item.invoice_number}\u2069`}
                  </AppText>
                </View>
                <View style={styles.actions}>
                  <AppButton title="فتح الفاتورة" size="sm" variant="secondary" onPress={() => openSale(item)} />
                  {canVoid && (item.status === 'completed' || item.status === 'partially_refunded') ? (
                    <AppButton
                      title="مرتجع كامل"
                      size="sm"
                      variant="dangerGhost"
                      onPress={() => {
                        refundClientUuidRef.current = null;
                        setRefundTarget(item);
                      }}
                    />
                  ) : null}
                </View>
              </View>
            </MadarSurface>
          </Pressable>
        )}
      />

      <AppBottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="تصفية مبيعات المنتجات"
        footer={
          <View style={styles.actions}>
            <AppButton title="مسح الفلاتر" variant="secondary" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق الفلاتر" onPress={() => setFilterOpen(false)} style={{ flex: 2 }} />
          </View>
        }
      >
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
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={Boolean(refundTarget)}
        title="تأكيد المرتجع"
        message={`سيتم تنفيذ مرتجع كامل للفاتورة \u2066${refundTarget?.invoice_number ?? ''}\u2069. هذه عملية مالية ولا يمكن اعتبارها مراجعة فقط.`}
        confirmLabel="تنفيذ المرتجع"
        loading={refunding}
        onConfirm={() => void confirmRefund()}
        onCancel={() => setRefundTarget(null)}
      />
    </ListScreenLayout>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    filterBar: { ...flexRow, alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
    card: { gap: spacing.sm, flex: 1 },
    cardTop: { ...flexRow, justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
    productHead: { ...flexRow, alignItems: 'center', gap: spacing.sm, flex: 1, minWidth: 0 },
    iconWell: {
      width: 38,
      height: 38,
      borderRadius: radius.md,
      backgroundColor: c.primarySoftMuted,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    invoicePill: {
      ...flexRow,
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      maxWidth: '52%',
    },
    invoiceText: { color: c.textMuted, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.tiny },
    title: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body },
    meta: { ...textStart, color: c.textMuted, fontSize: typography.tiny },
    metricsStrip: {
      ...flexRow,
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: c.surfaceMuted,
    },
    metricCell: { flex: 1, gap: 2 },
    metricLabel: { ...textStart, color: c.textCaption, fontSize: typography.tiny, fontFamily: fonts.medium },
    metricVal: { ...textStart, color: c.text, fontSize: typography.body, fontFamily: fonts.bold },
    cardFooter: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
  });
}

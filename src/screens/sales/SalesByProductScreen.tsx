import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { salesAPI } from '@/api/sales';
import type { SoldSaleItemRow } from '@/api/pos';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppInput } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { AppText } from '@/components/ui/AppText';
import { AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useFocusReload } from '@/hooks/useFocusReload';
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
  product_id?: number;
  product_name: string;
  product_barcode: string;
  invoice_number: string;
  sale_date?: string;
  branch_id?: string | null;
  branch_name?: string | null;
  customer_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  status?: string;
};

type SortKey = 'sale_date' | 'quantity' | 'subtotal';

const PER_PAGE = 30;

function numeric(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  return Number.isFinite(n) ? n : 0;
}

function mapSoldItemRow(raw: SoldSaleItemRow): SoldProductItem {
  return {
    id: `${raw.sale_id}-${raw.id}`,
    sale_id: raw.sale_id,
    product_id: raw.product_id ?? undefined,
    product_name: asText(raw.product_name, 'منتج غير معروف'),
    product_barcode: asText(raw.product_barcode, '-'),
    invoice_number: asText(raw.invoice_number, `#${raw.sale_id}`),
    sale_date: asText(raw.sale_date, ''),
    branch_id: raw.branch_id ?? null,
    branch_name: raw.branch_name ?? null,
    customer_name: asText(raw.customer_name, 'عميل عابر'),
    quantity: numeric(raw.quantity),
    unit_price: numeric(raw.unit_price),
    subtotal: numeric(raw.subtotal) || numeric(raw.quantity) * numeric(raw.unit_price),
    status: asText(raw.status, 'completed'),
  };
}

export function SalesByProductScreen({ navigation }: { navigation: any }) {
  const refundClientUuidRef = useRef<string | null>(null);
  const c = useColors();
  const toast = useToast();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const switchBranch = useBranchStore((s) => s.switchBranch);
  const isGlobalView = !activeBranch?.id || viewMode === 'global';

  const [rows, setRows] = useState<SoldProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'completed' | 'partially_refunded' | 'refunded'>('');
  const [sortBy, setSortBy] = useState<SortKey>('sale_date');
  const [filterOpen, setFilterOpen] = useState(false);
  const [refundTarget, setRefundTarget] = useState<SoldProductItem | null>(null);
  const [refunding, setRefunding] = useState(false);

  const fetchPage = useCallback(async (targetPage: number, mode: 'initial' | 'refresh' | 'append' = 'initial') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'append') setLoadingMore(true);
    try {
      const params: Record<string, unknown> = {
        page: targetPage,
        per_page: PER_PAGE,
        sort_by: sortBy,
        sort_dir: 'desc',
      };
      if (debouncedQuery.trim()) params.search = debouncedQuery.trim();
      if (fromDate) params.from_date = fromDate;
      if (toDate) params.to_date = toDate;
      if (statusFilter) params.status = statusFilter;

      const response = await salesAPI.soldItems(params);
      const data = Array.isArray(response.data) ? response.data.map(mapSoldItemRow) : [];
      const pagination = (response as unknown as { pagination?: { total?: number; last_page?: number; current_page?: number } }).pagination;

      setRows((prev) => (mode === 'append' ? [...prev, ...data] : data));
      setPage(Number(pagination?.current_page ?? targetPage));
      setLastPage(Math.max(1, Number(pagination?.last_page ?? 1)));
      setTotalCount(Number(pagination?.total ?? data.length));
      setError(null);
    } catch (err) {
      if (mode !== 'append') setRows([]);
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [activeBranch?.id, viewMode, debouncedQuery, fromDate, toDate, statusFilter, sortBy]);

  useEffect(() => {
    void fetchPage(1, 'initial');
  }, [fetchPage]);

  useFocusReload(() => fetchPage(1, 'refresh'), ['sales']);

  const loadMore = useCallback(() => {
    if (loading || refreshing || loadingMore || page >= lastPage) return;
    void fetchPage(page + 1, 'append');
  }, [fetchPage, lastPage, loading, loadingMore, page, refreshing]);

  const openSale = useCallback(async (row: SoldProductItem) => {
    if (isGlobalView) {
      if (!row.branch_id) {
        toast.show('اختر فرعاً لعرض تفاصيل الفاتورة', 'info');
        return;
      }
      try {
        await switchBranch(row.branch_id);
      } catch (err) {
        toast.error(normalizeApiError(err).message);
        return;
      }
    }
    navigation.getParent?.()?.navigate('SalesTab', {
      screen: 'SaleDetail',
      params: { id: row.sale_id, invoice: row.invoice_number },
    });
  }, [isGlobalView, navigation, switchBranch, toast]);

  const confirmRefund = useCallback(async () => {
    if (!refundTarget) return;
    setRefunding(true);
    try {
      if (!refundClientUuidRef.current) refundClientUuidRef.current = createUuid();
      await salesAPI.refund(refundTarget.sale_id, { client_uuid: refundClientUuidRef.current });
      refundClientUuidRef.current = null;
      setRefundTarget(null);
      await fetchPage(1, 'refresh');
    } catch (err) {
      const normalized = normalizeApiError(err);
      const decision = decideRefundClientUuidLifecycle({
        status: normalized.status,
        code: normalized.code,
      });
      if (decision.action === 'clear') {
        refundClientUuidRef.current = null;
      }
      setError(normalized.message);
    } finally {
      setRefunding(false);
    }
  }, [fetchPage, refundTarget]);

  const styles = useMemo(() => createStyles(c), [c]);
  const summaryStats = useMemo(() => {
    let totalQty = 0;
    let totalAmount = 0;
    for (const row of rows) {
      totalQty += row.quantity;
      totalAmount += row.subtotal;
    }
    return { totalQty, totalAmount };
  }, [rows]);

  return (
    <AppScreen
      title="مبيعات المنتجات"
      subtitle={isGlobalView ? 'عرض مجمّع لأسطر المنتجات المباعة عبر الفروع المصرح بها' : 'أسطر المنتجات المباعة مع بحث وتصفية وترتيب'}
      scroll={false}
      onBack={navigation.goBack}
      headerRight={(
        <View style={styles.headerActions}>
          <Pressable onPress={() => setFilterOpen(true)} accessibilityRole="button" accessibilityLabel="فلاتر">
            <MaterialIcons name="filter-list" size={24} color={c.text} />
          </Pressable>
          <Pressable onPress={() => void fetchPage(1, 'refresh')} accessibilityRole="button" accessibilityLabel="تحديث">
            <MaterialIcons name="refresh" size={24} color={c.accent} />
          </Pressable>
        </View>
      )}
    >
      <View style={styles.searchWrap}>
        <AppInput value={query} onChangeText={setQuery} placeholder="بحث باسم المنتج أو الباركود أو الفاتورة..." />
        <View style={styles.controlsRow}>
          <View style={styles.sortChips}>
            {([
              { key: 'sale_date', label: 'الأحدث' },
              { key: 'quantity', label: 'الأعلى كمية' },
              { key: 'subtotal', label: 'الأعلى إجمالي' },
            ] as const).map((opt) => (
              <AppButton
                key={opt.key}
                title={opt.label}
                size="sm"
                variant={sortBy === opt.key ? 'primary' : 'outline'}
                onPress={() => setSortBy(opt.key)}
              />
            ))}
          </View>
          <AppText style={styles.summaryMeta}>
            {numberText(totalCount)} سطر • الكمية: {numberText(summaryStats.totalQty)} • {money(summaryStats.totalAmount)}
          </AppText>
        </View>
      </View>
      {loading && rows.length === 0 ? <AppLoadingState variant="skeleton" skeletonRows={8} /> : null}
      {error && rows.length === 0 ? <AppErrorState message={error} onRetry={() => void fetchPage(1, 'initial')} /> : null}
      {!loading || rows.length > 0 ? (
        <ResourceList
          data={rows}
          refreshing={refreshing}
          onRefresh={() => void fetchPage(1, 'refresh')}
          onEndReached={loadMore}
          emptyTitle="لا توجد منتجات مباعة"
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <Pressable onPress={() => void openSale(item)}>
              <MadarSurface style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.badgesRow}>
                    <AppBadge label={saleStatusLabel(item.status)} tone={saleStatusBadgeTone(item.status)} />
                    {isGlobalView && item.branch_name ? <AppBadge label={item.branch_name} tone="info" /> : null}
                  </View>
                  <AppText style={styles.invoiceText}>{item.invoice_number}</AppText>
                </View>
                <AppText style={styles.title}>{item.product_name}</AppText>
                <AppText style={styles.meta}>{item.customer_name} • {dateText(item.sale_date)}</AppText>
                <View style={styles.metrics}>
                  <AppText style={styles.metric}>الكمية: {numberText(item.quantity)}</AppText>
                  <AppText style={styles.metric}>السعر: {money(item.unit_price)}</AppText>
                  <AppText style={styles.metricStrong}>الإجمالي: {money(item.subtotal)}</AppText>
                </View>
                <View style={styles.actions}>
                  <AppButton title="فتح الفاتورة" size="sm" variant="secondary" onPress={() => void openSale(item)} />
                  {item.status === 'completed' || item.status === 'partially_refunded' ? (
                    <AppButton
                      title="مرتجع كامل"
                      size="sm"
                      variant="danger"
                      disabled={isGlobalView}
                      onPress={() => {
                        if (isGlobalView) {
                          toast.show('اختر فرعاً لتنفيذ المرتجع', 'info');
                          return;
                        }
                        setRefundTarget(item);
                      }}
                    />
                  ) : null}
                </View>
                {isGlobalView && (item.status === 'completed' || item.status === 'partially_refunded') ? (
                  <AppText style={styles.branchHint}>اختر فرعاً من الأعلى لتنفيذ المرتجع مباشرة</AppText>
                ) : null}
              </MadarSurface>
            </Pressable>
          )}
        />
      ) : null}
      {error && rows.length > 0 ? <AppErrorState message={error} onRetry={() => void fetchPage(1, 'refresh')} /> : null}

      <AppBottomSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="تصفية مبيعات المنتجات">
        <View style={{ gap: spacing.md }}>
          <View style={styles.sortChips}>
            {([
              { key: '', label: 'الكل' },
              { key: 'completed', label: 'مكتملة' },
              { key: 'partially_refunded', label: 'مرجعة جزئياً' },
              { key: 'refunded', label: 'مرجعة' },
            ] as const).map((opt) => (
              <AppButton
                key={opt.key || 'all'}
                title={opt.label}
                size="sm"
                variant={statusFilter === opt.key ? 'primary' : 'outline'}
                onPress={() => setStatusFilter(opt.key)}
              />
            ))}
          </View>
          <AppDateRangePicker
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
          />
          <View style={styles.actions}>
            <AppButton
              title="مسح"
              variant="outline"
              onPress={() => {
                setFromDate('');
                setToDate('');
                setStatusFilter('');
              }}
            />
            <AppButton title="تطبيق" onPress={() => { setFilterOpen(false); void fetchPage(1, 'refresh'); }} />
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
    searchWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.xs },
    controlsRow: { gap: spacing.xs },
    sortChips: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
    summaryMeta: { ...textStart, color: c.textMuted, fontSize: typography.small },
    card: { gap: spacing.sm },
    cardTop: { ...flexRow, justifyContent: 'space-between', alignItems: 'center' },
    badgesRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
    invoiceText: { color: c.textMuted, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.label },
    title: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body },
    meta: { ...textStart, color: c.textMuted, fontSize: typography.small },
    metrics: { gap: 4 },
    metric: { ...textStart, color: c.textMuted, fontSize: typography.small },
    metricStrong: { ...textStart, color: c.success, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small },
    branchHint: { ...textStart, color: c.textMuted, fontSize: typography.label },
    actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  });
}

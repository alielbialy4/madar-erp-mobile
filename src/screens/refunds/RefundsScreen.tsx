import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { refundsAPI } from '@/api/refunds';
import { salesAPI } from '@/api/sales';
import { customersAPI } from '@/api/customers';
import { shiftsAPI } from '@/api/shifts';
import { AppBottomSheet, HeroActionChip, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DocumentHeader, FinancialRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { extractArray } from '@/utils/data';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { printSaleReceiptLocal } from '@/services/pos/posReceiptPrint';
import { normalizeApiError } from '@/utils/errors';
import { statusTone } from '@/utils/statusTone';
import { paymentTypeLabel } from '@/utils/paymentLabels';
import { dateText, money, numberText } from '@/utils/format';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type RefundRecord = Record<string, unknown> & {
  id?: number;
  sale_id?: number;
  refund_number?: string | null;
  invoice_number?: string | null;
  status?: string | null;
  reason?: string | null;
  notes?: string | null;
  amount?: number | string | null;
  total?: number | string | null;
  created_at?: string | null;
  sale?: { id?: number; invoice_number?: string | null; customer?: { name?: string | null } | null } | null;
  user?: { name?: string | null } | null;
  items?: { id?: number; quantity?: number | string; subtotal?: number | string; sale_item?: { product?: { name?: string | null } | null; unit_price?: number | string } | null }[];
  payment_lines?: { id?: number; amount?: number | string; payment_method?: string | null; financial_account?: { name?: string | null } | null }[];
};

const STATUS_OPTS = [
  { label: 'كل الحالات', value: '' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'قيد الانتظار', value: 'pending' },
  { label: 'ملغي', value: 'cancelled' },
];

const SORT_OPTS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الأقدم أولاً', value: 'created_at:asc' },
  { label: 'الأعلى مبلغاً', value: 'total:desc' },
  { label: 'الأقل مبلغاً', value: 'total:asc' },
];

function refundStatusLabel(status?: string | null): string {
  if (status === 'cancelled') return 'ملغي';
  if (status === 'completed') return 'مكتمل';
  if (status === 'pending') return 'قيد الانتظار';
  return status || 'مسجل';
}

function saleAllowsRefund(status?: string | null): boolean {
  return status === 'completed' || status === 'partially_refunded';
}

export function RefundsScreen({
  navigation,
  route,
}: {
  navigation?: { navigate: (screen: string, params?: object) => void; goBack?: () => void };
  route?: { params?: { sale_id?: number } };
}) {
  const c = useColors();
  const toast = useToast();
  const { can } = usePermissions();
  const activeBranchId = useBranchStore((s) => s.activeBranch?.id);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global' || !activeBranchId;
  const [globalBranchId, setGlobalBranchId] = useState<string>(
    activeBranchId ? String(activeBranchId) : branches[0]?.id ? String(branches[0].id) : '',
  );
  const branchId = activeBranchId ?? (globalBranchId || undefined);
  const canVoid = can(['void_receipt', 'refund_to_original_account', 'access_admin_routes']);

  useEffect(() => {
    if (!activeBranchId && !globalBranchId && branches[0]?.id) {
      setGlobalBranchId(String(branches[0].id));
    }
  }, [activeBranchId, branches, globalBranchId]);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [userId, setUserId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [productId, setProductId] = useState('');
  const [saleIdFilter, setSaleIdFilter] = useState<number | null>(
    route?.params?.sale_id ? Number(route.params.sale_id) : null,
  );
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [customerOpts, setCustomerOpts] = useState<{ label: string; value: string }[]>([
    { label: 'كل العملاء', value: '' },
  ]);
  const [userOpts, setUserOpts] = useState<{ label: string; value: string }[]>([
    { label: 'كل الكاشيرية', value: '' },
  ]);
  const [shiftOpts, setShiftOpts] = useState<{ label: string; value: string }[]>([
    { label: 'كل الورديات', value: '' },
  ]);

  const [createOpen, setCreateOpen] = useState(false);
  const [saleSearch, setSaleSearch] = useState('');
  const [saleFromDate, setSaleFromDate] = useState('');
  const [saleToDate, setSaleToDate] = useState('');
  const [salesLoading, setSalesLoading] = useState(false);
  const [recentSales, setRecentSales] = useState<Record<string, unknown>[]>([]);

  const [selectedRefund, setSelectedRefund] = useState<RefundRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RefundRecord | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [printing, setPrinting] = useState(false);

  const debounced = useDebouncedValue(query);
  const debouncedSaleSearch = useDebouncedValue(saleSearch);

  useEffect(() => {
    customersAPI
      .getAll({ per_page: 100 })
      .then((res) => {
        const rows = extractArray<{ id: number; name: string }>(res);
        setCustomerOpts([
          { label: 'كل العملاء', value: '' },
          ...rows.map((row) => ({ label: row.name, value: String(row.id) })),
        ]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    shiftsAPI
      .filterUsers(branchId ? { branch_id: branchId } : undefined)
      .then((res) => {
        const rows = extractArray<{ id: number; name: string }>(res);
        setUserOpts([
          { label: 'كل الكاشيرية', value: '' },
          ...rows.map((row) => ({ label: row.name, value: String(row.id) })),
        ]);
      })
      .catch(() => {});

    shiftsAPI
      .list({ per_page: 50, ...(branchId ? { branch_id: branchId } : {}) })
      .then((res) => {
        const rows = extractArray<Record<string, unknown>>(res);
        setShiftOpts([
          { label: 'كل الورديات', value: '' },
          ...rows.map((row) => {
            const id = String(row.id ?? '');
            const user = (row.user as { name?: string } | undefined)?.name ?? '';
            const opened = row.opened_at ? dateText(String(row.opened_at)) : '';
            return {
              label: [id ? `\u2066#${id.slice(0, 8)}\u2069` : 'وردية', user, opened].filter(Boolean).join(' · '),
              value: id,
            };
          }),
        ]);
      })
      .catch(() => {});
  }, [branchId]);

  useEffect(() => {
    if (!createOpen) return;
    let alive = true;
    setSalesLoading(true);
    salesAPI
      .getAll({
        per_page: 25,
        ...(debouncedSaleSearch.trim() ? { search: debouncedSaleSearch.trim() } : {}),
        ...(saleFromDate ? { from_date: saleFromDate } : {}),
        ...(saleToDate ? { to_date: saleToDate } : {}),
      })
      .then((res) => {
        if (!alive) return;
        setRecentSales(extractArray<Record<string, unknown>>(res));
      })
      .catch(() => {
        if (alive) setRecentSales([]);
      })
      .finally(() => {
        if (alive) setSalesLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [createOpen, debouncedSaleSearch, saleFromDate, saleToDate]);

  const params = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      ...(isGlobalView && branchId ? { branch_id: branchId } : {}),
      ...(debounced ? { search: debounced } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
      ...(customerId ? { customer_id: customerId } : {}),
      ...(userId ? { user_id: userId } : {}),
      ...(shiftId ? { shift_id: shiftId } : {}),
      ...(productId.trim() ? { product_id: productId.trim() } : {}),
      ...(saleIdFilter ? { sale_id: saleIdFilter } : {}),
      sort_by,
      sort_dir,
      per_page: 20,
    };
  }, [branchId, customerId, debounced, fromDate, isGlobalView, productId, saleIdFilter, shiftId, sortChoice, statusFilter, toDate, userId]);

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<RefundRecord>(
    refundsAPI.getAll,
    params,
  );
  useFocusRefresh(refresh);

  const activeFilters = [
    statusFilter,
    fromDate,
    toDate,
    customerId,
    userId,
    shiftId,
    productId.trim(),
    saleIdFilter ? String(saleIdFilter) : '',
    sortChoice !== 'created_at:desc' ? sortChoice : '',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('');
    setSortChoice('created_at:desc');
    setFromDate('');
    setToDate('');
    setCustomerId('');
    setUserId('');
    setShiftId('');
    setProductId('');
    setSaleIdFilter(null);
  };

  const handlePrint = async (refund: RefundRecord) => {
    const saleId = Number(refund.sale_id ?? refund.sale?.id ?? 0);
    if (!saleId || !branchId) {
      toast.error('تأكد من اختيار فرع ووجود فاتورة مرتبطة قبل الطباعة.');
      return;
    }
    setPrinting(true);
    try {
      const result = await printSaleReceiptLocal(saleId, branchId, {
        isReprint: true,
        documentTitle: 'مستند مرتجع',
        asRefund: true,
        mode: 'return',
        refundId: Number(refund.id),
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setPrinting(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget?.id) return;
    setCancelling(true);
    try {
      await refundsAPI.cancel(Number(cancelTarget.id), branchId ?? null);
      toast.success('تم إلغاء المرتجع بنجاح');
      setCancelTarget(null);
      setSelectedRefund(null);
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setCancelling(false);
    }
  };

  const detailInvoice =
    selectedRefund?.sale?.invoice_number ??
    selectedRefund?.invoice_number ??
    (selectedRefund?.sale_id ? `#${selectedRefund.sale_id}` : '—');
  const detailSaleId = Number(selectedRefund?.sale_id ?? selectedRefund?.sale?.id ?? 0);

  const heroStats = useMemo(() => {
    let completed = 0;
    let totalRefunded = 0;
    for (const r of items) {
      if (r.status === 'completed') {
        completed += 1;
        totalRefunded += Number(r.total ?? r.amount ?? 0);
      }
    }
    return [
      { label: 'إجمالي المرتجعات', value: items.length },
      { label: 'مكتملة', value: completed, tone: 'success' as const },
      { label: 'إجمالي المسترد', value: money(totalRefunded), tone: 'danger' as const },
    ];
  }, [items]);

  return (
    <ListScreenLayout
      title="مرتجعات المبيعات"
      subtitle={saleIdFilter ? `مصفى للفاتورة \u2066#${saleIdFilter}\u2069` : 'مستندات الاسترداد ومتابعتها'}
      noHeader
      commandsInlineOnPhone
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم المرتجع أو الفاتورة..."
      onBack={navigation?.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={styles.rowGap}>
          {isGlobalView && branches.length > 0 ? (
            <View style={{ minWidth: 160 }}>
              <AppSelect
                value={globalBranchId}
                options={branches.map((b) => ({ label: b.name, value: String(b.id) }))}
                onChange={(v) => setGlobalBranchId(v || (branches[0]?.id ? String(branches[0].id) : ''))}
              />
            </View>
          ) : null}
          {[
            { label: 'الكل', value: '' },
            { label: 'مكتمل', value: 'completed' },
            { label: 'ملغي', value: 'cancelled' },
          ].map((pill) => (
            <AppChip
              key={pill.value || 'all'}
              label={pill.label}
              active={statusFilter === pill.value}
              onPress={() => setStatusFilter(pill.value)}
            />
          ))}
          <AppButton
            title={activeFilters > 0 ? `الفلاتر (${numberText(activeFilters)})` : 'الفلاتر'}
            size="sm"
            leftIcon="tune"
            variant={activeFilters > 0 ? 'primary' : 'secondary'}
            onPress={() => setFiltersOpen(true)}
          />
          {activeFilters > 0 ? (
            <AppButton title="مسح" size="sm" variant="ghost" onPress={clearFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'المبيعات والمرتجعات',
        title: 'مرتجعات المبيعات',
        subtitle: saleIdFilter ? `مصفى للفاتورة \u2066#${saleIdFilter}\u2069` : 'مستندات الاسترداد الجزئي والكامل ومتابعتها',
        compact: true,
        stats: heroStats,
        actions: canVoid ? (
          <HeroActionChip
            label="إنشاء مرتجع"
            icon="add"
            variant="primary"
            onPress={() => {
              setSaleSearch('');
              setSaleFromDate('');
              setSaleToDate('');
              setCreateOpen(true);
            }}
          />
        ) : undefined,
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد مرتجعات"
        keyExtractor={(item, index) => `refund-${String(item.id ?? index)}-${index}`}
        renderItem={({ item, index }) => {
          const rawCode = String(item.refund_number ?? item.sale?.invoice_number ?? item.invoice_number ?? '');
          const title = rawCode ? `\u2066${rawCode}\u2069` : `مرتجع \u2066#${item.id}\u2069`;
          const invoiceRef = item.sale?.invoice_number ?? item.invoice_number;
          const secondary = [invoiceRef ? `فاتورة \u2066${invoiceRef}\u2069` : null, dateText(String(item.created_at ?? ''))]
            .filter(Boolean)
            .join(' · ');
          const tone = statusTone(item.status);
          const badge = (
            <AppBadge label={refundStatusLabel(item.status)} tone={tone} dot />
          );
          return (
            <FinancialRow
              leading={
                <View
                  style={[
                    styles.iconWell,
                    { backgroundColor: item.status === 'cancelled' ? c.surfaceMuted : c.softDanger },
                  ]}
                >
                  <AppIcon
                    name="assignment-return"
                    size={18}
                    color={item.status === 'cancelled' ? c.textMuted : c.danger}
                    weight="duotone"
                  />
                </View>
              }
              primary={title}
              primaryNumberOfLines={1}
              secondary={secondary}
              meta={String(item.reason ?? 'بدون سبب مسجل')}
              amount={Number(item.total ?? item.amount ?? 0)}
              currency="ج.م"
              amountTone={item.status === 'cancelled' ? 'muted' : 'negative'}
              status={badge}
              showDivider={index < items.length - 1}
              onPress={() => setSelectedRefund(item)}
            />
          );
        }}
      />

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية مرتجعات المبيعات"
        size="form"
        footer={
          <View style={styles.rowGap}>
            <AppButton title="مسح الفلاتر" variant="secondary" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق الفلاتر" onPress={() => setFiltersOpen(false)} style={{ flex: 2 }} />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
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
          <AppSelect label="الحالة" value={statusFilter} options={STATUS_OPTS} onChange={setStatusFilter} />
          <AppSelect label="الترتيب" value={sortChoice} options={SORT_OPTS} onChange={setSortChoice} />
          <AppSelect label="العميل" value={customerId} options={customerOpts} onChange={setCustomerId} />
          <AppSelect label="الكاشير" value={userId} options={userOpts} onChange={setUserId} />
          <AppSelect label="الوردية" value={shiftId} options={shiftOpts} onChange={setShiftId} />
          <AppInput
            label="معرّف المنتج"
            placeholder="تصفية بمعرّف المنتج..."
            value={productId}
            onChangeText={setProductId}
            keyboardType="numeric"
          />
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إنشاء مرتجع بيع — اختر الفاتورة"
        size="form"
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <AppInput
            label="بحث في فواتير البيع"
            placeholder="رقم الفاتورة أو اسم العميل..."
            value={saleSearch}
            onChangeText={setSaleSearch}
          />
          <AppDateRangePicker
            fromDate={saleFromDate}
            toDate={saleToDate}
            onChangeFrom={setSaleFromDate}
            onChangeTo={setSaleToDate}
            onApplyRange={(from, to) => {
              setSaleFromDate(from);
              setSaleToDate(to);
            }}
          />
          {salesLoading ? (
            <AppLoadingState variant="skeleton" skeletonRows={3} />
          ) : recentSales.length === 0 ? (
            <AppEmptyState
              title="لا توجد فواتير مطابقة"
              message="ابحث برقم فاتورة مختلف أو افتح سجل المبيعات لاختيار الفاتورة."
              ctaLabel="عرض سجل المبيعات"
              onCtaPress={() => {
                setCreateOpen(false);
                navigation?.navigate('Sales');
              }}
            />
          ) : (
            <MadarSurface padded={false}>
              {[...recentSales]
                .sort((a, b) => Number(saleAllowsRefund(String(b.status ?? ''))) - Number(saleAllowsRefund(String(a.status ?? ''))))
                .map((sale, idx) => {
                const saleId = Number(sale.id ?? 0);
                const saleStatus = String(sale.status ?? '');
                const eligible = saleAllowsRefund(saleStatus);
                const inv = String(sale.invoice_number ?? `#${saleId}`);
                const cust =
                  (sale.customer as { name?: string } | undefined)?.name ?? 'عميل نقدي';
                const dt = sale.created_at ? dateText(String(sale.created_at)) : '';
                return (
                  <FinancialRow
                    key={`sale-pick-${saleId || idx}`}
                    primary={`فاتورة \u2066${inv}\u2069`}
                    primaryNumberOfLines={1}
                    secondary={[cust, dt].filter(Boolean).join(' · ')}
                    amount={Number(sale.total ?? sale.grand_total ?? 0)}
                    currency="ج.م"
                    status={
                      <AppBadge
                        label={eligible ? 'قابلة للاسترداد' : 'غير متاحة للاسترداد'}
                        tone={eligible ? 'info' : 'neutral'}
                      />
                    }
                    showDivider={idx < recentSales.length - 1}
                    onPress={() => {
                      if (!saleId) return;
                      if (!eligible) {
                        toast.error('لا يمكن استرداد فاتورة غير مكتملة أو مستردة بالكامل');
                        return;
                      }
                      setCreateOpen(false);
                      navigation?.navigate('PartialRefund', { saleId });
                    }}
                  />
                );
              })}
            </MadarSurface>
          )}
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={Boolean(selectedRefund)}
        onClose={() => setSelectedRefund(null)}
        title="تفاصيل مستند المرتجع"
        size="form"
        footer={
          selectedRefund ? (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {detailSaleId && navigation ? (
                <AppButton
                  title="عرض الفاتورة الأصلية"
                  variant="secondary"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={() => {
                    const target = selectedRefund;
                    setSelectedRefund(null);
                    navigation.navigate('SaleDetail', {
                      id: Number(target.sale_id ?? target.sale?.id),
                      invoice: String(detailInvoice),
                    });
                  }}
                />
              ) : null}
              {detailSaleId ? (
                <AppButton
                  title="طباعة المستند"
                  variant="secondary"
                  size="sm"
                  style={{ flex: 1 }}
                  loading={printing}
                  onPress={() => void handlePrint(selectedRefund)}
                />
              ) : null}
              {canVoid && selectedRefund.status === 'completed' ? (
                <AppButton
                  title="إلغاء المرتجع"
                  variant="dangerGhost"
                  size="sm"
                  onPress={() => setCancelTarget(selectedRefund)}
                />
              ) : null}
            </View>
          ) : undefined
        }
      >
        {selectedRefund ? (
          <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            <DocumentHeader
              title={
                selectedRefund.refund_number
                  ? `\u2066${selectedRefund.refund_number}\u2069`
                  : `مرتجع \u2066#${selectedRefund.id}\u2069`
              }
              subtitle={[`فاتورة \u2066${detailInvoice}\u2069`, selectedRefund.sale?.customer?.name ?? 'عميل نقدي'].join(' · ')}
              meta={dateText(String(selectedRefund.created_at ?? ''))}
              statusLabel={refundStatusLabel(selectedRefund.status)}
              statusTone={statusTone(selectedRefund.status)}
              amount={selectedRefund.total ?? selectedRefund.amount ?? 0}
              currency="ج.م"
            />
            {selectedRefund.reason ? (
              <Text style={{ color: c.textMuted, fontSize: typography.small, ...textStart }}>
                السبب: {selectedRefund.reason}
              </Text>
            ) : null}
            {(selectedRefund.items ?? []).length > 0 ? (
              <MadarSection title="الأصناف المستردة">
                <MadarSurface padded={false}>
                  {selectedRefund.items?.map((line, idx) => (
                    <FinancialRow
                      key={String(line.id ?? idx)}
                      primary={String(line.sale_item?.product?.name ?? 'صنف')}
                      secondary={`الكمية: ${numberText(line.quantity ?? 0)}`}
                      amount={Number(line.subtotal ?? 0)}
                      currency="ج.م"
                      showDivider={idx < (selectedRefund.items?.length ?? 0) - 1}
                    />
                  ))}
                </MadarSurface>
              </MadarSection>
            ) : null}
            {(selectedRefund.payment_lines ?? []).length > 0 ? (
              <MadarSection title="توزيع الاسترداد المالي">
                <MadarSurface padded={false}>
                  {selectedRefund.payment_lines?.map((pl, idx) => (
                    <FinancialRow
                      key={String(pl.id ?? idx)}
                      primary={String(
                        pl.financial_account?.name ??
                          (pl.payment_method ? paymentTypeLabel(pl.payment_method) : null) ??
                          'حساب الدفع',
                      )}
                      amount={Number(pl.amount ?? 0)}
                      currency="ج.م"
                      showDivider={idx < (selectedRefund.payment_lines?.length ?? 0) - 1}
                    />
                  ))}
                </MadarSurface>
              </MadarSection>
            ) : null}
          </ScrollView>
        ) : null}
      </AppBottomSheet>

      <ConfirmDialog
        visible={Boolean(cancelTarget)}
        title="تأكيد إلغاء المرتجع"
        message={`هل تريد إلغاء المرتجع ${String(cancelTarget?.refund_number ?? cancelTarget?.id ?? '')} وعكس أثره المالي والمخزني؟`}
        confirmLabel="إلغاء المرتجع"
        onConfirm={() => void confirmCancel()}
        onCancel={() => { if (!cancelling) setCancelTarget(null); }}
        loading={cancelling}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  rowGap: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});

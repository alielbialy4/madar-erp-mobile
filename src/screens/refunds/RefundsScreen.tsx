import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { refundsAPI } from '@/api/refunds';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppBadge, AppButton, AppDateRangePicker, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DocumentHeader, FinancialRow, MadarSection, MadarSurface } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { printSaleReceiptLocal } from '@/services/pos/posReceiptPrint';
import { normalizeApiError } from '@/utils/errors';
import { statusTone } from '@/utils/statusTone';
import { dateText, money, numberText } from '@/utils/format';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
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
  { label: 'ملغي', value: 'cancelled' },
];

function refundStatusLabel(status?: string | null): string {
  if (status === 'cancelled') return 'ملغي';
  if (status === 'completed') return 'مكتمل';
  return status || 'مسجل';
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
  const branchId = useBranchStore((s) => s.activeBranch?.id);
  const canCancel = can(['void_receipt', 'process_sales', 'access_admin_routes']);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [saleIdFilter, setSaleIdFilter] = useState<number | null>(
    route?.params?.sale_id ? Number(route.params.sale_id) : null,
  );
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [selectedRefund, setSelectedRefund] = useState<RefundRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RefundRecord | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [printing, setPrinting] = useState(false);

  const debounced = useDebouncedValue(query);
  const params = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
      ...(saleIdFilter ? { sale_id: saleIdFilter } : {}),
      per_page: 20,
    }),
    [debounced, fromDate, saleIdFilter, statusFilter, toDate],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<RefundRecord>(
    refundsAPI.getAll,
    params,
  );
  useFocusRefresh(refresh);

  const activeFilters = [statusFilter, fromDate, toDate, saleIdFilter ? String(saleIdFilter) : ''].filter(Boolean).length;

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('');
    setFromDate('');
    setToDate('');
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
      await refundsAPI.cancel(Number(cancelTarget.id));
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

  return (
    <ListScreenLayout
      title="المرتجعات"
      subtitle={saleIdFilter ? `مصفى للفاتورة #${saleIdFilter}` : 'مستندات الاسترداد ومتابعتها'}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم المرتجع أو الفاتورة..."
      onBack={navigation?.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      hero={{
        eyebrow: 'العمليات',
        title: 'المرتجعات',
        subtitle: 'لإنشاء مرتجع جديد افتح الفاتورة من المبيعات ثم اختر الاسترداد الجزئي أو الكامل.',
        compact: true,
        stats: [{ label: 'المرتجعات', value: items.length }],
        actions: (
          <View style={styles.rowGap}>
            <AppButton
              title={activeFilters > 0 ? `تصفية (${activeFilters})` : 'تصفية'}
              size="sm"
              variant={activeFilters > 0 ? 'primary' : 'secondary'}
              onPress={() => setFiltersOpen(true)}
            />
            {activeFilters > 0 ? (
              <AppButton title="مسح" size="sm" variant="outline" onPress={clearFilters} />
            ) : null}
          </View>
        ),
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
          const title = String(item.refund_number ?? item.sale?.invoice_number ?? item.invoice_number ?? `مرتجع #${item.id}`);
          const invoiceRef = item.sale?.invoice_number ?? item.invoice_number;
          const secondary = [invoiceRef ? `فاتورة ${invoiceRef}` : null, dateText(String(item.created_at ?? ''))]
            .filter(Boolean)
            .join(' · ');
          const badge = (
            <AppBadge label={refundStatusLabel(item.status)} tone={statusTone(item.status)} />
          );
          return (
            <FinancialRow
              primary={title}
              secondary={secondary}
              meta={String(item.reason ?? 'بدون سبب')}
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

      <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="تصفية المرتجعات" size="form">
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <AppSelect label="الحالة" value={statusFilter} options={STATUS_OPTS} onChange={setStatusFilter} />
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
          <View style={styles.rowGap}>
            <AppButton title="مسح الفلاتر" variant="outline" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق" onPress={() => setFiltersOpen(false)} style={{ flex: 1 }} />
          </View>
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={Boolean(selectedRefund)}
        onClose={() => setSelectedRefund(null)}
        title={String(selectedRefund?.refund_number ?? `مرتجع #${selectedRefund?.id ?? ''}`)}
        size="form"
      >
        {selectedRefund ? (
          <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <DocumentHeader
              title={String(selectedRefund.refund_number ?? `مرتجع #${selectedRefund.id}`)}
              subtitle={[`فاتورة ${detailInvoice}`, selectedRefund.sale?.customer?.name ?? 'عميل نقدي'].join(' · ')}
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
                      primary={String(pl.financial_account?.name ?? pl.payment_method ?? 'حساب')}
                      amount={Number(pl.amount ?? 0)}
                      currency="ج.م"
                      showDivider={idx < (selectedRefund.payment_lines?.length ?? 0) - 1}
                    />
                  ))}
                </MadarSurface>
              </MadarSection>
            ) : null}
            <View style={{ gap: spacing.sm }}>
              {detailSaleId && navigation ? (
                <AppButton
                  title="عرض الفاتورة الأصلية"
                  variant="secondary"
                  onPress={() => {
                    const target = selectedRefund;
                    setSelectedRefund(null);
                    navigation.navigate('SaleDetail', { id: Number(target.sale_id ?? target.sale?.id), invoice: String(detailInvoice) });
                  }}
                />
              ) : null}
              {detailSaleId ? (
                <AppButton
                  title="طباعة مستند المرتجع"
                  variant="outline"
                  loading={printing}
                  onPress={() => void handlePrint(selectedRefund)}
                />
              ) : null}
              {canCancel && selectedRefund.status !== 'cancelled' ? (
                <AppButton
                  title="إلغاء المرتجع"
                  variant="danger"
                  onPress={() => setCancelTarget(selectedRefund)}
                />
              ) : null}
            </View>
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
    gap: spacing.xs,
  },
});

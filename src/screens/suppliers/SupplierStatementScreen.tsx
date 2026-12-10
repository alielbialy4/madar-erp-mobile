import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { suppliersAPI } from '@/api/suppliers';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DenseRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money, calendarDateText, asText, numberText } from '@/utils/format';
import { getCurrentBalanceInterpretation } from '@/utils/supplierBalanceLabels';
import {
  purchaseStatusLabel,
  statementPaymentTypeLabel,
  supplierPaymentMethodLabel,
  supplierStatementMovementLabel,
} from '@/utils/supplierPaymentLabels';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'SupplierStatement'>;
type Route = RouteProp<MoreStackParamList, 'SupplierStatement'>;

function SummaryBadge({ label, value }: { label: string; value: string }) {
  return <AppBadge label={`${label}: ${value}`} tone="info" />;
}

export function SupplierStatementScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const { id, name } = route.params;
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Record<string, unknown> | null>(null);

  const load = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError(null);
      try {
        const res = await suppliersAPI.statement(id, { page: targetPage, per_page: 100 });
        setData(extractData(res) ?? (res as Record<string, unknown>));
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
      }
    },
    [id, page],
  );

  useEffect(() => {
    void load(page);
  }, [load, page]);

  const handleExportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await suppliersAPI.downloadStatementCsvToDevice(id);
      toast.success('تم تصدير كشف الحساب (CSV)');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const supplier = (data?.supplier as Record<string, unknown>) ?? {};
  const summary = (data?.summary as Record<string, unknown>) ?? {};
  const pagination = (data?.pagination as Record<string, unknown>) ?? {};
  const currentPage = Number(pagination.current_page ?? page);
  const lastPage = Number(pagination.last_page ?? 1);
  const lines = Array.isArray(data?.statement_lines) ? (data.statement_lines as Record<string, unknown>[]) : [];
  const purchases = Array.isArray(data?.purchases) ? (data.purchases as Record<string, unknown>[]) : [];
  const payments = Array.isArray(data?.supplier_payments) ? (data.supplier_payments as Record<string, unknown>[]) : [];

  const endingBalance = Number(summary.ending_balance ?? summary.current_balance ?? 0);
  const balanceInfo = getCurrentBalanceInterpretation(
    endingBalance,
    summary.current_balance_interpretation as never,
  );

  return (
    <AppScreen
      title={`كشف حساب — ${name ?? asText(supplier.name, 'مورد')}`}
      onBack={navigation.goBack}
      onRefresh={() => void load(page)}
      refreshing={loading}
      scroll={false}
      headerRight={
        <AppButton
          title="تصدير CSV"
          variant="outline"
          size="sm"
          loading={exporting}
          onPress={() => void handleExportCsv()}
        />
      }
    >
      {loading && !data ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void load(page)} /> : null}
      {data ? (
        <ScrollView contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
            <MetricBlock
              label="الرصيد الحالي (ختامي)"
              value={money(endingBalance)}
              hint={balanceInfo.label_ar}
              level="A"
              style={{ flex: 1, minWidth: 140 }}
            />
            <MetricBlock
              label="الرصيد الدائن المتاح"
              value={money(summary.available_credit ?? 0)}
              level="B"
              tone="info"
              style={{ flex: 1, minWidth: 140 }}
            />
          </View>

          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
            <SummaryBadge label="رصيد افتتاحي" value={money(summary.opening_balance ?? supplier.opening_balance ?? 0)} />
            <SummaryBadge label="إجمالي الفواتير" value={money(summary.purchases_total ?? 0)} />
            <SummaryBadge label="مرتجعات" value={money(summary.returns_total ?? 0)} />
            <SummaryBadge label="مدفوع على الفواتير" value={money(summary.purchases_paid_total ?? 0)} />
            <SummaryBadge label="دفع من الخزنة" value={money(summary.supplier_payments_total ?? 0)} />
            <SummaryBadge label="دفعات على الحساب" value={money(summary.supplier_on_account_payments_total ?? 0)} />
            <SummaryBadge label="تسويات" value={money(summary.supplier_credit_allocations_total ?? 0)} />
            <SummaryBadge label="متبقي فواتير" value={money(summary.unpaid_purchases_remaining ?? 0)} />
          </View>

          <MadarSection title="حركات كشف الحساب">
            <MadarSurface padded={false}>
              {lines.length ? (
                lines.map((row, idx) => (
                  <DenseRow
                    key={`${row.type}-${row.date}-${idx}`}
                    primary={asText(row.label, supplierStatementMovementLabel(String(row.type)))}
                    secondary={[
                      calendarDateText(String(row.date ?? '')),
                      `مدين ${money(row.debit ?? 0)}`,
                      `دائن ${money(row.credit ?? 0)}`,
                      row.running_balance != null ? `الرصيد ${money(row.running_balance)}` : null,
                      row.reference_no ? `مرجع ${String(row.reference_no)}` : null,
                    ].filter(Boolean).join(' · ')}
                    trailing={
                      <AppBadge
                        label={row.purchase_id ? `#${row.purchase_id}` : row.supplier_payment_id ? String(row.supplier_payment_id).slice(0, 8) : '—'}
                        tone="default"
                      />
                    }
                    showDivider={idx < lines.length - 1}
                  />
                ))
              ) : (
                <AppEmptyState title="لا توجد حركات" />
              )}
            </MadarSurface>
            {lastPage > 1 ? (
              <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm }}>
                <Text>صفحة {numberText(currentPage)} من {numberText(lastPage)}</Text>
                <View style={{ ...flexRow, gap: spacing.sm }}>
                  <AppButton
                    title="السابق"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onPress={() => setPage((p) => Math.max(1, p - 1))}
                  />
                  <AppButton
                    title="التالي"
                    variant="outline"
                    size="sm"
                    disabled={page >= lastPage}
                    onPress={() => setPage((p) => p + 1)}
                  />
                </View>
              </View>
            ) : null}
          </MadarSection>

          <MadarSection title="فواتير الشراء">
            <MadarSurface padded={false}>
              {purchases.length ? (
                purchases.map((row, idx) => (
                  <DenseRow
                    key={String(row.id ?? idx)}
                    primary={String(row.invoice_number ?? `#${row.id ?? '—'}`)}
                    secondary={`إجمالي ${money(row.total ?? 0)} · مدفوع ${money(row.paid ?? 0)}`}
                    trailing={<AppBadge label={purchaseStatusLabel(String(row.status ?? ''))} tone="default" />}
                    showDivider={idx < purchases.length - 1}
                  />
                ))
              ) : (
                <AppEmptyState title="لا توجد فواتير" />
              )}
            </MadarSurface>
          </MadarSection>

          <MadarSection title="مدفوعات المورد">
            <MadarSurface padded={false}>
              {payments.length ? (
                payments.map((row, idx) => (
                  <DenseRow
                    key={String(row.id ?? idx)}
                    primary={statementPaymentTypeLabel(row)}
                    secondary={[
                      calendarDateText(String(row.payment_date ?? '')),
                      money(row.amount ?? 0),
                      row.reference_no ? `مرجع ${String(row.reference_no)}` : null,
                    ].filter(Boolean).join(' · ')}
                    trailing={<AppBadge label={supplierPaymentMethodLabel(String(row.payment_method ?? ''))} tone="default" />}
                    showDivider={idx < payments.length - 1}
                  />
                ))
              ) : (
                <AppEmptyState title="لا توجد مدفوعات" />
              )}
            </MadarSurface>
          </MadarSection>
        </ScrollView>
      ) : null}
    </AppScreen>
  );
}

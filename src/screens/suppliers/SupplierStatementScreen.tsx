import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { suppliersAPI } from '@/api/suppliers';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FinancialRow, FinancialValue, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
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
import { statusTone } from '@/utils/statusTone';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'SupplierStatement'>;
type Route = RouteProp<MoreStackParamList, 'SupplierStatement'>;

export function SupplierStatementScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const c = useColors();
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
  const availableCredit = Number(summary.available_credit ?? 0);
  const balanceInfo = getCurrentBalanceInterpretation(
    endingBalance,
    summary.current_balance_interpretation as never,
  );
  const supplierDisplayName = name ?? asText(supplier.name, 'مورد');

  const summaryCells = [
    { label: 'الرصيد الافتتاحي', amount: Number(summary.opening_balance ?? supplier.opening_balance ?? 0) },
    { label: 'إجمالي الفواتير', amount: Number(summary.purchases_total ?? 0) },
    { label: 'المرتجعات', amount: Number(summary.returns_total ?? 0) },
    { label: 'مدفوع على الفواتير', amount: Number(summary.purchases_paid_total ?? 0) },
    { label: 'دفع من الخزنة', amount: Number(summary.supplier_payments_total ?? 0) },
    { label: 'دفعات على الحساب', amount: Number(summary.supplier_on_account_payments_total ?? 0) },
    { label: 'تسويات رصيد', amount: Number(summary.supplier_credit_allocations_total ?? 0) },
    { label: 'متبقي الفواتير', amount: Number(summary.unpaid_purchases_remaining ?? 0) },
  ];

  return (
    <AppScreen
      title={`كشف حساب — ${supplierDisplayName}`}
      onBack={navigation.goBack}
      onRefresh={() => void load(page)}
      refreshing={loading}
      scroll={false}
      headerRight={
        <AppButton
          title="تصدير CSV"
          variant="secondary"
          size="sm"
          leftIcon="download"
          loading={exporting}
          onPress={() => void handleExportCsv()}
        />
      }
    >
      {loading && !data ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void load(page)} /> : null}
      {data ? (
        <ScrollView contentContainerStyle={{ maxWidth: 1120, width: '100%', alignSelf: 'center', gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
            <MetricBlock
              label="الرصيد الحالي (ختامي)"
              value={endingBalance}
              currency="ج.م"
              hint={balanceInfo.label_ar}
              level="A"
              tone={endingBalance > 0 ? 'negative' : endingBalance < 0 ? 'positive' : 'neutral'}
              style={{ flex: 1, minWidth: 220 }}
            />
            <MetricBlock
              label="الرصيد الدائن المتاح"
              value={availableCredit}
              currency="ج.م"
              hint="رصيد قابل للتخصيص على الفواتير"
              level="A"
              tone="info"
              style={{ flex: 1, minWidth: 220 }}
            />
          </View>

          <MadarSection title="ملخص الحركة المحاسبية">
            <MadarSurface style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              {summaryCells.map((cell) => (
                <View
                  key={cell.label}
                  style={{
                    flexGrow: 1,
                    flexBasis: '22%',
                    minWidth: 152,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    backgroundColor: c.surfaceMuted,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                    gap: 4,
                  }}
                >
                  <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.tiny, color: c.textMuted }}>
                    {cell.label}
                  </Text>
                  <FinancialValue amount={cell.amount} currency="ج.م" level="inline" />
                </View>
              ))}
            </MadarSurface>
          </MadarSection>

          <MadarSection title={`حركات كشف الحساب (${lines.length})`}>
            <MadarSurface padded={false}>
              {lines.length ? (
                lines.map((row, idx) => {
                  const debit = Number(row.debit ?? 0);
                  const credit = Number(row.credit ?? 0);
                  const isDebit = debit >= credit && debit > 0;
                  const moveAmount = isDebit ? debit : credit;
                  const refTag = row.purchase_id
                    ? `#${row.purchase_id}`
                    : row.supplier_payment_id
                      ? `#${String(row.supplier_payment_id).slice(0, 6).toUpperCase()}`
                      : null;
                  return (
                    <FinancialRow
                      key={`${row.type}-${row.date}-${idx}`}
                      primary={asText(row.label, supplierStatementMovementLabel(String(row.type)))}
                      secondary={[
                        calendarDateText(String(row.date ?? '')),
                        debit > 0 ? `مدين: ${money(debit)}` : null,
                        credit > 0 ? `دائن: ${money(credit)}` : null,
                        row.reference_no ? `مرجع: \u2066${String(row.reference_no)}\u2069` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                      meta={row.running_balance != null ? `الرصيد التراكمي: ${money(row.running_balance)}` : undefined}
                      amount={moveAmount}
                      currency="ج.م"
                      amountTone={isDebit ? 'negative' : credit > 0 ? 'positive' : 'default'}
                      leading={
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: radius.lg,
                            backgroundColor: isDebit ? c.softWarning : c.softSuccess,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <AppIcon
                            name={isDebit ? 'receipt-long' : 'payments'}
                            size={18}
                            color={isDebit ? c.warning : c.success}
                            weight="duotone"
                          />
                        </View>
                      }
                      status={refTag ? <AppBadge label={`\u2066${refTag}\u2069`} tone="default" /> : undefined}
                      showDivider={idx < lines.length - 1}
                    />
                  );
                })
              ) : (
                <View style={{ padding: spacing.lg }}>
                  <AppEmptyState title="لا توجد حركات مسجلة" />
                </View>
              )}
            </MadarSurface>
            {lastPage > 1 ? (
              <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm }}>
                <Text>صفحة {numberText(currentPage)} من {numberText(lastPage)}</Text>
                <View style={{ ...flexRow, gap: spacing.sm }}>
                  <AppButton
                    title="السابق"
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1}
                    onPress={() => setPage((p) => Math.max(1, p - 1))}
                  />
                  <AppButton
                    title="التالي"
                    variant="secondary"
                    size="sm"
                    disabled={page >= lastPage}
                    onPress={() => setPage((p) => p + 1)}
                  />
                </View>
              </View>
            ) : null}
          </MadarSection>

          <MadarSection title={`فواتير الشراء (${purchases.length})`}>
            <MadarSurface padded={false}>
              {purchases.length ? (
                purchases.map((row, idx) => {
                  const st = String(row.payment_status ?? row.status ?? '');
                  const inv = String(row.invoice_number ?? `#${row.id ?? '—'}`);
                  return (
                    <FinancialRow
                      key={String(row.id ?? idx)}
                      primary={`\u2066${inv}\u2069`}
                      secondary={`المدفوع: ${money(row.paid ?? 0)}`}
                      amount={Number(row.total ?? 0)}
                      currency="ج.م"
                      status={<AppBadge label={purchaseStatusLabel(st)} tone={statusTone(st)} dot />}
                      onPress={row.id ? () => navigation.navigate('PurchaseDetail', { id: Number(row.id) }) : undefined}
                      showDivider={idx < purchases.length - 1}
                    />
                  );
                })
              ) : (
                <View style={{ padding: spacing.lg }}>
                  <AppEmptyState title="لا توجد فواتير شراء" />
                </View>
              )}
            </MadarSurface>
          </MadarSection>

          <MadarSection title={`مدفوعات المورد (${payments.length})`}>
            <MadarSurface padded={false}>
              {payments.length ? (
                payments.map((row, idx) => (
                  <FinancialRow
                    key={String(row.id ?? idx)}
                    primary={statementPaymentTypeLabel(row)}
                    secondary={[
                      calendarDateText(String(row.payment_date ?? '')),
                      row.reference_no ? `مرجع: \u2066${String(row.reference_no)}\u2069` : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                    amount={Number(row.amount ?? 0)}
                    currency="ج.م"
                    amountTone="positive"
                    status={<AppBadge label={supplierPaymentMethodLabel(String(row.payment_method ?? ''))} tone="info" />}
                    showDivider={idx < payments.length - 1}
                  />
                ))
              ) : (
                <View style={{ padding: spacing.lg }}>
                  <AppEmptyState title="لا توجد مدفوعات مسجلة" />
                </View>
              )}
            </MadarSurface>
          </MadarSection>
        </ScrollView>
      ) : null}
    </AppScreen>
  );
}

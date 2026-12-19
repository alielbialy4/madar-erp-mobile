import React, { useEffect, useState } from 'react';
import { BillSplitSheet } from './BillSplitSheet';
import { textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { salesAPI } from '@/api/sales';
import { AppListItem } from '@/components/ui';
import { DocumentHeader, MadarSection, MadarSurface, FinancialRow, QuickActionBar } from '@/components/madar';
import { AppErrorState } from '@/components/feedback';
import { AppScreen } from '@/components/layout';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { FullRefundSheet } from '@/screens/refunds/FullRefundSheet';
import { WaiterSettleSheet } from '@/components/waiter/WaiterSettleSheet';
import type { WaiterSettlePayload } from '@/api/waiter';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import type { Sale } from '@/types/api';
import { dateText, money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { extractData } from '@/utils/data';
import { saleTimelineEventLabel, saleTimelineEvents } from '@/utils/saleTimeline';
import { paymentTypeLabel } from '@/utils/paymentLabels';
import { saleStatusBadgeTone, saleStatusLabel } from '@/utils/saleStatus';
import { printSaleReceiptLocal } from '@/services/pos/posReceiptPrint';
import { useBranchStore } from '@/store/branchStore';
import { usePosStore } from '@/store/posStore';
import { usePermissions } from '@/hooks/usePermissions';

export function SaleDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const rawId = route.params?.id;
  if (!rawId) {
    return (
      <AppScreen title="خطأ" onBack={navigation.goBack}>
        <AppErrorState message="معرّف البيع مفقود" onRetry={navigation.goBack} />
      </AppScreen>
    );
  }
  return (
    <SaleDetail
      id={Number(rawId)}
      invoice={route.params?.invoice}
      navigation={navigation}
      onBack={navigation.goBack}
      embedded={Boolean(route.params?.embedded)}
    />
  );
}

function canSplitSale(sale: Sale & Record<string, unknown>): boolean {
  const status = String(sale.status ?? '').toLowerCase();
  if (['completed', 'refunded', 'cancelled', 'split', 'merged'].includes(status)) return false;
  if (Number(sale.total ?? 0) <= 0) return false;
  return Boolean(sale.dining_table_id) || status === 'pending' || status === 'open';
}

function canSettlePendingSale(sale: Sale & Record<string, unknown>): boolean {
  const status = String(sale.status ?? '').toLowerCase();
  const total = Number(sale.total ?? 0);
  const paid = Number(sale.paid ?? 0);
  return ['pending', 'served'].includes(status) && total > 0 && paid < total - 0.01;
}

export function SaleDetail({
  id,
  invoice,
  navigation,
  onBack,
  embedded = false,
}: {
  id: number;
  invoice?: string;
  navigation: any;
  onBack?: () => void;
  embedded?: boolean;
}) {
  const branchId = useBranchStore((s) => s.activeBranch?.id);
  const { can } = usePermissions();
  const canRefund = can(['process_refunds', 'access_admin_routes']);
  const canCollect = can(['process_sales', 'access_admin_routes']);
  const [fullRefundOpen, setFullRefundOpen] = useState(false);
  const [fullRefundSale, setFullRefundSale] = useState<(Sale & Record<string, unknown>) | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);
  const [settleSale, setSettleSale] = useState<(Sale & Record<string, unknown>) | null>(null);
  const [detailNonce, setDetailNonce] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [timeline, setTimeline] = useState<Record<string, unknown>[]>([]);
  const [timelineError, setTimelineError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void salesAPI.timeline(id)
      .then((response) => {
        if (mounted) setTimeline(saleTimelineEvents(extractData(response)));
      })
      .catch((err) => { if (mounted) setTimelineError(normalizeApiError(err).message); });
    return () => { mounted = false; };
  }, [id]);

  const printReceipt = async () => {
    if (!branchId) {
      setMessage('يجب اختيار فرع قبل الطباعة');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await printSaleReceiptLocal(id, branchId, { isReprint: true });
      setMessage(result.ok ? result.message : result.message);
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleFullRefunded = async (msg: string, refundId?: number) => {
    setMessage(msg);
    setDetailNonce((v) => v + 1);
    void salesAPI.timeline(id)
      .then((response) => setTimeline(saleTimelineEvents(extractData(response))))
      .catch(() => {});
    void usePosStore.getState().loadCatalog({ silent: true });
    if (!branchId || !refundId) return;
    try {
      const printResult = await printSaleReceiptLocal(id, branchId, {
        isReprint: true,
        documentTitle: 'مستند مرتجع',
        asRefund: true,
        mode: 'return',
        refundId,
      });
      if (printResult.ok) setMessage(`${msg} — ${printResult.message}`);
      else setMessage(`${msg} — تعذرت طباعة المرتجع: ${printResult.message}`);
    } catch {
      setMessage(`${msg} — تعذرت طباعة مستند المرتجع، يمكنك المحاولة من قائمة انتظار الطباعة`);
    }
  };

  const handleSettleSale = async (payload: WaiterSettlePayload) => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await salesAPI.settle(id, payload as unknown as Record<string, unknown>);
      setSettleOpen(false);
      setSettleSale(null);
      setMessage(response.message || 'تم تحصيل الفاتورة بنجاح');
      emitDomainInvalidation('sales', 'dining', 'shifts');
      setDetailNonce((v) => v + 1);
      void usePosStore.getState().loadCatalog({ silent: true });
    } catch (err) {
      setSettleOpen(false);
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DetailScreen<Sale & Record<string, unknown>>
        key={`${id}-${detailNonce}`}
        title={invoice || 'تفاصيل البيع'}
        onBack={onBack}
        embedded={embedded}
        invalidateDomains={['sales', 'dining', 'shifts', 'vaults']}
        loader={() => salesAPI.getById(id)}
        fields={[
          { label: 'رقم الفاتورة', value: (item) => item.invoice_number, ltr: true },
          { label: 'التاريخ', value: (item) => dateText(item.created_at) },
          { label: 'العميل', value: (item) => item.customer?.name ?? 'عميل نقدي' },
          { label: 'طريقة الدفع', value: (item) => paymentTypeLabel(item.payment_type) },
          { label: 'الحالة', value: (item) => saleStatusLabel(item.status) },
          { label: 'الإجمالي', value: (item) => money(item.total ?? 0) },
          { label: 'المدفوع', value: (item) => money(item.paid ?? 0) },
        ]}
      >
        {(sale) => (
          <>
            <DocumentHeader
              title={String(sale.invoice_number || invoice || `فاتورة #${id}`)}
              subtitle={`${sale.customer?.name ?? 'عميل نقدي'} · ${paymentTypeLabel(sale.payment_type)}`}
              meta={dateText(sale.created_at)}
              statusLabel={saleStatusLabel(sale.status)}
              statusTone={saleStatusBadgeTone(sale.status)}
              amount={sale.total ?? 0}
              currency="ج.م"
            />
            <QuickActionBar
              actions={[
                { id: 'print', label: 'طباعة', icon: 'printer', onPress: () => void printReceipt() },
                ...(canCollect && canSettlePendingSale(sale)
                  ? [{
                      id: 'settle',
                      label: 'تحصيل الدفعة',
                      icon: 'wallet',
                      tone: 'accent' as const,
                      onPress: () => {
                        if (!branchId) {
                          setMessage('يجب اختيار فرع قبل التحصيل');
                          return;
                        }
                        setSettleSale(sale);
                        setSettleOpen(true);
                      },
                    }]
                  : []),
                ...(canSplitSale(sale)
                  ? [{ id: 'split', label: 'تقسيم', icon: 'rows', onPress: () => setSplitOpen(true) }]
                  : []),
                ...(canRefund && (sale.status === 'completed' || sale.status === 'partially_refunded')
                  ? [
                      { id: 'partial', label: 'استرداد جزئي', icon: 'arrow-u-up-left', onPress: () => navigation.navigate('PartialRefund', { saleId: id }) },
                      {
                        id: 'full',
                        label: 'استرداد كامل',
                        icon: 'arrow-counter-clockwise',
                        onPress: () => {
                          setFullRefundSale(sale);
                          setFullRefundOpen(true);
                        },
                        tone: 'danger' as const,
                      },
                    ]
                  : []),
              ]}
            />
            {message ? <Text style={{ ...textStart }}>{message}</Text> : null}

            <MadarSection title="الأصناف">
              <MadarSurface padded={false}>
                {(sale.items ?? []).length === 0 ? (
                  <Text style={{ ...textStart, padding: 16 }}>لا توجد أصناف</Text>
                ) : (
                  sale.items?.map((item, index) => (
                    <FinancialRow
                      key={String(item.id ?? index)}
                      primary={String((item.product as any)?.name ?? item.product_name ?? 'صنف')}
                      secondary={`الكمية: ${numberText(item.quantity)} · السعر: ${money(item.unit_price)}`}
                      amount={Number(item.subtotal ?? Number(item.quantity ?? 0) * Number(item.unit_price ?? 0))}
                      currency="ج.م"
                      showDivider={index < (sale.items?.length ?? 0) - 1}
                    />
                  ))
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title="الملخص المالي">
              <MadarSurface>
                {sale.subtotal != null ? <FinancialRow primary="المجموع الفرعي" amount={sale.subtotal} currency="ج.م" showDivider /> : null}
                {Number(sale.discount ?? 0) > 0 ? <FinancialRow primary="الخصم" amount={Number(sale.discount)} amountPrefix="-" amountTone="positive" currency="ج.م" showDivider /> : null}
                {Number(sale.coupon_discount ?? 0) > 0 ? <FinancialRow primary="خصم الكوبون" amount={Number(sale.coupon_discount)} amountPrefix="-" amountTone="positive" currency="ج.م" showDivider /> : null}
                {Number(sale.promotion_discount ?? 0) > 0 ? <FinancialRow primary="خصم العرض" amount={Number(sale.promotion_discount)} amountPrefix="-" amountTone="positive" currency="ج.م" showDivider /> : null}
                {Number(sale.tax ?? 0) > 0 ? <FinancialRow primary="الضريبة" amount={Number(sale.tax)} currency="ج.م" showDivider /> : null}
                {Number(sale.service_charge ?? 0) > 0 ? <FinancialRow primary="رسوم الخدمة" amount={Number(sale.service_charge)} currency="ج.م" showDivider /> : null}
                {Number(sale.delivery_fee ?? 0) > 0 ? <FinancialRow primary="رسوم التوصيل" amount={Number(sale.delivery_fee)} currency="ج.م" showDivider /> : null}
                {Number(sale.loyalty_discount ?? 0) > 0 ? <FinancialRow primary="خصم الولاء" amount={Number(sale.loyalty_discount)} amountPrefix="-" amountTone="positive" currency="ج.م" showDivider /> : null}
                <FinancialRow primary="الإجمالي" amount={sale.total ?? 0} currency="ج.م" showDivider />
                <FinancialRow primary="المدفوع" amount={sale.paid ?? 0} currency="ج.م" amountTone="positive" showDivider />
                <FinancialRow
                  primary="المتبقي"
                  amount={Math.max(0, Number(sale.total ?? 0) - Number(sale.paid ?? 0))}
                  currency="ج.م"
                  amountTone={Number(sale.total ?? 0) - Number(sale.paid ?? 0) > 0.01 ? 'negative' : 'muted'}
                  showDivider={false}
                />
              </MadarSurface>
            </MadarSection>

            <MadarSection title="توزيع المدفوعات">
              <MadarSurface padded={false}>
                {(sale.payment_lines ?? []).length === 0 ? (
                  <Text style={{ ...textStart, padding: 16 }}>لا توجد تفاصيل حسابات مالية في استجابة البيع.</Text>
                ) : (
                  sale.payment_lines?.map((line, index) => (
                    <FinancialRow
                      key={String(line.id ?? line.client_line_id ?? index)}
                      primary={line.account_name || paymentTypeLabel(line.payment_method) || 'حساب الدفع'}
                      secondary={[line.provider_name, line.masked_identifier, line.reference].filter(Boolean).join(' · ') || undefined}
                      meta={dateText(line.payment_date)}
                      amount={line.amount}
                      currency="ج.م"
                      showDivider={index < (sale.payment_lines?.length ?? 0) - 1}
                    />
                  ))
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title="سجل البيع والاسترداد">
              <MadarSurface padded={false}>
                {timelineError ? <Text style={{ ...textStart, padding: 16 }}>{timelineError}</Text> : null}
                {!timelineError && timeline.length === 0 ? (
                  <Text style={{ ...textStart, padding: 16 }}>لا توجد أحداث مسجلة.</Text>
                ) : null}
                {timeline.map((event, index) => (
                  <AppListItem
                    key={String(event.id ?? index)}
                    title={saleTimelineEventLabel(event)}
                    subtitle={String(event.description ?? event.message ?? event.reason ?? '')}
                    meta={dateText(String(event.created_at ?? event.occurred_at ?? ''))}
                  />
                ))}
              </MadarSurface>
            </MadarSection>
          </>
        )}
      </DetailScreen>
      <BillSplitSheet
        visible={splitOpen}
        saleId={id}
        onClose={() => setSplitOpen(false)}
        onSuccess={(msg) => {
          setMessage(msg);
          emitDomainInvalidation('sales', 'dining');
          setDetailNonce((v) => v + 1);
        }}
      />
      {settleSale ? (
        <WaiterSettleSheet
          visible={settleOpen}
          total={Math.max(0, Number(settleSale.total ?? 0) - Number(settleSale.paid ?? 0))}
          customerId={settleSale.customer?.id != null ? Number(settleSale.customer.id) : null}
          busy={busy}
          onClose={() => {
            setSettleOpen(false);
            setSettleSale(null);
          }}
          onConfirm={(payload) => void handleSettleSale(payload)}
        />
      ) : null}
      {fullRefundSale && branchId ? (
        <FullRefundSheet
          visible={fullRefundOpen}
          sale={fullRefundSale}
          branchId={branchId}
          onClose={() => {
            setFullRefundOpen(false);
            setFullRefundSale(null);
          }}
          onRefunded={(msg, refundId) => {
            void handleFullRefunded(msg, refundId);
          }}
        />
      ) : null}
    </>
  );
}

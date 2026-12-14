import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppBottomSheet } from '@/components/layout';
import { AppBadge, AppButton, AppListItem } from '@/components/ui';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import { AppText } from '@/components/ui/AppText';
import { shiftsAPI } from '@/api/shifts';
import { printShiftSummaryForShift } from '@/services/printing/shiftSummaryPrint';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money, numberText } from '@/utils/format';
import { paymentTypeLabel } from '@/utils/paymentLabels';
import { saleStatusBadgeTone, saleStatusLabel, shiftStatusLabel } from '@/utils/saleStatus';
import { normalizeShiftSummary } from '@/utils/shiftSummaryNormalize';
import {
  preferDrawerCashRefundOutflows,
  preferShiftNetSalesActivity,
  preferShiftTotalRefunds,
  resolveShiftOpeningCash,
} from '@/utils/shiftTotalsCanonical';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { ShiftDetailedSummary } from '@/types/shifts';
import { ShiftClosingAmountBanner } from './ShiftClosingAmountBanner';
import {
  ShiftHighlightCard,
  ShiftInfoTile,
  ShiftKpiRow,
  ShiftSheetFooter,
} from './shiftSheetUi';

const BRANCH_REQUIRED_AR = 'تعذر تحديد فرع الوردية';

type Props = {
  visible: boolean;
  shiftId: string | null;
  branchId: string | null;
  onClose: () => void;
};

type QuickTone = 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'neutral';

function QuickOverviewCard({
  label,
  value,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  tone?: QuickTone;
}) {
  const c = useColors();
  const palette = useMemo(() => {
    switch (tone) {
      case 'primary':
        return { bg: c.softPrimary, border: c.softPrimaryBorder, fg: c.brandAccent, val: c.text };
      case 'info':
        return { bg: c.softInfo, border: c.softInfoBorder, fg: c.info, val: c.text };
      case 'success':
        return { bg: c.softSuccess, border: c.softSuccessBorder, fg: c.success, val: c.success };
      case 'warning':
        return { bg: c.softWarning, border: c.softWarningBorder, fg: c.warning, val: c.warning };
      case 'danger':
        return { bg: c.softDanger, border: c.softDangerBorder, fg: c.danger, val: c.danger };
      default:
        return { bg: c.surface, border: c.borderSubtle, fg: c.textMuted, val: c.text };
    }
  }, [c, tone]);

  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: '30%',
        minWidth: 132,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: palette.border,
        backgroundColor: palette.bg,
        padding: spacing.sm,
        gap: 6,
      }}
    >
      <View style={{ ...flexRow, alignItems: 'center', gap: 6 }}>
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: radius.sm,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.borderSubtle,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialIcons name={icon} size={15} color={palette.fg} />
        </View>
        <AppText
          style={{
            ...textStart,
            flex: 1,
            fontSize: 11,
            fontFamily: fonts.bold,
            color: c.textMuted,
          }}
          numberOfLines={1}
        >
          {label}
        </AppText>
      </View>
      <AppText
        style={{
          ...textStart,
          fontSize: typography.sectionTitle,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: palette.val,
        }}
        numberOfLines={1}
      >
        {value}
      </AppText>
    </View>
  );
}

function CollapsibleShiftSection({
  title,
  icon,
  count,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  count?: number;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const c = useColors();
  const [open, setOpen] = useState(defaultOpen);

  return (
    <View
      style={{
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: c.borderSubtle,
        backgroundColor: c.surface,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        style={{
          ...flexRow,
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm + 2,
          gap: spacing.sm,
          backgroundColor: open ? c.surfaceMuted : c.surface,
        }}
      >
        <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs, flex: 1, minWidth: 0 }}>
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: radius.md,
              backgroundColor: c.softPrimary,
              borderWidth: 1,
              borderColor: c.softPrimaryBorder,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialIcons name={icon} size={16} color={c.brandAccent} />
          </View>
          <AppText
            style={{
              ...textStart,
              fontSize: typography.body,
              fontFamily: fonts.extraBold,
              fontWeight: '800',
              color: c.text,
              flexShrink: 1,
            }}
            numberOfLines={1}
          >
            {title}
          </AppText>
          {count != null ? (
            <View
              style={{
                paddingHorizontal: 7,
                paddingVertical: 1,
                borderRadius: radius.pill,
                backgroundColor: c.surfaceElement,
              }}
            >
              <AppText style={{ fontSize: 10.5, fontFamily: fonts.bold, color: c.textMuted }}>
                {numberText(count)}
              </AppText>
            </View>
          ) : null}
        </View>
        <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
          {summary && !open ? (
            <AppText
              style={{ fontSize: 11, fontFamily: fonts.bold, color: c.textMuted }}
              numberOfLines={1}
            >
              {summary}
            </AppText>
          ) : null}
          <MaterialIcons
            name={open ? 'expand-less' : 'expand-more'}
            size={20}
            color={c.textMuted}
          />
        </View>
      </Pressable>
      {open ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: c.borderSubtle,
            padding: spacing.md,
            gap: spacing.sm,
          }}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
}

export function ShiftSummarySheet({ visible, shiftId, branchId, onClose }: Props) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const [data, setData] = useState<ShiftDetailedSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  const listDivider = useMemo(
    () => ({
      borderTopWidth: 1,
      borderTopColor: c.borderSubtle,
      paddingTop: spacing.sm,
      marginTop: spacing.xs,
    }),
    [c.borderSubtle],
  );

  const fetchData = useCallback(async () => {
    if (!shiftId) return;
    if (!branchId) {
      setError(BRANCH_REQUIRED_AR);
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await shiftsAPI.getSummary(shiftId, { branch_id: branchId });
      const raw = extractData<Record<string, unknown>>(res);
      if (raw) {
        setData(normalizeShiftSummary(raw));
      } else {
        setError('تعذر تحميل ملخص الوردية');
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [shiftId, branchId]);

  useEffect(() => {
    if (!visible) {
      setData(null);
      setError(null);
      return;
    }
    if (!shiftId) return;
    void fetchData();
  }, [visible, shiftId, fetchData]);

  const handlePrint = async () => {
    if (!shiftId) return;
    setPrinting(true);
    try {
      const res = await printShiftSummaryForShift(shiftId);
      if (!res.ok) setError(res.message);
    } finally {
      setPrinting(false);
    }
  };

  const fmt = (v: string | number | null | undefined) => money(v ?? 0);
  const isMultiRegister = data?.mode === 'multi_register';
  const effectiveOpeningCash = data
    ? resolveShiftOpeningCash({
        multiRegister: isMultiRegister,
        shiftStartingCash: data.shift.starting_cash,
        effectiveOpeningCash: data.shift.effective_opening_cash,
        branchOpening: data.branch_totals?.opening,
        sessions: data.sessions,
      })
    : '0';
  const effectiveExpectedCash = data
    ? isMultiRegister
      ? data.branch_totals?.expected_cash ?? data.totals.expected_cash
      : data.totals.expected_cash
    : '0';
  const effectiveActualCash = data
    ? isMultiRegister
      ? data.branch_totals?.counted_cash ?? data.totals.actual_cash
      : data.totals.actual_cash
    : null;
  const rawVariance = data
    ? isMultiRegister
      ? data.branch_totals?.net_variance ?? data.totals.variance
      : data.totals.variance
    : null;
  const variance = rawVariance != null ? Number(rawVariance) : null;
  const isOpenShift = data?.shift.status === 'open';
  const shiftRefunds = data ? preferShiftTotalRefunds(data.totals) : 0;
  const netSales = data ? preferShiftNetSalesActivity(data.totals) : 0;
  const cashRefundOutflows = data ? preferDrawerCashRefundOutflows(data.totals) : 0;
  const debtCollectionsCash = Number(
    (isMultiRegister ? data?.branch_totals?.debt_cash : undefined) ?? data?.totals.debt_collections ?? 0,
  );
  const cashDropsToVault = Number(
    (isMultiRegister ? data?.branch_totals?.cash_drops : undefined) ?? (data?.totals as { cash_drops_to_vault?: string } | undefined)?.cash_drops_to_vault ?? 0,
  );

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="ملخص الوردية"
      subtitle="نظرة شاملة على أداء الوردية والدرج"
      size="fullscreen"
    >
      {!shiftId ? (
        <AppText style={textStart}>لا توجد وردية محددة.</AppText>
      ) : loading ? (
        <AppLoadingState />
      ) : error && !data ? (
        <AppErrorState message={error} onRetry={fetchData} />
      ) : data ? (
        <View style={s.content}>
          {/* 1. Identity Header (mirrors web Front pos-shift-overview-identity) */}
          <View style={s.identityCard}>
            <View style={s.identityIcon}>
              <MaterialIcons name="storefront" size={20} color={c.primaryForeground} />
            </View>
            <View style={s.identityBody}>
              <AppText style={s.identityBranch} numberOfLines={1}>
                {data.shift.branch?.name ?? '—'}
                {data.shift.shift_no != null ? ` · #${numberText(data.shift.shift_no)}` : ''}
              </AppText>
              <AppText style={s.identityMeta} numberOfLines={1}>
                {`${data.shift.cashier?.name ?? '—'} · ${dateText(data.shift.opened_at)}`}
              </AppText>
            </View>
            <View style={[s.statusPill, isOpenShift ? s.statusPillOpen : s.statusPillClosed]}>
              <View style={[s.statusDot, { backgroundColor: isOpenShift ? c.success : c.textMuted }]} />
              <AppText style={[s.statusPillText, { color: isOpenShift ? c.success : c.textMuted }]}>
                {shiftStatusLabel(data.shift.status)}
              </AppText>
            </View>
          </View>

          {/* 2. Quick Drawer Overview */}
          <View style={s.overviewSection}>
            <View style={s.overviewHeading}>
              <View style={{ flex: 1 }}>
                <AppText style={s.overviewTitle}>ملخص الدرج</AppText>
                <AppText style={s.overviewHint}>الأرصدة المتوقعة والفعلية للدرج النقدي</AppText>
              </View>
            </View>
            <View style={s.quickGrid}>
              <QuickOverviewCard
                tone="info"
                label="النقد المتوقع"
                value={fmt(effectiveExpectedCash)}
                icon="account-balance-wallet"
              />
              <QuickOverviewCard
                tone="neutral"
                label="النقد الفعلي"
                value={effectiveActualCash == null ? 'بانتظار الجرد' : fmt(effectiveActualCash)}
                icon="payments"
              />
              <QuickOverviewCard
                tone={
                  variance == null
                    ? 'neutral'
                    : variance < 0
                      ? 'danger'
                      : variance > 0
                        ? 'warning'
                        : 'success'
                }
                label="الفرق"
                value={variance == null ? '—' : fmt(variance)}
                icon="swap-vert"
              />
            </View>

            {/* Drawer Equation Strip */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.equationRow}
            >
              <View style={s.eqChip}>
                <AppText style={s.eqLabel}>{isMultiRegister ? 'افتتاح النقاط' : 'الافتتاح'}</AppText>
                <AppText style={s.eqVal}>{fmt(effectiveOpeningCash)}</AppText>
              </View>
              <AppText style={s.eqOp}>+</AppText>
              <View style={s.eqChip}>
                <AppText style={s.eqLabel}>مبيعات نقدية</AppText>
                <AppText style={[s.eqVal, { color: c.success }]}>{fmt(data.totals.cash_sales)}</AppText>
              </View>
              {debtCollectionsCash > 0 ? (
                <>
                  <AppText style={s.eqOp}>+</AppText>
                  <View style={s.eqChip}>
                    <AppText style={s.eqLabel}>تحصيل ديون</AppText>
                    <AppText style={[s.eqVal, { color: c.success }]}>{fmt(debtCollectionsCash)}</AppText>
                  </View>
                </>
              ) : null}
              <AppText style={s.eqOp}>+</AppText>
              <View style={s.eqChip}>
                <AppText style={s.eqLabel}>إيداعات</AppText>
                <AppText style={[s.eqVal, { color: c.success }]}>{fmt(data.totals.cash_deposits)}</AppText>
              </View>
              <AppText style={s.eqOp}>−</AppText>
              <View style={s.eqChip}>
                <AppText style={s.eqLabel}>مرتجعات نقدية</AppText>
                <AppText style={[s.eqVal, { color: c.warning }]}>{fmt(cashRefundOutflows)}</AppText>
              </View>
              <AppText style={s.eqOp}>−</AppText>
              <View style={s.eqChip}>
                <AppText style={s.eqLabel}>مصروفات نقدية</AppText>
                <AppText style={[s.eqVal, { color: c.warning }]}>{fmt(data.totals.cash_expenses)}</AppText>
              </View>
              <AppText style={s.eqOp}>−</AppText>
              <View style={s.eqChip}>
                <AppText style={s.eqLabel}>مسحوبات</AppText>
                <AppText style={[s.eqVal, { color: c.warning }]}>{fmt(data.totals.cash_withdrawals)}</AppText>
              </View>
              {cashDropsToVault > 0 ? (
                <>
                  <AppText style={s.eqOp}>−</AppText>
                  <View style={s.eqChip}>
                    <AppText style={s.eqLabel}>توريد للخزنة</AppText>
                    <AppText style={[s.eqVal, { color: c.warning }]}>{fmt(cashDropsToVault)}</AppText>
                  </View>
                </>
              ) : null}
              <AppText style={s.eqOp}>=</AppText>
              <View style={[s.eqChip, s.eqTotalChip]}>
                <AppText style={[s.eqLabel, { color: c.brandAccent }]}>المتوقع</AppText>
                <AppText style={[s.eqVal, { color: c.brandAccent }]}>{fmt(effectiveExpectedCash)}</AppText>
              </View>
            </ScrollView>

            {/* 3. Quick Sales Overview */}
            <View style={{ height: 1, backgroundColor: c.borderSubtle, marginVertical: spacing.xs }} />
            <View style={s.overviewHeading}>
              <View style={{ flex: 1 }}>
                <AppText style={s.overviewTitle}>ملخص المبيعات</AppText>
                <AppText style={s.overviewHint}>إجمالي النشاط والتحصيل خلال الوردية</AppText>
              </View>
              <View style={s.countPill}>
                <AppText style={s.countPillText}>
                  {`${numberText(data.totals.invoice_count)} فاتورة`}
                </AppText>
              </View>
            </View>
            <View style={s.quickGrid}>
              <QuickOverviewCard
                tone="primary"
                label="إجمالي المبيعات"
                value={fmt(data.totals.gross_sales)}
                icon="receipt"
              />
              <QuickOverviewCard
                tone="success"
                label="صافي النشاط"
                value={fmt(netSales)}
                icon="trending-up"
              />
              <QuickOverviewCard
                tone="neutral"
                label="إجمالي المدفوع"
                value={fmt(data.totals.total_paid)}
                icon="credit-card"
              />
              <QuickOverviewCard
                tone={Number(shiftRefunds) > 0 ? 'warning' : 'neutral'}
                label="المرتجعات"
                value={fmt(shiftRefunds)}
                icon="undo"
              />
              <QuickOverviewCard
                tone={Number(data.totals.total_expenses) > 0 ? 'warning' : 'neutral'}
                label="المصروفات"
                value={fmt(data.totals.total_expenses)}
                icon="payments"
              />
            </View>
          </View>

          {/* 4. Collapsible Sections (mirrors web Front CollapsibleSection) */}
          <CollapsibleShiftSection title="تفاصيل الوردية" icon="schedule">
            <View style={s.infoGrid}>
              <ShiftInfoTile label="الفرع" value={data.shift.branch?.name ?? '—'} />
              <ShiftInfoTile label="الكاشير" value={data.shift.cashier?.name ?? '—'} />
              <ShiftInfoTile label="الخزينة" value={data.shift.vault?.name ?? '—'} />
              <ShiftInfoTile
                label="رقم الوردية"
                value={data.shift.shift_no != null ? `#${numberText(data.shift.shift_no)}` : '—'}
              />
              <ShiftInfoTile label="وقت الافتتاح" value={dateText(data.shift.opened_at)} />
              <ShiftInfoTile label="وقت الإغلاق" value={dateText(data.shift.closed_at)} />
            </View>
            <ShiftHighlightCard
              label={isMultiRegister ? 'رصيد افتتاح نقاط البيع' : 'رصيد الافتتاح'}
              value={fmt(effectiveOpeningCash)}
            />
          </CollapsibleShiftSection>

          <CollapsibleShiftSection
            title="تفاصيل المبيعات والتحصيل"
            icon="bar-chart"
            count={data.totals.invoice_count}
            summary={`${fmt(data.totals.gross_sales)}`}
          >
            <ShiftKpiRow label="إجمالي المدفوع" value={fmt(data.totals.total_paid)} />
            <ShiftKpiRow label="مبيعات نقدية" value={fmt(data.totals.cash_sales)} tone="success" />
            <ShiftKpiRow label="مبيعات غير نقدية" value={fmt(data.totals.non_cash_sales)} />
            {Number(data.totals.card_payments ?? 0) > 0 ? (
              <ShiftKpiRow label="بطاقات" value={fmt(data.totals.card_payments ?? 0)} tone="info" />
            ) : null}
            {Number(data.totals.instapay_payments ?? 0) > 0 ? (
              <ShiftKpiRow label="إنستا باي" value={fmt(data.totals.instapay_payments ?? 0)} tone="info" />
            ) : null}
            {Number(data.totals.electronic_wallet_payments ?? 0) > 0 ? (
              <ShiftKpiRow label="محافظ إلكترونية" value={fmt(data.totals.electronic_wallet_payments ?? 0)} />
            ) : null}
            {Number(data.totals.credit_payments ?? 0) > 0 ? (
              <ShiftKpiRow label="مبيعات آجل (إجمالي الفواتير)" value={fmt(data.totals.credit_payments ?? 0)} tone="warning" />
            ) : null}
            {Number(data.totals.layaway_payments ?? 0) > 0 ? (
              <ShiftKpiRow label="مبيعات تقسيط (إجمالي الفواتير)" value={fmt(data.totals.layaway_payments ?? 0)} tone="warning" />
            ) : null}
            {Number(data.totals.debt_collections ?? 0) > 0 ? (
              <ShiftKpiRow label="تحصيل ديون عملاء" value={fmt(data.totals.debt_collections ?? 0)} tone="success" />
            ) : null}
            {Number(data.totals.layaway_collections ?? 0) > 0 ? (
              <ShiftKpiRow label="تحصيل أقساط تقسيط" value={fmt(data.totals.layaway_collections ?? 0)} tone="success" />
            ) : null}
            <ShiftKpiRow label="عدد الفواتير" value={numberText(data.totals.invoice_count)} tone="info" />
          </CollapsibleShiftSection>

          <CollapsibleShiftSection
            title="الفواتير"
            icon="receipt-long"
            count={data.invoices.length}
            summary={data.invoices.length === 0 ? 'فارغ' : fmt(data.totals.gross_sales)}
          >
            {data.invoices.length === 0 ? (
              <AppText style={{ ...textStart, color: c.textMuted }}>لا توجد فواتير في هذه الوردية.</AppText>
            ) : (
              <View style={{ gap: spacing.xs }}>
                {data.invoices.slice(0, 30).map((inv) => {
                  const totalNum = Number(inv.total ?? 0);
                  const paidNum = Number(inv.paid ?? 0);
                  const refundNum = Number(inv.refund_amount ?? 0);
                  const remainingNum = Math.max(0, totalNum - paidNum);
                  return (
                    <View key={inv.id} style={s.invoiceCard}>
                      <View style={s.invoiceTop}>
                        <View style={s.invoiceIdentity}>
                          <AppText style={s.invoiceNumber} numberOfLines={1}>
                            {inv.invoice_number || String(inv.print_sequence ?? inv.id)}
                          </AppText>
                          <AppText style={s.invoiceDate} numberOfLines={1}>
                            {dateText(inv.created_at)}
                          </AppText>
                        </View>
                        <View style={s.invoiceTopEnd}>
                          <AppBadge
                            label={saleStatusLabel(inv.status)}
                            tone={saleStatusBadgeTone(inv.status)}
                          />
                          <AppText style={s.invoiceTotal}>{fmt(inv.total)}</AppText>
                        </View>
                      </View>
                      <View style={s.invoiceMetaGrid}>
                        <View style={s.invoiceMetaCell}>
                          <AppText style={s.invoiceMetaLabel}>العميل</AppText>
                          <AppText style={s.invoiceMetaVal} numberOfLines={1}>
                            {inv.customer_name || 'عميل نقدي'}
                          </AppText>
                        </View>
                        <View style={s.invoiceMetaCell}>
                          <AppText style={s.invoiceMetaLabel}>الدفع</AppText>
                          <AppText style={s.invoiceMetaVal} numberOfLines={1}>
                            {paymentTypeLabel(inv.payment_type)}
                          </AppText>
                        </View>
                        <View style={s.invoiceMetaCell}>
                          <AppText style={s.invoiceMetaLabel}>المدفوع</AppText>
                          <AppText style={[s.invoiceMetaVal, { color: c.success }]} numberOfLines={1}>
                            {fmt(inv.paid)}
                          </AppText>
                        </View>
                        <View style={s.invoiceMetaCell}>
                          <AppText style={s.invoiceMetaLabel}>المتبقي</AppText>
                          <AppText
                            style={[s.invoiceMetaVal, remainingNum > 0 && { color: c.warning }]}
                            numberOfLines={1}
                          >
                            {remainingNum > 0 ? fmt(remainingNum) : '—'}
                          </AppText>
                        </View>
                        {refundNum > 0 ? (
                          <View style={s.invoiceMetaCell}>
                            <AppText style={s.invoiceMetaLabel}>المرتجع</AppText>
                            <AppText style={[s.invoiceMetaVal, { color: c.warning }]} numberOfLines={1}>
                              {fmt(refundNum)}
                            </AppText>
                          </View>
                        ) : null}
                        {inv.cashier_name ? (
                          <View style={s.invoiceMetaCell}>
                            <AppText style={s.invoiceMetaLabel}>الكاشير</AppText>
                            <AppText style={s.invoiceMetaVal} numberOfLines={1}>
                              {inv.cashier_name}
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </CollapsibleShiftSection>

          {data.sold_products.length > 0 ? (
            <CollapsibleShiftSection
              title="المنتجات المباعة"
              icon="inventory-2"
              count={data.sold_products.length}
            >
              {data.sold_products.slice(0, 25).map((p, index) => (
                <View key={p.product_id} style={[index > 0 ? listDivider : undefined, s.tableRow]}>
                  <View style={s.tableRowMain}>
                    <AppText style={s.tableRowTitle} numberOfLines={1}>
                      {p.product_name}
                    </AppText>
                    <AppText style={s.tableRowSub} numberOfLines={1}>
                      {p.category_name
                        ? `${p.category_name} · ${numberText(p.net_quantity)} قطعة`
                        : `${numberText(p.net_quantity)} قطعة`}
                    </AppText>
                  </View>
                  <AppText style={s.tableRowVal}>{fmt(p.net_amount)}</AppText>
                </View>
              ))}
            </CollapsibleShiftSection>
          ) : null}

          {data.refunds.length > 0 ? (
            <CollapsibleShiftSection
              title="المرتجعات"
              icon="undo"
              count={data.refunds.length}
              summary={fmt(shiftRefunds)}
            >
              {data.refunds.map((r, index) => (
                <View key={r.id} style={[index > 0 ? listDivider : undefined, s.tableRow]}>
                  <View style={s.tableRowMain}>
                    <AppText style={s.tableRowTitle} numberOfLines={1}>
                      {r.invoice_number || `#${r.sale_id}`}
                    </AppText>
                    <AppText style={s.tableRowSub} numberOfLines={1}>
                      {[dateText(r.created_at), r.payment_type ? paymentTypeLabel(r.payment_type) : null, r.reason]
                        .filter(Boolean)
                        .join(' · ')}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <AppText style={[s.tableRowVal, { color: c.warning }]}>{fmt(r.amount)}</AppText>
                    <AppBadge label="مرتجع" tone="warning" />
                  </View>
                </View>
              ))}
            </CollapsibleShiftSection>
          ) : null}

          {data.expenses.length > 0 ? (
            <CollapsibleShiftSection
              title="المصروفات"
              icon="receipt"
              count={data.expenses.length}
              summary={fmt(data.totals.total_expenses)}
            >
              <ShiftKpiRow label="إجمالي المصروفات" value={fmt(data.totals.total_expenses)} tone="danger" />
              {data.expenses.map((e, index) => (
                <View key={e.id} style={[index > 0 ? listDivider : undefined, s.tableRow]}>
                  <View style={s.tableRowMain}>
                    <AppText style={s.tableRowTitle} numberOfLines={1}>
                      {e.category_name ?? 'مصروف'}
                    </AppText>
                    <AppText style={s.tableRowSub} numberOfLines={1}>
                      {[e.vault_name, e.note, dateText(e.created_at)].filter(Boolean).join(' · ')}
                    </AppText>
                  </View>
                  <AppText style={[s.tableRowVal, { color: c.danger }]}>{fmt(e.amount)}</AppText>
                </View>
              ))}
            </CollapsibleShiftSection>
          ) : null}

          <CollapsibleShiftSection
            title="الحركات النقدية"
            icon="swap-horiz"
            count={data.cash_movements.length}
          >
            <ShiftKpiRow label="إيداعات نقدية" value={fmt(data.totals.cash_deposits)} tone="success" />
            <ShiftKpiRow label="مسحوبات نقدية" value={fmt(data.totals.cash_withdrawals)} tone="warning" />
            <ShiftKpiRow label="مصروفات نقدية" value={fmt(data.totals.cash_expenses)} tone="warning" />
            {data.cash_movements.map((cm, index) => (
              <View key={String(cm.id)} style={[index > 0 ? listDivider : undefined, s.tableRow]}>
                <View style={s.tableRowMain}>
                  <AppText style={s.tableRowTitle} numberOfLines={1}>
                    {cm.type === 'cash_in' ? 'إيداع' : 'سحب'}
                  </AppText>
                  <AppText style={s.tableRowSub} numberOfLines={1}>
                    {[cm.note, dateText(cm.created_at)].filter(Boolean).join(' · ')}
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <AppText style={s.tableRowVal}>{fmt(cm.amount)}</AppText>
                  <AppBadge
                    label={cm.direction === 'in' ? 'داخل' : 'خارج'}
                    tone={cm.direction === 'in' ? 'success' : 'warning'}
                  />
                </View>
              </View>
            ))}
          </CollapsibleShiftSection>

          <CollapsibleShiftSection
            title="ملخص الإغلاق"
            icon="account-balance-wallet"
            defaultOpen
          >
            <ShiftClosingAmountBanner
              label="إنستا باي"
              value={fmt(data.totals.instapay_payments ?? 0)}
              variant="instapay"
            />
            <ShiftClosingAmountBanner
              label="محافظ إلكترونية"
              value={fmt(data.totals.electronic_wallet_payments ?? 0)}
              variant="ewallet"
            />
            <ShiftClosingAmountBanner
              label="النقد المتوقع"
              value={fmt(effectiveExpectedCash)}
              variant="cash"
            />
            <AppText style={{ ...textStart, color: c.textMuted, fontSize: 11.5 }}>
              نقد الدرج فقط — لا يشمل البطاقات أو المحافظ الإلكترونية أو إنستاباي
            </AppText>
            {effectiveActualCash != null ? (
              <>
                <ShiftKpiRow label="النقد الفعلي" value={fmt(effectiveActualCash)} />
                {Number(data.totals.deposit_amount ?? 0) > 0 ? (
                  <ShiftKpiRow
                    label={
                      data.totals.closing_vault_settlement_direction === 'withdraw'
                        ? 'سحب إغلاق من الخزنة'
                        : 'إيداع إغلاق إلى الخزنة'
                    }
                    value={fmt(data.totals.deposit_amount ?? 0)}
                    tone={data.totals.closing_vault_settlement_direction === 'withdraw' ? 'success' : 'warning'}
                  />
                ) : null}
                <ShiftKpiRow
                  label="الفرق"
                  value={fmt(rawVariance)}
                  tone={variance != null && variance < 0 ? 'danger' : variance != null && variance > 0 ? 'success' : 'default'}
                />
              </>
            ) : null}
          </CollapsibleShiftSection>

          <ShiftSheetFooter>
            <AppButton
              title="طباعة التقرير"
              variant="secondary"
              loading={printing}
              style={{ flex: 1 }}
              onPress={() => void handlePrint()}
            />
            <AppButton title="إغلاق" style={{ flex: 1 }} onPress={onClose} />
          </ShiftSheetFooter>
        </View>
      ) : null}
    </AppBottomSheet>
  );
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    content: { gap: spacing.md, paddingBottom: spacing.xl },
    identityCard: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      borderRadius: radius.xl,
      backgroundColor: c.heroNavy,
      padding: spacing.md,
      ...Platform.select({
        web: { boxShadow: '0 8px 18px -10px rgba(16, 22, 50, 0.35)' },
        ios: {
          shadowColor: c.signatureNavy,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.16,
          shadowRadius: 10,
        },
        android: { elevation: 3 },
        default: {},
      }),
    },
    identityIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.lg,
      backgroundColor: c.brandAccent,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    identityBody: { flex: 1, minWidth: 0, gap: 2 },
    identityBranch: {
      ...textStart,
      fontSize: typography.body,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      color: c.primaryForeground,
    },
    identityMeta: {
      ...textStart,
      fontSize: 11.5,
      fontFamily: fonts.medium,
      color: c.iceSilver,
    },
    statusPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      borderWidth: 1,
      flexShrink: 0,
    },
    statusPillOpen: {
      backgroundColor: c.softSuccess,
      borderColor: c.softSuccessBorder,
    },
    statusPillClosed: {
      backgroundColor: c.surfaceMuted,
      borderColor: c.borderSubtle,
    },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    statusPillText: { fontSize: 11, fontFamily: fonts.bold, fontWeight: '700' },
    overviewSection: {
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
      padding: spacing.md,
      gap: spacing.sm,
    },
    overviewHeading: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    overviewTitle: {
      ...textStart,
      fontSize: typography.body,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      color: c.text,
    },
    overviewHint: {
      ...textStart,
      fontSize: 11,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    countPill: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: c.softPrimary,
      borderWidth: 1,
      borderColor: c.softPrimaryBorder,
    },
    countPillText: {
      fontSize: 11,
      fontFamily: fonts.bold,
      color: c.brandAccent,
    },
    quickGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
    equationRow: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
      paddingVertical: spacing.xs,
    },
    eqChip: {
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      gap: 1,
    },
    eqTotalChip: {
      backgroundColor: c.softPrimary,
      borderColor: c.softPrimaryBorder,
    },
    eqLabel: { fontSize: 9.5, fontFamily: fonts.medium, color: c.textMuted },
    eqVal: { fontSize: 11.5, fontFamily: fonts.extraBold, fontWeight: '800', color: c.text },
    eqOp: { fontSize: 13, fontFamily: fonts.bold, color: c.textMuted },
    infoGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
    tableRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    tableRowMain: { flex: 1, minWidth: 0, gap: 2 },
    tableRowTitle: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
    },
    tableRowSub: {
      ...textStart,
      fontSize: 11,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    tableRowVal: {
      fontSize: typography.body,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      color: c.text,
    },
    invoiceCard: {
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.background,
      padding: spacing.sm,
      gap: spacing.xs,
    },
    invoiceTop: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    invoiceIdentity: { flex: 1, minWidth: 0, gap: 1 },
    invoiceNumber: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      color: c.text,
    },
    invoiceDate: {
      ...textStart,
      fontSize: 10.5,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    invoiceTopEnd: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 0,
    },
    invoiceTotal: {
      fontSize: typography.body,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      color: c.text,
    },
    invoiceMetaGrid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingTop: spacing.xs,
      borderTopWidth: 1,
      borderTopColor: c.borderSubtle,
    },
    invoiceMetaCell: {
      minWidth: 72,
      flexGrow: 1,
      gap: 1,
    },
    invoiceMetaLabel: {
      ...textStart,
      fontSize: 9.5,
      fontFamily: fonts.medium,
      color: c.textCaption,
    },
    invoiceMetaVal: {
      ...textStart,
      fontSize: 11.5,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
    },
  });
}

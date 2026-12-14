import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBadge } from '@/components/ui';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { DenseRow, FinancialValue } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { radius, rowHeight } from '@/constants/spacing';
import { textStyle } from '@/constants/textStyles';
import { dateText, money } from '@/utils/format';
import { paymentTypeLabel } from '@/utils/paymentLabels';
import { saleStatusBadgeTone, saleStatusLabel } from '@/utils/saleStatus';
import type { Sale } from '@/types/api';

type Props = { sale: Sale; onPress?: () => void; selected?: boolean };

function amount(value: unknown): number {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
}

/** Dense sales index row — Stripe/Linear scanning density with non-wrapping LTR invoice code. */
export function SaleInvoiceCard({ sale, onPress, selected }: Props) {
  const c = useColors();
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) => (lang === 'fr' ? fr : lang === 'en' ? en : ar);
  const customer = sale.customer?.name ?? L('عميل نقدي', 'Walk-in customer', 'Client comptoir');
  const total = amount(sale.total);
  const paid = amount(sale.paid);
  const statusKey = String(sale.status ?? '').trim().toLowerCase();
  const isZeroRemainingStatus = statusKey === 'cancelled' || statusKey === 'refunded';
  const remaining = isZeroRemainingStatus ? 0 : Math.max(0, total - paid);
  const hasBalance = remaining > 0.01;
  const rawInvoice = sale.invoice_number || `#${sale.id}`;
  const invoiceDisplay = sale.invoice_number
    ? `\u2066${rawInvoice}\u2069`
    : `${L('فاتورة', 'Invoice', 'Facture')} \u2066${rawInvoice}\u2069`;
  const saleTimestamp = (sale as Sale & { sale_date?: string | null }).sale_date ?? sale.created_at;
  const tone = saleStatusBadgeTone(sale.status);
  const iconBg =
    tone === 'success'
      ? c.softSuccess
      : tone === 'warning'
        ? c.softWarning
        : tone === 'danger'
          ? c.softDanger
          : c.primarySoftMuted;
  const iconFg =
    tone === 'success'
      ? c.success
      : tone === 'warning'
        ? c.warning
        : tone === 'danger'
          ? c.danger
          : c.accent;

  return (
    <DenseRow
      height={rowHeight.operational}
      leading={
        <View style={[styles.iconWell, { backgroundColor: iconBg }]}>
          <AppIcon name="receipt" size={18} color={iconFg} weight="duotone" />
        </View>
      }
      primary={invoiceDisplay}
      primaryNumberOfLines={1}
      secondary={`${customer} · ${dateText(saleTimestamp)}`}
      meta={`${paymentTypeLabel(sale.payment_type)}${
        isZeroRemainingStatus
          ? ''
          : hasBalance
            ? ` · ${L('متبقي', 'Remaining', 'Restant')} ${money(remaining)}`
            : ` · ${L('مسددة', 'Settled', 'Soldée')}`
      }`}
      trailing={
        <View style={styles.trailingCol}>
          <FinancialValue amount={total} currency={L('ج.م', 'EGP', 'EGP')} level="inline" />
          <AppBadge label={saleStatusLabel(sale.status)} tone={tone} dot />
        </View>
      }
      onPress={onPress}
      selected={selected}
    />
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  trailingCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
});

/** Compact trailing block used when OperationalRow is not a fit */
export function SaleAmountBlock({ total, paid, hasBalance }: { total: number; paid: number; hasBalance: boolean }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'flex-end', gap: 2 }}>
      <FinancialValue amount={total} currency="ج.م" level="inline" />
      {paid > 0 && hasBalance ? (
        <AppText style={[textStyle('metadata'), { color: c.textCaption }]} numeric translate={false}>
          {money(paid)}
        </AppText>
      ) : null}
      {!hasBalance ? <AppBadge label="مسددة" tone="success" /> : null}
    </View>
  );
}

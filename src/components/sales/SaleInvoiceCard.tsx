import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBadge } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import { FinancialValue } from '@/components/madar';
import { OperationalRow } from '@/components/madar/OperationalRow';
import { useColors } from '@/hooks/useColors';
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

/** Dense sales index row — Stripe/Linear scanning density. */
export function SaleInvoiceCard({ sale, onPress, selected }: Props) {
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
  const invoice = sale.invoice_number || `${L('فاتورة', 'Invoice', 'Facture')} #${sale.id}`;
  const saleTimestamp = (sale as Sale & { sale_date?: string | null }).sale_date ?? sale.created_at;

  return (
    <OperationalRow
      primary={invoice}
      secondary={`${customer} · ${dateText(saleTimestamp)}`}
      meta={`${paymentTypeLabel(sale.payment_type)}${
        isZeroRemainingStatus
          ? ''
          : hasBalance
            ? ` · ${L('متبقي', 'Remaining', 'Restant')} ${money(remaining)}`
            : ` · ${L('مسددة', 'Settled', 'Soldée')}`
      }`}
      statusLabel={saleStatusLabel(sale.status)}
      statusTone={saleStatusBadgeTone(sale.status)}
      amount={total}
      currency={L('ج.م', 'EGP', 'EGP')}
      onPress={onPress}
      selected={selected}
    />
  );
}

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

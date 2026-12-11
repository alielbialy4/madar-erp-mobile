import type { ComponentProps } from 'react';
import type MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { AppBadge } from '@/components/ui/AppBadge';
import { i18n } from '@/i18n';

type BadgeTone = NonNullable<ComponentProps<typeof AppBadge>['tone']>;
type IconName = keyof typeof MaterialIcons.glyphMap;

const PAYMENT_LABELS: Record<string, { ar: string; en: string; fr: string }> = {
  cash: { ar: 'نقدي', en: 'Cash', fr: 'Espèces' },
  card: { ar: 'بطاقة', en: 'Card', fr: 'Carte' },
  visa: { ar: 'فيزا', en: 'Visa', fr: 'Visa' },
  credit: { ar: 'آجل', en: 'Credit', fr: 'Crédit' },
  wallet: { ar: 'محفظة', en: 'Wallet', fr: 'Portefeuille' },
  electronic_wallet: { ar: 'محفظة إلكترونية', en: 'E-wallet', fr: 'Portefeuille électronique' },
  vodafone_cash: { ar: 'فودافون كاش', en: 'Vodafone Cash', fr: 'Vodafone Cash' },
  instapay: { ar: 'إنستاباي', en: 'InstaPay', fr: 'InstaPay' },
  split: { ar: 'دفع مقسم', en: 'Split payment', fr: 'Paiement fractionné' },
  gift_card: { ar: 'بطاقة هدايا', en: 'Gift card', fr: 'Carte-cadeau' },
  layaway: { ar: 'تقسيط', en: 'Layaway', fr: 'Acompte' },
  test: { ar: 'اختبار', en: 'Test', fr: 'Test' },
  bank: { ar: 'تحويل بنكي', en: 'Bank transfer', fr: 'Virement bancaire' },
  bank_transfer: { ar: 'تحويل بنكي', en: 'Bank transfer', fr: 'Virement bancaire' },
};

const PAYMENT_ICONS: Record<string, IconName> = {
  cash: 'payments',
  card: 'credit-card',
  visa: 'credit-card',
  credit: 'schedule',
  wallet: 'account-balance-wallet',
  electronic_wallet: 'account-balance-wallet',
  vodafone_cash: 'account-balance-wallet',
  instapay: 'bolt',
  split: 'call-split',
  gift_card: 'card-giftcard',
  layaway: 'shopping-cart',
  bank: 'account-balance',
  bank_transfer: 'account-balance',
};

function normalizePaymentKey(type: string): string {
  return type.trim().toLowerCase().replace(/-/g, '_');
}

export function paymentTypeLabel(type: string | null | undefined): string {
  if (!type?.trim()) return '—';
  const key = normalizePaymentKey(type);
  const entry = PAYMENT_LABELS[key];
  if (!entry) return type;
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  if (lang === 'fr') return entry.fr;
  if (lang === 'en') return entry.en;
  return entry.ar;
}

export function paymentTypeIcon(type: string | null | undefined): IconName {
  if (!type?.trim()) return 'payment';
  const key = normalizePaymentKey(type);
  return PAYMENT_ICONS[key] ?? 'payment';
}

export function paymentTypeBadgeTone(type: string | null | undefined): BadgeTone {
  if (!type?.trim()) return 'neutral';
  const key = normalizePaymentKey(type);
  if (key === 'cash') return 'success';
  if (['credit', 'layaway'].includes(key)) return 'warning';
  if (['split', 'gift_card'].includes(key)) return 'info';
  if (['card', 'visa', 'instapay', 'electronic_wallet', 'vodafone_cash', 'wallet', 'bank', 'bank_transfer'].includes(key)) {
    return 'info';
  }
  return 'default';
}

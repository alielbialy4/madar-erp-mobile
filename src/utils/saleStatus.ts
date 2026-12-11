import type { ComponentProps } from 'react';
import type { AppBadge } from '@/components/ui/AppBadge';
import { i18n } from '@/i18n';

type BadgeTone = NonNullable<ComponentProps<typeof AppBadge>['tone']>;

const SALE_STATUS_LABELS: Record<string, { ar: string; en: string; fr: string }> = {
  completed: { ar: 'مكتملة', en: 'Completed', fr: 'Terminée' },
  complete: { ar: 'مكتملة', en: 'Completed', fr: 'Terminée' },
  pending: { ar: 'معلقة', en: 'Pending', fr: 'En attente' },
  refunded: { ar: 'مرجعة', en: 'Refunded', fr: 'Remboursée' },
  partially_refunded: { ar: 'مرجعة جزئياً', en: 'Partially refunded', fr: 'Partiellement remboursée' },
  partial: { ar: 'جزئية', en: 'Partial', fr: 'Partielle' },
  cancelled: { ar: 'ملغاة', en: 'Cancelled', fr: 'Annulée' },
  canceled: { ar: 'ملغاة', en: 'Cancelled', fr: 'Annulée' },
  served: { ar: 'مقدّمة', en: 'Served', fr: 'Servie' },
  preparing: { ar: 'قيد التحضير', en: 'Preparing', fr: 'En préparation' },
  ready: { ar: 'جاهزة', en: 'Ready', fr: 'Prête' },
  void: { ar: 'ملغاة', en: 'Void', fr: 'Annulée' },
  voided: { ar: 'ملغاة', en: 'Voided', fr: 'Annulée' },
  failed: { ar: 'فاشلة', en: 'Failed', fr: 'Échouée' },
  draft: { ar: 'مسودة', en: 'Draft', fr: 'Brouillon' },
  open: { ar: 'مفتوحة', en: 'Open', fr: 'Ouverte' },
  closed: { ar: 'مغلقة', en: 'Closed', fr: 'Fermée' },
  paid: { ar: 'مدفوعة', en: 'Paid', fr: 'Payée' },
  unpaid: { ar: 'غير مدفوعة', en: 'Unpaid', fr: 'Impayée' },
  credit: { ar: 'آجل', en: 'Credit', fr: 'Crédit' },
};

function normalizeStatusKey(status: string): string {
  return status.trim().toLowerCase().replace(/-/g, '_');
}

export function saleStatusLabel(status: string | null | undefined): string {
  if (!status?.trim()) return '—';
  const key = normalizeStatusKey(status);
  const entry = SALE_STATUS_LABELS[key];
  if (!entry) return status;
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  if (lang === 'fr') return entry.fr;
  if (lang === 'en') return entry.en;
  return entry.ar;
}

export function saleStatusBadgeTone(status: string | null | undefined): BadgeTone {
  if (!status?.trim()) return 'neutral';
  const key = normalizeStatusKey(status);
  if (['completed', 'complete', 'paid', 'delivered', 'posted'].includes(key)) return 'success';
  if (['pending', 'partially_refunded', 'partial', 'served', 'preparing', 'ready', 'draft', 'processing'].includes(key)) {
    return 'warning';
  }
  if (['cancelled', 'canceled', 'failed', 'void', 'voided', 'unpaid'].includes(key)) return 'danger';
  if (['refunded'].includes(key)) return 'neutral';
  return 'default';
}

export function shiftStatusLabel(status: string | null | undefined): string {
  if (!status?.trim()) return '—';
  const key = normalizeStatusKey(status);
  if (key === 'open') return 'مفتوحة';
  if (key === 'closed') return 'مغلقة';
  return saleStatusLabel(status);
}

export function shiftStatusBadgeTone(status: string | null | undefined): BadgeTone {
  if (!status?.trim()) return 'neutral';
  const key = normalizeStatusKey(status);
  if (key === 'open') return 'success';
  if (key === 'closed') return 'neutral';
  return saleStatusBadgeTone(status);
}

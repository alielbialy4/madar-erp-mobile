import { i18n } from '@/i18n';
import { asText, dateText, money, numberText } from '@/utils/format';
import type { InventoryListPresetKey } from '@/types/navigation';

const MOVEMENT_TYPE_LABELS_AR: Record<string, string> = {
  sale: 'بيع',
  sale_return: 'مرتجع بيع',
  refund: 'مرتجع بيع',
  purchase: 'شراء',
  purchase_receipt: 'استلام مشتريات',
  purchase_return: 'مرتجع شراء',
  manual_in: 'إدخال يدوي',
  manual_out: 'إخراج يدوي',
  in: 'إدخال مخزني',
  out: 'إخراج مخزني',
  adjustment: 'تسوية مخزون',
  stock_adjustment: 'تسوية مخزون',
  adjustment_in: 'تسوية إضافة',
  adjustment_out: 'تسوية خصم',
  transfer: 'تحويل مخزني',
  stock_transfer: 'تحويل مخزني',
  transfer_in: 'تحويل وارد',
  transfer_out: 'تحويل صادر',
  stock_transfer_in: 'تحويل وارد',
  stock_transfer_out: 'تحويل صادر',
  production: 'أمر إنتاج',
  production_in: 'إنتاج تام',
  production_output: 'إنتاج تام',
  production_out: 'استهلاك إنتاج',
  production_consumption: 'استهلاك تصنيع',
  recipe_consumption: 'استهلاك وصفة',
  opening_stock: 'رصيد افتتاحي',
  opening_balance: 'رصيد افتتاحي',
  stock_count: 'جرد مخزني',
  stock_count_adjustment: 'تسوية جرد',
  waste: 'تالف / هالك',
  damage: 'تالف / هالك',
  expired: 'منتهي الصلاحية',
};

export function inventoryMovementTypeLabel(rawType?: unknown, fallbackLabel?: unknown): string {
  if (typeof fallbackLabel === 'string' && fallbackLabel.trim() && !/^[a-z_]+$/i.test(fallbackLabel.trim())) {
    return fallbackLabel.trim();
  }
  const key = String(rawType ?? '').trim();
  if (!key) return typeof fallbackLabel === 'string' && fallbackLabel.trim() ? fallbackLabel.trim() : 'حركة';
  return MOVEMENT_TYPE_LABELS_AR[key] ?? key;
}

export type InventoryCardModel = {
  title: string;
  subtitle: string;
  meta?: string;
  badgeLabel?: string;
  badgeTone?: 'default' | 'success' | 'warning' | 'danger' | 'info';
};

export function mapInventoryRow(preset: InventoryListPresetKey, row: Record<string, unknown>): InventoryCardModel {
  const lang = (i18n.language || 'ar').slice(0, 2);
  const qtyWord = lang === 'fr' ? 'Qté' : lang === 'en' ? 'Qty' : 'الكمية';
  const stockBadge = (qty: number) =>
    qty <= 0
      ? lang === 'fr'
        ? 'Rupture'
        : lang === 'en'
          ? 'Out'
          : 'نفد'
      : lang === 'fr'
        ? 'En stock'
        : lang === 'en'
          ? 'In stock'
          : 'رصيد';

  switch (preset) {
    case 'balances': {
      const qty = Number(row.quantity ?? 0);
      const product = row.product as Record<string, unknown> | undefined;
      const whName = row.warehouse_name ?? (row.warehouse as Record<string, unknown> | undefined)?.name;
      const subParts = Array.from(
        new Set([whName ? String(whName) : null, row.branch_name ? String(row.branch_name) : null].filter(Boolean)),
      );
      return {
        title: asText(row.product_name ?? product?.name ?? row.name, lang === 'fr' ? 'Produit' : lang === 'en' ? 'Product' : 'منتج'),
        subtitle: subParts.join(' • ') || (lang === 'fr' ? 'Entrepôt' : lang === 'en' ? 'Warehouse' : 'مخزن'),
        meta: `${qtyWord}: ${numberText(qty)}${row.category_name ? ` • ${row.category_name}` : ''}`,
        badgeLabel: lang === 'ar' ? asText(row.balance_status_label_ar, stockBadge(qty)) : stockBadge(qty),
        badgeTone: qty <= 0 ? 'danger' : 'success',
      };
    }
    case 'warehouses': {
      const branch = row.branch as Record<string, unknown> | undefined;
      return {
        title: asText(row.name, 'مخزن'),
        subtitle: [branch?.name, row.code].filter(Boolean).join(' • ') || '—',
        meta: row.status ? `الحالة: ${asText(row.status)}` : undefined,
        badgeLabel: row.is_active === false ? 'غير نشط' : 'نشط',
        badgeTone: row.is_active === false ? 'warning' : 'success',
      };
    }
    case 'movements': {
      const wh = row.warehouse as Record<string, unknown> | undefined;
      const moveLabel = inventoryMovementTypeLabel(
        row.movement_type ?? row.type,
        row.movement_type_label_ar ?? row.movement_type_label,
      );
      return {
        title: asText(row.product_name ?? (row.product as Record<string, unknown> | undefined)?.name ?? moveLabel, 'حركة'),
        subtitle: [
          row.warehouse_name ?? wh?.name,
          row.occurred_at ? dateText(String(row.occurred_at)) : undefined,
        ]
          .filter(Boolean)
          .join(' • '),
        meta: `التغير: ${numberText(row.delta ?? row.quantity ?? 0)}`,
        badgeLabel: moveLabel,
        badgeTone: 'info',
      };
    }
    case 'expiry': {
      const days = Number(row.days_to_expiry ?? 0);
      const expired = row.status === 'expired' || days < 0;
      const wh = row.warehouse as Record<string, unknown> | undefined;
      const statusText =
        expired
          ? 'منتهي'
          : row.status === 'near_expiry'
            ? 'قريب الانتهاء'
            : row.status === 'valid'
              ? 'صالح'
              : 'تنبيه';
      return {
        title: asText(row.product_name ?? (row.product as Record<string, unknown> | undefined)?.name, 'منتج'),
        subtitle: `${asText(row.warehouse_name ?? wh?.name, 'مخزن')} • دفعة ${asText(row.batch_number, '—')}`,
        meta: expired ? 'منتهية' : `متبقي ${numberText(days)} يوم`,
        badgeLabel: statusText,
        badgeTone: expired ? 'danger' : 'warning',
      };
    }
    default:
      return {
        title: asText(
          row.name ?? row.title ?? row.reference_no ?? row.code ?? row.product_name ?? row.id,
          'عنصر',
        ),
        subtitle: [
          row.status_label_ar,
          row.status,
          row.warehouse_name,
          row.branch_name,
          row.created_at ? dateText(String(row.created_at)) : undefined,
        ]
          .filter(Boolean)
          .slice(0, 2)
          .join(' • '),
        meta: rowMetaGeneric(row),
        badgeLabel: row.status ? asText(row.status) : undefined,
        badgeTone: 'default',
      };
  }
}

function rowMetaGeneric(row: Record<string, unknown>): string | undefined {
  const amount = row.total ?? row.amount ?? row.balance;
  if (amount != null) return money(amount);
  const count = row.items_count ?? row.products_count;
  if (count != null) return `${count} عنصر`;
  return undefined;
}

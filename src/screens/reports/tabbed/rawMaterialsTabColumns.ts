import type { ReportColumnDef } from './ReportTableSection';
import { barcodeMeta, moneyMeta, numMeta, textMeta } from '@/utils/reportCells';
import { calendarDateText } from '@/utils/format';

export type RawMaterialsTab = 'stock' | 'low' | 'expiry' | 'purchases';

const dash = (v: unknown) => textMeta(v);
const dateCell = (v: unknown) => (v == null || v === '' ? '—' : calendarDateText(String(v)));

const ROLE_LABELS_AR: Record<string, string> = {
  raw_material: 'خامة أساسية',
  packaging_material: 'مادة تعبئة وتغليف',
  semi_finished: 'نصف مصنّع',
  sellable: 'منتج بيع',
  product: 'منتج',
};

const UNIT_LABELS_AR: Record<string, string> = {
  kg: 'كجم',
  g: 'جم',
  gram: 'جم',
  l: 'لتر',
  liter: 'لتر',
  ml: 'مل',
  pcs: 'قطعة',
  pc: 'قطعة',
  piece: 'قطعة',
  unit: 'وحدة',
  box: 'كرتونة',
  pack: 'عبوة',
};

const roleCell = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) return '—';
  return ROLE_LABELS_AR[s] ?? ROLE_LABELS_AR[s.toLowerCase()] ?? s;
};

const unitCell = (v: unknown) => {
  if (v && typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    const raw = String(obj.name ?? obj.symbol ?? obj.code ?? '').trim();
    return UNIT_LABELS_AR[raw.toLowerCase()] ?? (raw || '—');
  }
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) return '—';
  return UNIT_LABELS_AR[s.toLowerCase()] ?? s;
};

export function rawMaterialsColumns(tab: RawMaterialsTab): ReportColumnDef[] {
  if (tab === 'expiry') {
    return [
      { key: 'name', label: 'الخامة' },
      { key: 'product_role', label: 'النوع', render: roleCell },
      { key: 'batch_number', label: 'الدفعة', render: dash },
      { key: 'expiry_date', label: 'الانتهاء', render: dateCell },
      { key: 'stock_quantity', label: 'الرصيد', align: 'end', render: (v) => numMeta(v) },
    ];
  }
  if (tab === 'purchases') {
    return [
      { key: 'raw_material', label: 'الخامة' },
      { key: 'product_role', label: 'النوع', render: roleCell },
      { key: 'supplier', label: 'المورد', render: dash },
      { key: 'purchased_qty', label: 'الكمية المشتراة', align: 'end', render: (v) => numMeta(v) },
      { key: 'total_cost', label: 'إجمالي التكلفة', align: 'end', render: (v) => moneyMeta(v) },
      { key: 'last_purchase_date', label: 'آخر شراء', render: dateCell },
    ];
  }
  if (tab === 'low') {
    return [
      { key: 'name', label: 'الخامة' },
      { key: 'barcode', label: 'الباركود', render: (v) => barcodeMeta(v) },
      { key: 'product_role', label: 'النوع', render: roleCell },
      { key: 'unit', label: 'الوحدة', render: unitCell },
      { key: 'stock_quantity', label: 'الرصيد', align: 'end', render: (v) => numMeta(v) },
      { key: 'min_stock_alert', label: 'حد التنبيه', align: 'end', render: (v) => numMeta(v) },
      { key: 'stock_value', label: 'القيمة', align: 'end', render: (v) => moneyMeta(v) },
      { key: 'preferred_supplier', label: 'المورد', render: dash },
    ];
  }
  return [
    { key: 'name', label: 'الخامة' },
    { key: 'barcode', label: 'الباركود', render: (v) => barcodeMeta(v) },
    { key: 'product_role', label: 'النوع', render: roleCell },
    { key: 'unit', label: 'الوحدة', render: unitCell },
    { key: 'stock_quantity', label: 'الرصيد', align: 'end', render: (v) => numMeta(v) },
    { key: 'min_stock_alert', label: 'حد التنبيه', align: 'end', render: (v) => numMeta(v) },
    { key: 'stock_value', label: 'القيمة', align: 'end', render: (v) => moneyMeta(v) },
    { key: 'preferred_supplier', label: 'المورد', render: dash },
  ];
}

export function rawMaterialsKpis(tab: RawMaterialsTab) {
  if (tab === 'low') {
    return [
      { key: 'low_product_count', label: 'خامات منخفضة', format: 'number' as const, tone: 'warning' as const },
      { key: 'total_stock_quantity', label: 'إجمالي الكمية', format: 'number' as const },
      { key: 'total_shortfall', label: 'إجمالي العجز', format: 'number' as const },
      { key: 'total_stock_value', label: 'قيمة المنخفض', format: 'money' as const, tone: 'primary' as const },
    ];
  }
  if (tab === 'expiry') {
    return [
      { key: 'product_count', label: 'عدد الخامات', format: 'number' as const },
      { key: 'batch_line_count', label: 'عدد الدفعات', format: 'number' as const },
      { key: 'expiring_soon_count', label: 'قريبة الانتهاء', format: 'number' as const, tone: 'warning' as const },
      { key: 'expiring_soon_qty', label: 'كمية قريبة الانتهاء', format: 'number' as const, tone: 'warning' as const },
      { key: 'total_stock_quantity', label: 'إجمالي الكمية', format: 'number' as const },
    ];
  }
  if (tab === 'purchases') {
    return [
      { key: 'product_count', label: 'عدد الخامات المشتراة', format: 'number' as const },
      { key: 'purchased_qty', label: 'الكمية المشتراة', format: 'number' as const },
      { key: 'total_cost', label: 'إجمالي التكلفة', format: 'money' as const, tone: 'primary' as const },
      { key: 'supplier_count', label: 'عدد الموردين', format: 'number' as const },
    ];
  }
  return [
    { key: 'product_count', label: 'عدد الخامات', format: 'number' as const },
    { key: 'total_stock_quantity', label: 'إجمالي الكمية', format: 'number' as const },
    { key: 'total_stock_value', label: 'إجمالي القيمة', format: 'money' as const, tone: 'primary' as const },
  ];
}

export function rawMaterialsEmptyMessage(tab: RawMaterialsTab): string {
  if (tab === 'low') return 'لا توجد خامات منخفضة المخزون.';
  if (tab === 'expiry') return 'لا توجد دفعات خامات مطابقة.';
  if (tab === 'purchases') return 'لا توجد مشتريات خامات في الفترة المحددة.';
  return 'لا توجد خامات مطابقة للفلاتر.';
}

export const RAW_MATERIALS_TABS: { id: RawMaterialsTab; label: string }[] = [
  { id: 'stock', label: 'المخزون' },
  { id: 'low', label: 'منخفض' },
  { id: 'expiry', label: 'الصلاحية' },
  { id: 'purchases', label: 'المشتريات' },
];

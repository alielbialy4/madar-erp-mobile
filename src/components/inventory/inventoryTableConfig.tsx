import React from 'react';
import { AppBadge } from '@/components/ui';
import type { DashboardTableColumn } from '@/components/dashboard/DashboardDataTable';
import type { InventoryListSurface } from '@/components/inventory/inventoryListPresets';
import { docRowMeta, docRowSubtitle, docRowTitle } from '@/components/inventory/inventoryDocRow';
import { inventoryMovementTypeLabel } from '@/components/inventory/inventoryRowUtils';
import { asText, dateText, numberText } from '@/utils/format';

export type InventoryTableConfig = {
  columns: DashboardTableColumn[];
  mapRow: (row: Record<string, unknown>) => Record<string, React.ReactNode>;
  minWidth?: number;
};

export function getInventoryTableConfig(surface: InventoryListSurface): InventoryTableConfig | null {
  switch (surface) {
    case 'warehouses':
      return {
        minWidth: 680,
        columns: [
          { key: 'name', label: 'المخزن', flex: 2 },
          { key: 'code', label: 'الكود', width: 108 },
          { key: 'branch', label: 'الفرع', flex: 1.3 },
          { key: 'location', label: 'الموقع', flex: 1.1 },
          { key: 'status', label: 'الحالة', width: 96 },
        ],
        mapRow: (row) => {
          const active = row.status !== 'inactive';
          const branch = row.branch as Record<string, unknown> | undefined;
          const rawCode = asText(row.code, '—');
          return {
            name: asText(row.name, '—'),
            code: rawCode !== '—' ? `\u2066${rawCode}\u2069` : '—',
            branch: asText(branch?.name, 'غير مرتبط'),
            location: asText(row.location, '—'),
            status: <AppBadge label={active ? 'نشط' : 'غير نشط'} tone={active ? 'success' : 'warning'} dot />,
          };
        },
      };
    case 'balances':
      return {
        minWidth: 720,
        columns: [
          { key: 'product', label: 'المنتج', flex: 2 },
          { key: 'warehouse', label: 'المخزن', flex: 1.3 },
          { key: 'qty', label: 'الكمية', align: 'end', width: 88 },
          { key: 'category', label: 'التصنيف', flex: 1 },
          { key: 'status', label: 'الحالة', width: 96 },
        ],
        mapRow: (row) => {
          const qty = Number(row.quantity ?? 0);
          const product = row.product as Record<string, unknown> | undefined;
          return {
            product: asText(row.product_name ?? product?.name, '—'),
            warehouse: asText(row.warehouse_name ?? (row.warehouse as Record<string, unknown> | undefined)?.name, '—'),
            qty: `\u2066${numberText(qty)}\u2069`,
            category: asText(row.category_name, '—'),
            status: (
              <AppBadge
                label={asText(row.balance_status_label_ar, qty <= 0 ? 'نفد' : 'متوفر')}
                tone={qty <= 0 ? 'danger' : 'success'}
                dot
              />
            ),
          };
        },
      };
    case 'movements':
      return {
        minWidth: 760,
        columns: [
          { key: 'product', label: 'المنتج', flex: 1.6 },
          { key: 'type', label: 'نوع الحركة', width: 112 },
          { key: 'warehouse', label: 'المخزن', flex: 1.2 },
          { key: 'delta', label: 'التغير', align: 'end', width: 88 },
          { key: 'date', label: 'التاريخ', flex: 1.1 },
        ],
        mapRow: (row) => {
          const wh = row.warehouse as Record<string, unknown> | undefined;
          const fromWh = row.from_warehouse as Record<string, unknown> | undefined;
          const toWh = row.to_warehouse as Record<string, unknown> | undefined;
          const rawDelta = Number(row.delta ?? row.quantity ?? 0);
          const signedDelta = rawDelta > 0 ? `+${numberText(rawDelta)}` : numberText(rawDelta);
          return {
            product: asText(row.product_name ?? (row.product as Record<string, unknown> | undefined)?.name, '—'),
            type: (
              <AppBadge
                label={inventoryMovementTypeLabel(row.movement_type ?? row.type, row.movement_type_label_ar)}
                tone={rawDelta > 0 ? 'success' : rawDelta < 0 ? 'warning' : 'default'}
              />
            ),
            warehouse: asText(
              row.warehouse_name ?? wh?.name ?? fromWh?.name ?? toWh?.name,
              '—',
            ),
            delta: (
              <AppBadge
                label={`\u2066${signedDelta}\u2069`}
                tone={rawDelta > 0 ? 'success' : rawDelta < 0 ? 'danger' : 'default'}
              />
            ),
            date: row.occurred_at ? dateText(String(row.occurred_at)) : '—',
          };
        },
      };
    case 'expiry':
      return {
        minWidth: 700,
        columns: [
          { key: 'product', label: 'المنتج', flex: 1.6 },
          { key: 'batch', label: 'الدفعة', width: 104 },
          { key: 'warehouse', label: 'المخزن', flex: 1.2 },
          { key: 'days', label: 'متبقي', align: 'end', width: 84 },
          { key: 'status', label: 'الحالة', width: 96 },
        ],
        mapRow: (row) => {
          const days = Number(row.days_to_expiry ?? 0);
          const expired = row.status === 'expired' || days < 0;
          const batchStr = asText(row.batch_number, '—');
          return {
            product: asText(row.product_name ?? (row.product as Record<string, unknown> | undefined)?.name, '—'),
            batch: batchStr !== '—' ? `\u2066${batchStr}\u2069` : '—',
            warehouse: asText(row.warehouse_name ?? (row.warehouse as Record<string, unknown> | undefined)?.name, '—'),
            days: expired ? 'منتهي' : `${numberText(days)} يوم`,
            status: (
              <AppBadge label={expired ? 'منتهي' : 'تنبيه'} tone={expired ? 'danger' : 'warning'} dot />
            ),
          };
        },
      };
    case 'products':
      return {
        minWidth: 680,
        columns: [
          { key: 'product', label: 'المنتج', flex: 2 },
          { key: 'barcode', label: 'الباركود', width: 128 },
          { key: 'warehouse', label: 'المخزن', flex: 1.2 },
          { key: 'qty', label: 'الكمية', align: 'end', width: 84 },
          { key: 'status', label: 'الحالة', width: 96 },
        ],
        mapRow: (row) => {
          const status = String(row.status ?? '');
          const qty = Number(row.quantity ?? 0);
          const rawBarcode = asText(row.barcode, '—');
          return {
            product: asText(row.name ?? row.product_name, '—'),
            barcode: rawBarcode !== '—' ? `\u2066${rawBarcode}\u2069` : '—',
            warehouse: asText(row.warehouse_name, '—'),
            qty: `\u2066${numberText(qty)}\u2069`,
            status: (
              <AppBadge
                label={status === 'out' || status === 'out_of_stock' ? 'نفد' : status === 'low' || status === 'low_stock' ? 'منخفض' : 'متوفر'}
                tone={status === 'out' || status === 'out_of_stock' ? 'danger' : status === 'low' || status === 'low_stock' ? 'warning' : 'success'}
                dot
              />
            ),
          };
        },
      };
    case 'transfers':
      return docTableConfig('تحويل', (row) => ({
        title: `${asText(row.from_warehouse_name, 'من')} → ${asText(row.to_warehouse_name, 'إلى')}`,
        badgeTone: row.status === 'completed' ? 'success' : 'info',
      }));
    case 'adjustments':
      return docTableConfig('تسوية', (row) => ({
        title: docRowTitle(row, 'تسوية'),
        badgeTone: row.status === 'posted' ? 'success' : 'warning',
      }));
    case 'stockCounts':
      return docTableConfig('جرد', (row) => ({
        title: docRowTitle(row, 'جرد'),
        badgeTone: row.status === 'posted' ? 'success' : 'warning',
      }));
    case 'reorderRules':
      return {
        minWidth: 620,
        columns: [
          { key: 'product', label: 'المنتج', flex: 2 },
          { key: 'threshold', label: 'الحد', align: 'end', width: 72 },
          { key: 'reorder_to', label: 'إعادة إلى', align: 'end', width: 88 },
          { key: 'status', label: 'الحالة', width: 88 },
        ],
        mapRow: (row) => {
          const product = row.product as Record<string, unknown> | undefined;
          const active = row.is_active !== false;
          return {
            product: asText(row.product_name ?? product?.name, '—'),
            threshold: numberText(row.threshold),
            reorder_to: numberText(row.reorder_to),
            status: <AppBadge label={active ? 'نشط' : 'معطّل'} tone={active ? 'success' : 'warning'} />,
          };
        },
      };
    case 'requisitions':
      return docTableConfig('طلب', (row) => ({
        title: docRowTitle(row, 'طلب'),
        badgeTone: 'info',
      }));
    default:
      return null;
  }
}

function docTableConfig(
  fallback: string,
  extra?: (row: Record<string, unknown>) => { title?: string; badgeTone?: 'default' | 'success' | 'warning' | 'danger' | 'info' },
): InventoryTableConfig {
  return {
    minWidth: 640,
    columns: [
      { key: 'ref', label: 'المرجع', flex: 1.4 },
      { key: 'detail', label: 'التفاصيل', flex: 2 },
      { key: 'meta', label: 'القيمة', align: 'end', width: 88 },
      { key: 'status', label: 'الحالة', width: 96 },
    ],
    mapRow: (row) => {
      const tone = extra?.(row).badgeTone ?? 'default';
      return {
        ref: extra?.(row).title ?? docRowTitle(row, fallback),
        detail: docRowSubtitle(row),
        meta: docRowMeta(row) ?? '—',
        status: <AppBadge label={String(row.status_label_ar ?? row.status ?? '—')} tone={tone} />,
      };
    },
  };
}

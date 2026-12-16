import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalizeRawMaterialsReport } from './inventoryReportNormalizers';
import { getProductPrices } from '../components/products/productUtils';
import { buildRecipeCostingFields } from '../components/products/productDetailSections';
import type { Product } from '../types/api';

// 1. OMX-DEF-019: RawMaterialsReport summary & by_role mapping
const rawStockReport = normalizeRawMaterialsReport(
  {
    meta: { tab: 'stock' },
    summary: { product_count: 4, total_stock_quantity: 12.5, total_stock_value: 450 },
    by_role: [{ product_role: 'raw_material', product_count: 4, stock_quantity: 12.5, stock_value: 450 }],
    rows: [{ product_id: 1, name: 'لحم بقري مفروم' }],
  },
  'stock',
);
assert.equal(rawStockReport.summary.item_count, 4);
assert.equal(rawStockReport.summary.total_qty, 12.5);
assert.equal(rawStockReport.summary.total_value, 450);
assert.equal((rawStockReport.by_role?.[0] as Record<string, unknown>).role, 'خامات');
assert.equal((rawStockReport.by_role?.[0] as Record<string, unknown>).total_value, 450);

// 2. OMX-DEF-020: Price-defining option product price + recipe margin calculation
const mandiProduct = {
  id: 9,
  name: 'مندي لحم أوميجا',
  selling_price: 0,
  cost_price: 0,
  inventory_mode: 'recipe_product',
  option_groups: [
    {
      id: 1,
      title: 'الحجم',
      selection_type: 'single',
      pricing_type: 'per_option',
      price_behavior: 'defines_base_price',
      is_required: true,
      is_active: true,
      options: [
        { id: 1, name: 'نفر فردي', price: 220, is_active: true },
        { id: 2, name: 'صينية عائلي', price: 420, is_active: true },
      ],
    },
  ],
  recipe_costing: {
    recipe_cost: 80,
    sale_price: 0,
    gross_margin: -80,
    margin_percentage: null,
  },
} as unknown as Product;

const priceSummary = getProductPrices(mandiProduct);
assert.equal(priceSummary.display, 220);
assert.equal(priceSummary.rangeMax, 420);

const costingFields = buildRecipeCostingFields(mandiProduct);
const saleField = costingFields.find((f) => f.label.includes('سعر البيع'));
const marginField = costingFields.find((f) => f.label === 'هامش إجمالي');
const pctField = costingFields.find((f) => f.label === 'نسبة الهامش');
assert.ok(saleField && saleField.value.includes('220') && saleField.value.includes('420'));
assert.ok(marginField && marginField.value.startsWith('140'));
assert.equal(pctField?.value, '63.6');

// 3. OMX-DEF-021: InventoryProducts out_of_stock/low_stock/non-stock badge mapping
const tableConfigSrc = readFileSync(resolve(__dirname, '../components/inventory/inventoryTableConfig.tsx'), 'utf8');
const invProductsSrc = readFileSync(resolve(__dirname, '../screens/inventory/InventoryProductsScreen.tsx'), 'utf8');
const listShellSrc = readFileSync(resolve(__dirname, '../components/inventory/InventoryListShell.tsx'), 'utf8');
assert.match(tableConfigSrc, /out_of_stock/);
assert.match(tableConfigSrc, /low_stock/);
assert.match(tableConfigSrc, /غير مخزني/);
assert.match(invProductsSrc, /out_of_stock/);
assert.match(listShellSrc, /mountedFocusRef/);

console.log('cycle09ProductsAndReportsFix.spec.ts: OK');

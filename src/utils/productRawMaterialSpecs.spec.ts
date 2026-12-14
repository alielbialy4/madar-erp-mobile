import assert from 'node:assert/strict';
import { buildProductFormData } from '@/api/formData';
import { buildRawMaterialSpecs } from './productRawMaterialSpecs';
import { isValidOptionalUnitSellingPrice } from './productUnitPrice';

function run(): void {
  const specs = buildRawMaterialSpecs(
    {
      brand: 'Old brand',
      production_date: '2026-01-01',
      quality_code: 'QA-731',
      legacy_note: 'Keep this',
    },
    {
      brand: null,
      grade: 'A',
      origin: null,
      production_date: null,
      expiry_date: null,
      shelf_life_months: 0,
    },
  );

  assert.deepEqual(specs, {
    quality_code: 'QA-731',
    legacy_note: 'Keep this',
    brand: null,
    grade: 'A',
    origin: null,
    production_date: null,
    expiry_date: null,
    shelf_life_months: 0,
  });

  const formData = buildProductFormData({
    name: 'Material',
    cost_price: 0,
    selling_price: 0,
    min_stock_alert: 0,
    storage_type: null,
    preferred_supplier_id: null,
    default_warehouse_id: null,
    default_shelf_life_days: 0,
    specs: { brand: null, shelf_life_months: 0, omitted: undefined },
    units: [
      { name: 'Piece', factor_to_base: 1, is_base: true, selling_price: null },
      { name: 'Box', factor_to_base: 12, is_base: false, selling_price: 0 },
    ],
  }, true);

  assert.equal(formData.get('_method'), 'PUT');
  assert.equal(formData.get('storage_type'), '');
  assert.equal(formData.get('preferred_supplier_id'), '');
  assert.equal(formData.get('default_warehouse_id'), '');
  assert.equal(formData.get('default_shelf_life_days'), '0');
  assert.equal(formData.get('specs[brand]'), '');
  assert.equal(formData.get('specs[shelf_life_months]'), '0');
  assert.equal(formData.has('specs[omitted]'), false);
  assert.equal(formData.get('cost_price'), '0');
  assert.equal(formData.get('selling_price'), '0');
  assert.equal(formData.get('units[0][selling_price]'), '');
  assert.equal(formData.get('units[1][selling_price]'), '0');
  assert.equal(isValidOptionalUnitSellingPrice(null), true);
  assert.equal(isValidOptionalUnitSellingPrice(''), true);
  assert.equal(isValidOptionalUnitSellingPrice('0'), true);
  assert.equal(isValidOptionalUnitSellingPrice('2.50'), true);
  assert.equal(isValidOptionalUnitSellingPrice('-1'), false);
  assert.equal(isValidOptionalUnitSellingPrice('1.234'), false);
  assert.equal(isValidOptionalUnitSellingPrice('invalid'), false);
}

run();
console.log('Product raw-material parity contract passed.');

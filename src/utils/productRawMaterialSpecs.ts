import type { ProductPayload } from '@/types/api';

const MOBILE_EDITED_RAW_MATERIAL_SPEC_KEYS = new Set([
  'brand',
  'grade',
  'origin',
  'production_date',
  'expiry_date',
  'shelf_life_months',
]);

export type RawMaterialSpecEdits = Pick<
  NonNullable<ProductPayload['specs']>,
  'brand' | 'grade' | 'origin' | 'production_date' | 'expiry_date' | 'shelf_life_months'
>;

/** Keep server-owned spec keys while replacing the fields edited by this form. */
export function buildRawMaterialSpecs(
  existing: unknown,
  edits: RawMaterialSpecEdits,
): NonNullable<ProductPayload['specs']> {
  const preserved: NonNullable<ProductPayload['specs']> = {};

  if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
    for (const [key, value] of Object.entries(existing)) {
      if (MOBILE_EDITED_RAW_MATERIAL_SPEC_KEYS.has(key)) continue;
      if (value === null || typeof value === 'string' || typeof value === 'number') {
        preserved[key] = value;
      }
    }
  }

  return { ...preserved, ...edits };
}

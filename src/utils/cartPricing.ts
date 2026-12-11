import type { CartLineSelectedOption, Product, ProductSalesChannelPrice } from '@/types/api';
import type { CartLine } from '@/utils/cartLine';
import { effectiveCatalogUnitPrice } from '@/utils/productPromotions';
import { unitSellingPrice } from '@/utils/posUnitPrice';

export function computeOptionsPrice(opts?: CartLineSelectedOption[]): number {
  if (!opts || opts.length === 0) return 0;
  let total = 0;
  for (const g of opts) {
    if (g.price_behavior === 'defines_base_price') continue;
    if (!g.options || g.options.length === 0) continue;
    if (g.pricing_type === 'group_price') {
      total += Number(g.group_price ?? 0) || 0;
    } else if (g.pricing_type === 'per_option') {
      for (const o of g.options) total += Number(o.option_price ?? 0) || 0;
    }
  }
  return Math.round(total * 100) / 100;
}

export function lineUnitPriceWithOptions(line: CartLine): number {
  return unitPriceWithOptions(line.unit_price, line.selected_options);
}

/** Same unit-price composition used by cart lines and the modifier preview. */
export function unitPriceWithOptions(baseUnitPrice: number, opts?: CartLineSelectedOption[]): number {
  const definedBasePrice = opts
    ?.find((group) => group.price_behavior === 'defines_base_price')
    ?.options[0]?.option_price ?? 0;
  return Math.round((Number(baseUnitPrice || 0) + Number(definedBasePrice || 0) + computeOptionsPrice(opts)) * 100) / 100;
}

export function cartLineGross(line: CartLine): number {
  return Math.max(0, Math.round((lineUnitPriceWithOptions(line) * line.quantity - (line.discount || 0)) * 100) / 100);
}

function applySalesChannelV1BasePrice(
  amount: number,
  channel: ProductSalesChannelPrice,
  allowExactPrice: boolean,
): number {
  if (allowExactPrice && channel.exact_price != null) {
    return Math.round(Number(channel.exact_price) * 100) / 100;
  }
  const markedUp = Number(amount) * (1 + Math.max(0, Number(channel.markup_percent ?? 0) || 0) / 100);
  const increment = Math.max(0, Number(channel.rounding_increment ?? 0) || 0);
  if (increment <= 0) return Math.round(markedUp * 100) / 100;
  const ratio = markedUp / increment;
  const mode = channel.rounding_mode ?? 'nearest';
  const units =
    mode === 'up'
      ? Math.ceil(ratio - 0.00000001)
      : mode === 'down'
        ? Math.floor(ratio + 0.00000001)
        : Math.floor(ratio + 0.5);
  return Math.round(units * increment * 100) / 100;
}

function scaleBySaleUnitFactor(product: Product, baseAmount: number, unitId?: number | null): number {
  const units = product.units ?? [];
  if (units.length === 0) return Math.round(baseAmount * 100) / 100;
  const baseUnit = units.find((u) => u.is_base) ?? units[0];
  const saleUnit = unitId != null ? units.find((u) => Number(u.id) === Number(unitId)) ?? baseUnit : baseUnit;
  if (!baseUnit || !saleUnit) return Math.round(baseAmount * 100) / 100;
  const baseFactor = Number(baseUnit.factor_to_base);
  const saleFactor = Number(saleUnit.factor_to_base);
  const safeBase = Number.isFinite(baseFactor) && baseFactor > 0 ? baseFactor : 1;
  const safeSale = Number.isFinite(saleFactor) && saleFactor > 0 ? saleFactor : 1;
  return Math.round(baseAmount * (safeSale / safeBase) * 100) / 100;
}

/**
 * Rebuild selected option snapshots from the authoritative product graph by option IDs
 * so changing sale unit or sales channel never double-scales a previously scaled option_price.
 */
export function resolveSelectedOptionsForProduct(
  product: Product,
  selectedOptions?: CartLineSelectedOption[] | null,
): CartLineSelectedOption[] {
  if (!selectedOptions?.length) return [];
  return selectedOptions.map((selectedGroup) => {
    const group = product.option_groups?.find(
      (candidate) => Number(candidate.id) === Number(selectedGroup.product_option_group_id),
    );
    if (!group) return selectedGroup;
    const groupPrice = group.group_price != null ? Number(group.group_price) || 0 : undefined;
    const behavior = group.price_behavior ?? selectedGroup.price_behavior ?? 'additive';
    return {
      product_option_group_id: Number(group.id),
      group_title: group.title,
      pricing_type: group.pricing_type,
      price_behavior: behavior,
      group_price: groupPrice,
      options: selectedGroup.options.map((selOpt, idx) => {
        const catalogOpt = group.options?.find((o) => Number(o.id) === Number(selOpt.product_option_id));
        const rawPrice = catalogOpt != null ? Number(catalogOpt.price ?? 0) || 0 : Number(selOpt.option_price ?? 0) || 0;
        return {
          product_option_id: Number(selOpt.product_option_id),
          name: catalogOpt?.name ?? selOpt.name,
          option_price: rawPrice,
          applied_price:
            behavior === 'defines_base_price' || group.pricing_type === 'free'
              ? 0
              : group.pricing_type === 'group_price'
                ? idx === 0
                  ? groupPrice ?? 0
                  : 0
                : rawPrice,
        };
      }),
    };
  });
}

/**
 * Mirror of Web `buildCatalogLinePricing` (`src/pages/POS/posUtils.ts:423-490`) &
 * Backend `PosSaleService::buildCatalogLinePricing()`.
 *
 * When a `defines_base_price` option is selected, its catalog `option.price` REPLACES
 * `product.selling_price` (never adds `product.selling_price + definedBasePrice`!).
 * Returns normalized `{ lineUnitPrice, selectedOptions, fullUnitPrice }` compatible with
 * Mobile `CartLine` (`lineUnitPriceWithOptions(line) === fullUnitPrice`).
 */
export function buildCatalogLinePricing(
  product: Product,
  variantId?: string | null,
  unitId?: number | null,
  selectedOptions?: CartLineSelectedOption[] | null,
  salesChannelId?: string | null,
): {
  /** Value stored on `CartLine.unit_price` (excludes `selected_options` contribution). */
  lineUnitPrice: number;
  /** Total per-unit price including `defines_base_price` replacement and additive modifiers. */
  fullUnitPrice: number;
  /** Base unit price before additive modifiers. */
  baseUnitPrice: number;
  /** Additive modifiers per-unit total. */
  optionsUnitPrice: number;
  /** Normalized `selected_options` ready to store on `CartLine.selected_options`. */
  selectedOptions: CartLineSelectedOption[] | undefined;
  /** Signed channel quote metadata when `salesChannelId` is active. */
  channelPriceToken: string | null;
  channelPricingVersion: number | null;
} {
  const canonicalOptions = resolveSelectedOptionsForProduct(product, selectedOptions);
  const priceDefiningGroup = canonicalOptions.find(
    (group) => group.price_behavior === 'defines_base_price' && group.options.length > 0,
  );
  const definedRawPrice = priceDefiningGroup ? Number(priceDefiningGroup.options[0]?.option_price ?? 0) || 0 : null;
  const channel = salesChannelId ? product.sales_channel_pricing?.[salesChannelId] : undefined;
  const variant = variantId ? product.variants?.find((v) => String(v.id) === String(variantId)) : undefined;
  const variantAdditional = Number(variant?.additional_price ?? 0) || 0;

  let baseUnitPrice: number;
  let scaledDefinedChoicePrice = 0;

  if (channel) {
    const channelBase =
      definedRawPrice == null
        ? Math.round((Number(channel.price ?? effectiveCatalogUnitPrice(product)) || 0) * 100) / 100
        : applySalesChannelV1BasePrice(definedRawPrice, channel, false);
    baseUnitPrice = scaleBySaleUnitFactor(product, Math.max(0, channelBase + variantAdditional), unitId);
    if (definedRawPrice != null) {
      scaledDefinedChoicePrice = scaleBySaleUnitFactor(product, Math.max(0, channelBase), unitId);
    }
  } else if (definedRawPrice != null) {
    baseUnitPrice = scaleBySaleUnitFactor(product, Math.max(0, definedRawPrice + variantAdditional), unitId);
    scaledDefinedChoicePrice = scaleBySaleUnitFactor(product, Math.max(0, definedRawPrice), unitId);
  } else {
    baseUnitPrice = unitSellingPrice(product, variantId, unitId);
  }

  const normalizedOptions: CartLineSelectedOption[] | undefined =
    canonicalOptions.length > 0
      ? canonicalOptions.map((group) =>
          group.price_behavior === 'defines_base_price'
            ? {
                ...group,
                options: group.options.map((opt, idx) => ({
                  ...opt,
                  option_price: idx === 0 ? scaledDefinedChoicePrice : 0,
                  applied_price: 0,
                })),
              }
            : group,
        )
      : undefined;

  // Store only the residual (e.g. scaled variant delta when defines_base_price is active,
  // or full baseUnitPrice when no defines_base_price group is active) on `line.unit_price`,
  // so `unitPriceWithOptions(line.unit_price, line.selected_options)` equals `baseUnitPrice + optionsUnitPrice`.
  const lineUnitPrice =
    definedRawPrice != null
      ? Math.max(0, Math.round((baseUnitPrice - scaledDefinedChoicePrice) * 100) / 100)
      : baseUnitPrice;
  const optionsUnitPrice = computeOptionsPrice(normalizedOptions);
  const fullUnitPrice = Math.round((baseUnitPrice + optionsUnitPrice) * 100) / 100;

  return {
    lineUnitPrice,
    fullUnitPrice,
    baseUnitPrice,
    optionsUnitPrice,
    selectedOptions: normalizedOptions,
    channelPriceToken: channel?.token ?? null,
    channelPricingVersion: channel?.pricing_version ?? null,
  };
}

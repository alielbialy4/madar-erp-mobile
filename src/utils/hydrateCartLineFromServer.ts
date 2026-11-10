import type { CartLineSelectedOption } from '@/types/api';
import type { CartLine } from '@/utils/cartLine';

/**
 * Convert a server/web cart line (inclusive unit_price + option snapshots)
 * into mobile CartLine shape (base unit_price + option prices recomposed later).
 * Mirrors dining `saleToCartLines` option split semantics.
 */
export function hydrateCartLineFromServerItem(item: Record<string, unknown>, fallbackName?: string): CartLine {
  const selected_options = item.selected_options as CartLineSelectedOption[] | undefined;
  const optionExtras = (selected_options ?? []).reduce((sum, group) => {
    if (group.price_behavior === 'defines_base_price') return sum;
    return (
      sum +
      group.options.reduce((groupSum, option) => {
        const applied =
          option.applied_price == null ? Number(option.option_price ?? 0) : Number(option.applied_price);
        return groupSum + (Number.isFinite(applied) ? applied : 0);
      }, 0)
    );
  }, 0);
  const persisted = Number(item.unit_price) || 0;
  const product = item.product as { name?: string } | undefined;

  return {
    product_id: Number(item.product_id),
    product_name: String(product?.name ?? item.product_name ?? fallbackName ?? `منتج #${item.product_id}`),
    quantity: Number(item.quantity) || 1,
    unit_price: Math.max(0, persisted - optionExtras),
    discount: Number(item.discount) || 0,
    unit_id: item.unit_id != null ? Number(item.unit_id) : null,
    variant_id: item.variant_id != null ? String(item.variant_id) : null,
    variant_name: item.variant_name != null ? String(item.variant_name) : null,
    notes: item.notes != null ? String(item.notes) : undefined,
    selected_options: selected_options?.map((group) =>
      group.price_behavior === 'defines_base_price'
        ? { ...group, options: group.options.map((option) => ({ ...option, option_price: 0 })) }
        : group,
    ),
  };
}

import { del, get, post, put } from './client';

export type SalesChannelSettingsRow = {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  branch_settings: {
    is_enabled: boolean;
    markup_percent: number;
    rounding_increment: number;
    rounding_mode: 'nearest' | 'up' | 'down';
    requires_external_reference: boolean;
    delivery_responsibility: 'platform' | 'restaurant' | 'none';
    pricing_version: number;
  } | null;
  product_prices: Array<{ product_id: number; product_name: string; price: number }>;
};

type SettingsPayload = { branch_id: string; channels: SalesChannelSettingsRow[] };

function branchHeaders(branchId?: string): Record<string, string> | undefined {
  if (!branchId) return undefined;
  return { 'X-Branch-Id': branchId };
}

/** Sales-channel V1 branch settings only — do not invent V2 markup or paid-modifier pricing. */
export const salesChannelsAPI = {
  getSettings: async (branchId?: string) => {
    const response = await get<SettingsPayload>(
      '/pos/sales-channels/settings',
      branchId ? { branch_id: branchId } : undefined,
      branchHeaders(branchId),
    );
    return response.data as SettingsPayload;
  },
  create: async (
    payload: {
      slug: string;
      name: string;
      is_enabled: boolean;
      markup_percent: number;
      rounding_increment: number;
      rounding_mode: 'nearest' | 'up' | 'down';
      requires_external_reference: boolean;
      delivery_responsibility: 'platform' | 'restaurant' | 'none';
    },
    branchId?: string,
  ) =>
    post(
      '/pos/sales-channels',
      payload,
      branchHeaders(branchId),
    ),
  updateSettings: async (
    id: string,
    payload: Omit<NonNullable<SalesChannelSettingsRow['branch_settings']>, 'pricing_version'>,
    branchId?: string,
  ) =>
    put(
      `/pos/sales-channels/${id}/branch-settings`,
      payload,
      branchHeaders(branchId),
    ),
  setProductPrice: async (channelId: string, productId: number, price: number, branchId?: string) =>
    put(
      `/pos/sales-channels/${channelId}/products/${productId}`,
      { price },
      branchHeaders(branchId),
    ),
  clearProductPrice: async (channelId: string, productId: number, branchId?: string) =>
    del(`/pos/sales-channels/${channelId}/products/${productId}`, branchId ? { branch_id: branchId } : undefined),
};

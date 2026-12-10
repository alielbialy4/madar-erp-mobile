import { apiClient } from './client';

export type SalesChannelBranchSettings = {
  is_enabled: boolean;
  markup_percent: number;
  rounding_increment: number;
  rounding_mode: 'nearest' | 'up' | 'down';
  requires_external_reference: boolean;
  delivery_responsibility: 'platform' | 'restaurant' | 'none';
  pricing_version?: number;
};

export type SalesChannelSettingsRow = {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  branch_settings: SalesChannelBranchSettings | null;
  product_prices: Array<{ product_id: number; product_name: string; price: number }>;
};

type SettingsResponse = {
  data?: { branch_id: string; channels: SalesChannelSettingsRow[] };
};

function branchConfig(branchId?: string) {
  if (!branchId) return undefined;
  return {
    params: { branch_id: branchId },
    headers: { 'X-Branch-Id': branchId },
  };
}

export const salesChannelsAPI = {
  getSettings: async (branchId?: string) => {
    const response = await apiClient.get<SettingsResponse>(
      '/pos/sales-channels/settings',
      branchConfig(branchId),
    );
    return response.data?.data ?? { branch_id: branchId ?? '', channels: [] };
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
  ) => {
    const response = await apiClient.post('/pos/sales-channels', payload, branchConfig(branchId));
    return response.data;
  },
  updateSettings: async (
    id: string,
    payload: Omit<SalesChannelBranchSettings, 'pricing_version'>,
    branchId?: string,
  ) => {
    const response = await apiClient.put(
      `/pos/sales-channels/${encodeURIComponent(id)}/branch-settings`,
      payload,
      branchConfig(branchId),
    );
    return response.data;
  },
  setProductPrice: async (channelId: string, productId: number, price: number, branchId?: string) => {
    const response = await apiClient.put(
      `/pos/sales-channels/${encodeURIComponent(channelId)}/products/${productId}`,
      { price },
      branchConfig(branchId),
    );
    return response.data;
  },
  clearProductPrice: async (channelId: string, productId: number, branchId?: string) => {
    const response = await apiClient.delete(
      `/pos/sales-channels/${encodeURIComponent(channelId)}/products/${productId}`,
      branchConfig(branchId),
    );
    return response.data;
  },
};

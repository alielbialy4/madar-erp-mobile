import type { ListParams, Product, ProductInsightsParams, ProductPayload } from '@/types/api';
import type { ProductInsightsResponse } from '@/types/productInsights';
import { del, get, postMultipart, put, putMultipart } from './client';
import { buildProductFormData, buildProductJsonPayload } from './formData';

export type { ProductPayload } from '@/types/api';

export const productsAPI = {
  getAll: (params?: ListParams) => get<Product[]>('/products', params),
  getById: (id: number, params?: Record<string, unknown>) => get<Product>(`/products/${id}`, params),
  getInsights: (id: number | string, params?: ProductInsightsParams) =>
    get<ProductInsightsResponse>(`/products/${id}/insights`, params),
  search: (query: string, params?: Record<string, unknown>) => get<Product[]>('/products/search', { query, ...(params ?? {}) }),
  create: (data: ProductPayload) => postMultipart<Product>('/products', buildProductFormData(data)),
  update: async (id: number, data: ProductPayload) => {
    if (!data.image?.uri) {
      return put<Product>(`/products/${id}`, buildProductJsonPayload(data, true));
    }
    const multipartRes = await putMultipart<Product>(`/products/${id}`, buildProductFormData(data, true));
    if (Array.isArray(data.option_groups) && data.option_groups.length === 0) {
      return put<Product>(`/products/${id}`, buildProductJsonPayload({ ...data, image: null }, true));
    }
    return multipartRes;
  },
  delete: (id: number) => del(`/products/${id}`),
};

import type { ListParams, Product, ProductInsightsParams, ProductPayload } from '@/types/api';
import type { ProductInsightsResponse } from '@/types/productInsights';
import { del, get, postMultipart, putMultipart } from './client';
import { buildProductFormData } from './formData';

export type { ProductPayload } from '@/types/api';

export const productsAPI = {
  getAll: (params?: ListParams) => get<Product[]>('/products', params),
  getById: (id: number, params?: Record<string, unknown>) => get<Product>(`/products/${id}`, params),
  getInsights: (id: number | string, params?: ProductInsightsParams) =>
    get<ProductInsightsResponse>(`/products/${id}/insights`, params),
  search: (query: string, params?: Record<string, unknown>) => get<Product[]>('/products/search', { query, ...(params ?? {}) }),
  create: (data: ProductPayload) => postMultipart<Product>('/products', buildProductFormData(data)),
  update: (id: number, data: ProductPayload) =>
    putMultipart<Product>(`/products/${id}`, buildProductFormData(data, true)),
  delete: (id: number) => del(`/products/${id}`),
};

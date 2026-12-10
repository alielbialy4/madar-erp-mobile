export type SalesListFilterState = {
  status: string;
  payment_type: string;
  order_type: string;
  from_date: string;
  to_date: string;
  customer_id?: string;
  user_id?: string;
  shift_id?: string;
  branch_id?: string;
  sort_by?: string;
  sort_dir?: 'asc' | 'desc' | string;
};

export const EMPTY_SALES_LIST_FILTERS: SalesListFilterState = {
  status: '',
  payment_type: '',
  order_type: '',
  from_date: '',
  to_date: '',
  customer_id: '',
  user_id: '',
  shift_id: '',
  branch_id: '',
  sort_by: 'sale_date',
  sort_dir: 'desc',
};

/** Build GET /sales query params (web Sales list parity core filters). */
export function buildSalesListParams(
  search: string,
  filters: SalesListFilterState,
): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  const q = search.trim();
  if (q) params.search = q;
  if (filters.status) params.status = filters.status;
  if (filters.payment_type) params.payment_type = filters.payment_type;
  if (filters.order_type) params.order_type = filters.order_type;
  if (filters.from_date) params.from_date = filters.from_date;
  if (filters.to_date) params.to_date = filters.to_date;
  if (filters.customer_id) params.customer_id = filters.customer_id;
  if (filters.user_id) params.user_id = filters.user_id;
  if (filters.shift_id) params.shift_id = filters.shift_id;
  if (filters.branch_id) params.branch_id = filters.branch_id;
  if (filters.sort_by) params.sort_by = filters.sort_by;
  if (filters.sort_dir) params.sort_dir = filters.sort_dir;
  return params;
}

export function countSalesListFilters(filters: SalesListFilterState): number {
  const { sort_by, sort_dir, ...rest } = filters;
  const sortActive = (sort_by && sort_by !== 'sale_date') || (sort_dir && sort_dir !== 'desc') ? 1 : 0;
  return Object.values(rest).filter((value) => String(value ?? '').trim() !== '').length + sortActive;
}

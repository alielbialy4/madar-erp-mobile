import { get, post } from './client';

export type TargetPeriodType = 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type TargetScopeType = 'GLOBAL' | 'BRANCH';

export type SalesTarget = {
  id: string;
  metric_key: 'NET_SALES';
  period_type: TargetPeriodType;
  period_start: string;
  period_end: string;
  scope_type: TargetScopeType;
  branch_id: string | null;
  target_value: string;
  currency: string;
  status: string;
  revision: number;
  created_by: number | null;
  updated_by: number | null;
};

export type TargetPerformance = {
  metric_key: 'NET_SALES';
  metric_source: string;
  scope: { type: TargetScopeType; branch_id: string | null; branch_ids: string[]; label: string };
  period: {
    type: TargetPeriodType;
    start: string;
    end: string;
    timezone: string;
    partial: boolean;
    state: 'FUTURE' | 'IN_PROGRESS' | 'CLOSED';
  };
  actual: { amount: string; currency: string; orders_count: number; state: string };
  target: { id: string; amount: string; currency: string; revision: number } | null;
  achievement_percent: number | null;
  remaining_amount: string | null;
  overachievement_amount: string | null;
  usual_baseline: { available: boolean; amount: string | null; currency: string; reason: string };
  evaluation_state: 'READY' | 'FUTURE_PERIOD' | 'NO_TARGET_CONFIGURED';
};

export type TargetRevision = {
  id: string;
  revision_number: number;
  previous_value: string | null;
  new_value: string;
  changed_by: number | null;
  reason: string | null;
  created_at: string;
};

export const intelligenceTargetsAPI = {
  performance: async (params: {
    scope_type: TargetScopeType;
    branch_id?: string;
    period_type: TargetPeriodType;
    date?: string;
  }): Promise<TargetPerformance> => {
    const response = await get<TargetPerformance>('/intelligence/targets/performance', params);
    return response.data as TargetPerformance;
  },
  list: async (): Promise<SalesTarget[]> => {
    const response = await get<{ data?: SalesTarget[] } | SalesTarget[]>('/intelligence/targets', { per_page: 25 });
    const payload = response.data as { data?: SalesTarget[] } | SalesTarget[] | undefined;
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.data)) return payload.data;
    return [];
  },
  create: async (payload: {
    scope_type: TargetScopeType;
    branch_id?: string;
    period_type: TargetPeriodType;
    period_start: string;
    target_value: string;
    reason?: string;
  }): Promise<SalesTarget> => {
    const response = await post<SalesTarget>('/intelligence/targets', payload);
    return response.data as SalesTarget;
  },
  revise: async (targetId: string, payload: { target_value: string; reason: string }): Promise<SalesTarget> => {
    const response = await post<SalesTarget>(`/intelligence/targets/${targetId}/revise`, payload);
    return response.data as SalesTarget;
  },
  history: async (targetId: string): Promise<TargetRevision[]> => {
    const response = await get<{ data?: TargetRevision[] } | TargetRevision[]>(
      `/intelligence/targets/${targetId}/history`,
      { per_page: 20 },
    );
    const payload = response.data as { data?: TargetRevision[] } | TargetRevision[] | undefined;
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.data)) return payload.data;
    return [];
  },
};

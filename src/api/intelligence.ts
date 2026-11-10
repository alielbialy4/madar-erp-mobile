import { get } from './client';

export type IntelligencePeriod =
  | 'TODAY'
  | 'YESTERDAY'
  | 'THIS_WEEK'
  | 'THIS_MONTH'
  | 'LAST_30_DAYS'
  | 'CUSTOM';

export type IntelligenceScopeParam = 'SINGLE' | 'SELECTED' | 'GLOBAL';

export type IntelligenceOverviewParams = {
  scope: IntelligenceScopeParam;
  period: IntelligencePeriod;
  branch_id?: string;
  branch_ids?: string[];
  from?: string;
  to?: string;
  compare_from?: string;
  compare_to?: string;
};

/** Display-only overview payload — never invent financial figures on device. */
export type IntelligenceOverviewData = {
  scope?: { type?: string; effective_branch_ids?: string[]; branch_count?: number; is_global?: boolean };
  period?: { preset?: string; from?: string; to?: string; timezone?: string };
  coverage?: Record<string, unknown>;
  freshness?: { state?: string };
  sections?: {
    financial_core?: {
      state?: string;
      payload?: {
        metrics?: Record<
          string,
          {
            value?: number | null;
            state?: string;
            format?: string;
            comparison?: {
              current_value?: number | null;
              baseline_value?: number | null;
              absolute_delta?: number | null;
              percent_delta?: number | null;
              percent_delta_status?: string | null;
            } | null;
          }
        >;
      };
      error_code?: string | null;
    };
    sales_pace?: {
      state?: string;
      payload?: {
        metrics?: Record<
          string,
          {
            actual?: number | null;
            expected?: number | null;
            percent_delta?: number | null;
            classification?: string | null;
            state?: string;
          }
        >;
      } | null;
    };
    attention?: {
      state?: string;
      payload?: {
        items?: Array<{
          key: string;
          severity?: string;
          classification?: string;
          status?: string;
          category?: string | null;
          params?: Record<string, string | number | boolean | null | undefined>;
        }>;
        item_count?: number;
      } | null;
    };
    recommendations?: {
      state?: string;
      payload?: {
        items?: Array<{
          id?: string;
          title?: string;
          summary?: string;
          priority?: string;
          status?: string;
        }>;
      } | null;
    };
    [key: string]: unknown;
  };
  insights?: Array<{
    key: string;
    severity?: string;
    classification?: string;
    status?: string;
    category?: string | null;
    params?: Record<string, string | number | boolean | null | undefined>;
  }>;
  states?: Record<string, string>;
};

export const intelligenceAPI = {
  overview: async (params: IntelligenceOverviewParams): Promise<IntelligenceOverviewData> => {
    const response = await get<IntelligenceOverviewData>('/intelligence/overview', {
      scope: params.scope,
      period: params.period,
      ...(params.branch_id ? { branch_id: params.branch_id } : {}),
      ...(params.branch_ids?.length ? { branch_ids: params.branch_ids } : {}),
      ...(params.from ? { from: params.from } : {}),
      ...(params.to ? { to: params.to } : {}),
      ...(params.compare_from ? { compare_from: params.compare_from } : {}),
      ...(params.compare_to ? { compare_to: params.compare_to } : {}),
    });
    return (response.data ?? {}) as IntelligenceOverviewData;
  },
};

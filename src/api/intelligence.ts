import { apiClient } from './client';

export type IntelligencePeriod =
  | 'TODAY'
  | 'YESTERDAY'
  | 'THIS_WEEK'
  | 'THIS_MONTH'
  | 'LAST_30_DAYS'
  | 'CUSTOM';

export type IntelligenceScopeParam = 'SINGLE' | 'SELECTED' | 'GLOBAL';

export type IntelligenceComparison = {
  current_value?: number | null;
  baseline_value?: number | null;
  absolute_delta?: number | null;
  percent_delta?: number | null;
  percent_delta_status?: string | null;
  comparison_basis?: string | null;
  state?: string | null;
};

export type IntelligenceMetric = {
  value?: number | null;
  state?: string;
  format?: string;
  comparison?: IntelligenceComparison | null;
};

export type IntelligencePaceMetric = {
  metric?: string;
  state?: string;
  actual?: number | null;
  expected?: number | null;
  absolute_delta?: number | null;
  percent_delta?: number | null;
  classification?: 'ABOVE_USUAL' | 'WITHIN_USUAL' | 'BELOW_USUAL' | null;
};

export type IntelligenceInsight = {
  key: string;
  category?: string | null;
  classification?: string;
  severity?: string;
  status?: string;
  params?: Record<string, unknown>;
  evidence?: {
    current?: number | null;
    baseline?: number | null;
    difference?: number | null;
  } | null;
};

export type IntelligenceRecommendation = {
  id: string;
  action_signature?: string;
  type: string;
  action_key: string;
  products: {
    anchor_id: string;
    anchor_name: string;
    attached_id: string;
    attached_name: string;
  };
  target_branch?: { id: string; name: string | null } | null;
  evidence: {
    anchor_baskets: number;
    pair_count: number;
    current_rate: number;
    benchmark_rate: number;
    gap_pp: number;
  };
  comparison?: Record<string, unknown>;
  identity?: Record<string, unknown>;
  source?: Record<string, unknown>;
  eligibility?: Record<string, unknown>;
  explanation_key?: string;
};

export type RecommendationActionState = 'NEW' | 'UNDER_REVIEW' | 'COMPLETED' | 'DISMISSED';

export type RecommendationActionHistoryEntry = {
  id: string;
  transition_number: number;
  old_state: RecommendationActionState;
  new_state: RecommendationActionState;
  actor: { id: string | null; name: string | null };
  reason: string | null;
  created_at: string | null;
};

export type RecommendationActionRecord = {
  recommendation_id: string;
  state: RecommendationActionState;
  recommendation_snapshot: IntelligenceRecommendation | null;
  history: RecommendationActionHistoryEntry[];
};

export type SalesChangeValues = {
  current?: number | null;
  previous?: number | null;
  change?: number | null;
  percentage_change?: number | null;
  percentage_state?: string | null;
};

export type ComparativeFinding = {
  id?: string;
  key?: string;
  title?: string;
  label?: string;
  category?: string;
  impact?: number | null;
  percent_delta?: number | null;
  share_pct?: number | null;
  direction?: string;
  params?: Record<string, unknown>;
  evidence?: Record<string, unknown> | null;
};

export type DataHealthCategory = {
  key: string;
  state?: string;
  explanation_key?: string;
  next_step_key?: string;
  facts?: Array<Record<string, unknown>>;
};

export type IntelligenceOverviewData = {
  period?: { preset?: string; from?: string; to?: string; timezone?: string };
  scope?: { type?: string; branch_count?: number; is_global?: boolean };
  coverage?: { authorized_branch_count?: number; effective_branch_count?: number; state?: string };
  states?: Record<string, string | undefined>;
  insights?: IntelligenceInsight[];
  comparative_findings?: ComparativeFinding[];
  sections?: {
    financial_core?: {
      state?: string;
      payload?: {
        metrics?: {
          GROSS_SALES?: IntelligenceMetric;
          NET_SALES?: IntelligenceMetric;
          ORDER_COUNT?: IntelligenceMetric;
          AVERAGE_TICKET?: IntelligenceMetric;
          REFUND_AMOUNT?: IntelligenceMetric;
          DISCOUNT_AMOUNT?: IntelligenceMetric;
        };
      };
    };
    sales_change_drivers?: {
      state?: string;
      payload?: {
        state?: string;
        reason?: string | null;
        comparison_basis?: string | null;
        comparison_periods?: {
          current_from?: string | null;
          current_to?: string | null;
          previous_from?: string | null;
          previous_to?: string | null;
        } | null;
        sales?: {
          net_sales?: SalesChangeValues;
          gross_sales?: SalesChangeValues;
          refund_amount?: SalesChangeValues;
          discount_amount?: SalesChangeValues;
        } | null;
        orders?: SalesChangeValues | null;
        average_ticket?: SalesChangeValues | null;
        gross_sales_drivers?: {
          state?: string;
          gross_sales_change?: number | null;
          order_volume_effect?: number | null;
          average_ticket_effect?: number | null;
          reconciliation?: { state?: string } | null;
        } | null;
        service_mode_contributions?: Array<{
          service_mode: string;
          current?: number | null;
          previous?: number | null;
          change?: number | null;
          contribution_pct?: number | null;
        }> | null;
        branch_contributions?: Array<{
          branch_id: string;
          branch_name?: string;
          name?: string;
          current?: number | null;
          previous?: number | null;
          change?: number | null;
          contribution_pct?: number | null;
        }> | null;
      } | null;
    };
    sales_pace?: {
      state?: string;
      payload?: {
        metrics?: {
          SALES_PACE?: IntelligencePaceMetric;
          ORDERS_PACE?: IntelligencePaceMetric;
        };
      } | null;
    };
    channel_intelligence?: {
      state?: string;
      payload?: {
        modes?: Record<
          string,
          {
            service_mode: string;
            metrics: {
              CHANNEL_SALES?: IntelligenceMetric;
              CHANNEL_ORDERS?: IntelligenceMetric;
              CHANNEL_AVERAGE_TICKET?: IntelligenceMetric;
              CHANNEL_SHARE?: { value?: number | null };
            };
          }
        >;
      } | null;
    };
    attention?: {
      state?: string;
      payload?: { items?: IntelligenceInsight[] } | null;
    };
    daily_sales_trend?: {
      state?: string;
      payload?: {
        days?: Array<{ date: string; state?: string; net_sales?: number | null; orders?: number | null }>;
        recorded_days?: number;
        days_in_period?: number;
      } | null;
    };
    product_movement?: {
      state?: string;
      payload?: {
        top_selling?: Array<{
          product_id?: string | number;
          name?: string;
          net_sales?: number | null;
          quantity?: number | null;
          current_quantity?: number | null;
          previous_quantity?: number | null;
          quantity_change?: number | null;
          quantity_change_percent?: number | null;
          orders_containing?: number | null;
          percent_delta?: number | null;
        }>;
        rising?: Array<{
          product_id?: string | number;
          name?: string;
          net_sales?: number | null;
          quantity?: number | null;
          current_quantity?: number | null;
          previous_quantity?: number | null;
          quantity_change?: number | null;
          quantity_change_percent?: number | null;
          orders_containing?: number | null;
          percent_delta?: number | null;
        }>;
        declining?: Array<{
          product_id?: string | number;
          name?: string;
          net_sales?: number | null;
          quantity?: number | null;
          current_quantity?: number | null;
          previous_quantity?: number | null;
          quantity_change?: number | null;
          quantity_change_percent?: number | null;
          orders_containing?: number | null;
          percent_delta?: number | null;
        }>;
        categories?: Array<{
          category_id?: string | number;
          name?: string;
          category_name?: string;
          net_sales?: number | null;
          quantity?: number | null;
          current_quantity?: number | null;
          previous_quantity?: number | null;
          quantity_change_percent?: number | null;
          percent_delta?: number | null;
        }>;
        menu_performance?: {
          top_selling?: Array<{
            product_id?: string | number;
            name?: string;
            net_sales?: number | null;
            quantity?: number | null;
            current_quantity?: number | null;
            orders_containing?: number | null;
            percent_delta?: number | null;
            quantity_change_percent?: number | null;
          }>;
          rising?: Array<{
            product_id?: string | number;
            name?: string;
            net_sales?: number | null;
            quantity?: number | null;
            current_quantity?: number | null;
            previous_quantity?: number | null;
            quantity_change?: number | null;
            quantity_change_percent?: number | null;
            orders_containing?: number | null;
            percent_delta?: number | null;
          }>;
          declining?: Array<{
            product_id?: string | number;
            name?: string;
            net_sales?: number | null;
            quantity?: number | null;
            current_quantity?: number | null;
            previous_quantity?: number | null;
            quantity_change?: number | null;
            quantity_change_percent?: number | null;
            orders_containing?: number | null;
            percent_delta?: number | null;
          }>;
          category_movement?: {
            rising?: Array<{
              category_id?: string | number;
              name?: string;
              category_name?: string;
              net_sales?: number | null;
              quantity?: number | null;
              current_quantity?: number | null;
              quantity_change_percent?: number | null;
              percent_delta?: number | null;
            }>;
            declining?: Array<{
              category_id?: string | number;
              name?: string;
              category_name?: string;
              net_sales?: number | null;
              quantity?: number | null;
              current_quantity?: number | null;
              quantity_change_percent?: number | null;
              percent_delta?: number | null;
            }>;
          } | null;
          categories?: Array<{
            category_id?: string | number;
            name?: string;
            category_name?: string;
            net_sales?: number | null;
            quantity?: number | null;
            current_quantity?: number | null;
            quantity_change_percent?: number | null;
            percent_delta?: number | null;
          }>;
          products?: Array<{
            product_id?: string | number;
            name?: string;
            net_sales?: number | null;
            quantity?: number | null;
            orders_containing?: number | null;
            rank?: number | null;
            rank_delta?: number | null;
            percent_delta?: number | null;
          }>;
        } | null;
      } | null;
    };
    comparative_findings?: {
      state?: string;
      payload?: { items?: ComparativeFinding[] } | null;
    };
    order_value_intelligence?: {
      state?: string;
      payload?: {
        buckets?: Array<{ label?: string; bucket?: string; orders?: number; net_sales?: number | null; share_pct?: number | null }>;
      } | null;
    };
    refunds_discounts?: {
      state?: string;
      payload?: {
        refund_rate_pct?: number | null;
        discount_rate_pct?: number | null;
        by_branch?: Array<{ branch_id?: string; branch_name?: string; refund_amount?: number | null; discount_amount?: number | null }>;
      } | null;
    };
    basket_opportunity?: {
      state?: string;
      payload?: {
        items?: IntelligenceInsight[];
      } | null;
    };
    branch_depth?: {
      state?: string;
      payload?: {
        branches?: Array<{
          branch_id: string;
          name: string;
          net_sales: number;
          orders?: number;
          average_ticket?: number | null;
          percent_delta?: number | null;
        }>;
      } | null;
    };
    hourly_order_activity?: {
      state?: string;
      payload?: {
        hours?: Array<{ hour: number; orders: number; net_sales?: number | null }>;
        peak_hour?: { hour: number; orders: number } | null;
      } | null;
    };
    recommendations?: {
      state?: string;
      payload?: { items?: IntelligenceRecommendation[] } | null;
    };
    data_health?: {
      state?: string;
      payload?: {
        categories?: DataHealthCategory[];
        [key: string]: unknown;
      } | null;
    };
  };
};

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
};

export type TargetPerformance = {
  metric_key: 'NET_SALES';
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

export const intelligenceAPI = {
  overview: async (params: {
    scope: IntelligenceScopeParam;
    period: IntelligencePeriod;
    branch_id?: string;
    branch_ids?: string[];
    from?: string;
    to?: string;
    compare_from?: string;
    compare_to?: string;
  }): Promise<IntelligenceOverviewData> => {
    const response = await apiClient.get<{ data: IntelligenceOverviewData }>('/intelligence/overview', {
      params,
    });
    return response.data?.data ?? {};
  },
  getRecommendationActions: async (recommendationId: string): Promise<RecommendationActionRecord> => {
    const response = await apiClient.get<{ data: RecommendationActionRecord }>(
      `/intelligence/recommendations/${encodeURIComponent(recommendationId)}/actions`,
    );
    return response.data?.data as RecommendationActionRecord;
  },
  updateRecommendationState: async (
    recommendation: IntelligenceRecommendation,
    state: Exclude<RecommendationActionState, 'NEW'>,
    reason?: string,
  ): Promise<RecommendationActionRecord> => {
    const response = await apiClient.post<{ data: RecommendationActionRecord }>(
      `/intelligence/recommendations/${encodeURIComponent(recommendation.id)}/actions`,
      {
        recommendation,
        state,
        ...(reason !== undefined ? { reason } : {}),
      },
    );
    return response.data?.data as RecommendationActionRecord;
  },
};

export const intelligenceTargetsAPI = {
  performance: async (params: {
    scope_type: TargetScopeType;
    branch_id?: string;
    period_type: TargetPeriodType;
    date?: string;
  }): Promise<TargetPerformance> => {
    const response = await apiClient.get<{ data: TargetPerformance }>(
      '/intelligence/targets/performance',
      { params },
    );
    return response.data?.data as TargetPerformance;
  },
  list: async (): Promise<SalesTarget[]> => {
    const response = await apiClient.get<{ data?: { data?: SalesTarget[] } }>('/intelligence/targets', {
      params: { per_page: 25 },
    });
    return response.data?.data?.data ?? [];
  },
  create: async (payload: {
    scope_type: TargetScopeType;
    branch_id?: string;
    period_type: TargetPeriodType;
    period_start: string;
    target_value: string;
    reason?: string;
  }): Promise<SalesTarget> => {
    const response = await apiClient.post<{ data: SalesTarget }>('/intelligence/targets', payload);
    return response.data?.data as SalesTarget;
  },
  revise: async (
    targetId: string,
    payload: { target_value: string; reason: string },
  ): Promise<SalesTarget> => {
    const response = await apiClient.post<{ data: SalesTarget }>(
      `/intelligence/targets/${encodeURIComponent(targetId)}/revise`,
      payload,
    );
    return response.data?.data as SalesTarget;
  },
  history: async (targetId: string): Promise<TargetRevision[]> => {
    const response = await apiClient.get<{ data?: { data?: TargetRevision[] } }>(
      `/intelligence/targets/${encodeURIComponent(targetId)}/history`,
      { params: { per_page: 20 } },
    );
    return response.data?.data?.data ?? [];
  },
};

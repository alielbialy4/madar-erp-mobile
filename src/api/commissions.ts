import { get } from './client';

export type TeamMonthlyCommissionRow = {
  employee_id?: number | string;
  employee_name?: string;
  service_count?: number;
  total_services?: number;
  commission_rate?: number;
  commission_amount?: number;
};

export type TeamCurrentDayCommissionRow = {
  employee_id?: number | string;
  employee_name?: string;
  service_count?: number;
  today_services?: number;
  total_services?: number;
  today_commission?: number;
  commission_amount?: number;
};

export type TeamMonthlyCommissionsPayload = {
  month?: string;
  total_commissions?: number;
  total_services?: number;
  summary?: {
    total_commissions?: number;
    total_services?: number;
  };
  data?: TeamMonthlyCommissionRow[];
};

export type TeamCurrentDayCommissionsPayload = {
  date?: string;
  total_commissions?: number;
  current_day_total?: number;
  employee_commissions?: TeamCurrentDayCommissionRow[];
};

export type MyCommissionPayload = {
  month?: string;
  employee_name?: string;
  total_services?: number;
  commission_rate?: number;
  commission_amount?: number;
  service_count?: number;
};

export type MyCurrentDayCommissionPayload = {
  date?: string;
  today_services?: number;
  today_commission?: number;
  service_count?: number;
};

export type MyCommissionHistoryRow = {
  date: string;
  daily_services?: number;
  daily_commission?: number;
  service_count?: number;
};

export type MyCommissionHistoryPayload = {
  daily_history?: MyCommissionHistoryRow[];
};

export const commissionsAPI = {
  getMonthly: (month: string) => get<TeamMonthlyCommissionsPayload>('/mcp/commissions', { month }),
  getCurrentDay: () => get<TeamCurrentDayCommissionsPayload>('/mcp/commissions/current-day'),
  getMyCommission: () => get<MyCommissionPayload>('/employee/commissions/my-commission'),
  getMyCurrentDay: () => get<MyCurrentDayCommissionPayload>('/employee/commissions/my-current-day'),
  getMyHistory: () => get<MyCommissionHistoryPayload>('/employee/commissions/my-history'),
};

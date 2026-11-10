import { get } from './client';

export const commissionsAPI = {
  getMonthly: (month: string) => get('/mcp/commissions', { month }),
  getCurrentDay: () => get('/mcp/commissions/current-day'),
  getMyCommission: () => get('/employee/commissions/my-commission'),
  getMyCurrentDay: () => get('/employee/commissions/my-current-day'),
  getMyHistory: () => get('/employee/commissions/my-history'),
};

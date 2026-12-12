import type { MoreStackParamList } from '@/types/navigation';
import { WEB_LINK_TO_MOBILE_NAV, type SidebarNavAction } from './sidebarNavMap';

const SAFE_ORIGIN = 'https://madar.invalid';

function safeInternalPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;

  const candidate = value.trim();
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return null;
  }

  const pathname = candidate.split(/[?#]/, 1)[0];
  let decodedPath = pathname;
  for (let depth = 0; depth < 3; depth += 1) {
    if (decodedPath.includes('\\') || decodedPath.startsWith('//')) return null;

    try {
      const decoded = decodeURIComponent(decodedPath);
      if (decoded === decodedPath) break;
      decodedPath = decoded;
    } catch {
      return null;
    }
  }

  try {
    const target = new URL(candidate, SAFE_ORIGIN);
    if (target.origin !== SAFE_ORIGIN || target.username || target.password) return null;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return null;
  }
}

/** Resolve only same-origin action URLs that have a real mobile destination. */
export function notificationActionToNav(value: unknown, branchId?: unknown): SidebarNavAction | null {
  const safePath = safeInternalPath(value);
  if (!safePath) return null;

  const target = new URL(safePath, SAFE_ORIGIN);
  const safeBranchId =
    typeof branchId === 'string' || typeof branchId === 'number' ? String(branchId).trim() : '';
  const saleMatch = target.pathname.match(/^\/sales\/(\d+)$/);
  if (saleMatch) {
    const id = Number(saleMatch[1]);
    return Number.isSafeInteger(id) && id > 0
      ? { kind: 'more', screen: 'SaleDetail', params: { id, ...(safeBranchId ? { branchId: safeBranchId } : {}) } }
      : null;
  }

  const customerMatch = target.pathname.match(/^\/customers\/(\d+)$/);
  if (customerMatch) {
    const id = Number(customerMatch[1]);
    return Number.isSafeInteger(id) && id > 0
      ? { kind: 'more', screen: 'CustomerDetail', params: { id } }
      : null;
  }

  const productInsightsMatch = target.pathname.match(/^\/products\/(\d+)\/insights$/);
  if (productInsightsMatch) {
    const id = Number(productInsightsMatch[1]);
    return Number.isSafeInteger(id) && id > 0
      ? { kind: 'more', screen: 'ProductInsights', params: { id } }
      : null;
  }

  const action = WEB_LINK_TO_MOBILE_NAV[target.pathname];
  if (!action) return null;

  if (action.kind === 'more' && action.screen === 'ReportViewer' && target.searchParams.size > 0) {
    const params = action.params as MoreStackParamList['ReportViewer'] | undefined;
    return {
      ...action,
      params: {
        ...params,
        initialFilters: Object.fromEntries(target.searchParams.entries()),
      },
    };
  }

  return action;
}

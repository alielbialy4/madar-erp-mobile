import type { Customer } from '@/types/api';

type CustomerBalanceRecord = {
  wallet_balance?: number | string | null;
  balance?: number | string | null;
  points_balance?: number | string | null;
};

export function parseOptionalBalanceNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Hydrate initial wallet/points state without confusing Customer.balance (AR net) for wallet balance. */
export function resolveInitialCustomerBalances(customer: Customer | null | undefined): {
  walletBalance: number | null;
  pointsBalance: number | null;
} {
  if (!customer?.id) {
    return { walletBalance: null, pointsBalance: null };
  }
  return {
    walletBalance: parseOptionalBalanceNumber(customer.wallet_balance),
    pointsBalance: parseOptionalBalanceNumber(customer.points_balance),
  };
}

export function unwrapBalancePayload(response: unknown): CustomerBalanceRecord | null {
  if (!response || typeof response !== 'object') return null;
  const outer = response as { data?: unknown };
  const inner = outer.data !== undefined ? outer.data : response;
  if (!inner || typeof inner !== 'object') return null;
  const nested = inner as { data?: unknown };
  const resolved =
    nested.data && typeof nested.data === 'object' ? nested.data : inner;
  return resolved && typeof resolved === 'object' ? (resolved as CustomerBalanceRecord) : null;
}

/** Merge /wallet and optional /customers/:id responses without clobbering known loyalty points to 0. */
export function mergeFetchedCustomerBalances(input: {
  walletResponse?: unknown;
  customerResponse?: unknown;
  fallbackCustomer?: Customer | null;
  previousWalletBalance?: number | null;
  previousPointsBalance?: number | null;
}): {
  walletBalance: number;
  pointsBalance: number;
} {
  const walletPayload = unwrapBalancePayload(input.walletResponse);
  const customerPayload = unwrapBalancePayload(input.customerResponse);

  const walletBalance =
    parseOptionalBalanceNumber(walletPayload?.wallet_balance) ??
    parseOptionalBalanceNumber(walletPayload?.balance) ??
    parseOptionalBalanceNumber(customerPayload?.wallet_balance) ??
    parseOptionalBalanceNumber(input.fallbackCustomer?.wallet_balance) ??
    parseOptionalBalanceNumber(input.previousWalletBalance) ??
    0;

  const pointsBalance =
    parseOptionalBalanceNumber(walletPayload?.points_balance) ??
    parseOptionalBalanceNumber(customerPayload?.points_balance) ??
    parseOptionalBalanceNumber(input.fallbackCustomer?.points_balance) ??
    parseOptionalBalanceNumber(input.previousPointsBalance) ??
    0;

  return { walletBalance, pointsBalance };
}

export type LoyaltyTransactionRow = {
  points_earned?: number | string | null;
  points_redeemed?: number | string | null;
  points_delta?: number | string | null;
  points?: number | string | null;
  amount?: number | string | null;
};

/** Format loyalty transaction signed points meta from LoyaltyTransactionResource or fallback delta shape. */
export function formatLoyaltyTransactionPointsLabel(row: LoyaltyTransactionRow): string {
  const earned = parseOptionalBalanceNumber(row.points_earned);
  const redeemed = parseOptionalBalanceNumber(row.points_redeemed);
  if (earned != null || redeemed != null) {
    const net = Math.trunc((earned ?? 0) - (redeemed ?? 0));
    if (net > 0) return `+${net} نقطة`;
    if (net < 0) return `${net} نقطة`;
    return '0 نقطة';
  }
  const fallback =
    parseOptionalBalanceNumber(row.points_delta) ??
    parseOptionalBalanceNumber(row.points) ??
    parseOptionalBalanceNumber(row.amount);
  if (fallback == null) return '— نقطة';
  const rounded = Math.trunc(fallback);
  return `${rounded > 0 ? `+${rounded}` : rounded} نقطة`;
}


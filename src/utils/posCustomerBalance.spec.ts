import assert from 'node:assert/strict';
import type { Customer } from '../types/api';
import {
  formatLoyaltyTransactionPointsLabel,
  mergeFetchedCustomerBalances,
  resolveInitialCustomerBalances,
} from './posCustomerBalance';

const salmaCatalogCustomer: Customer = {
  id: 1,
  name: 'سلمى عادل',
  phone: '01012345678',
  balance: '0.00',
  debt: '0.00',
  credit_limit: '500.0000',
  points_balance: 33,
};

// 1. Selecting a catalog customer immediately preserves catalog points_balance without reading Customer.balance as wallet_balance
{
  const initial = resolveInitialCustomerBalances(salmaCatalogCustomer);
  assert.equal(initial.pointsBalance, 33);
  assert.equal(initial.walletBalance, null);
}

// 2. When /customers/{id}/wallet omits points_balance, known catalog points must NOT be clobbered to 0
{
  const merged = mergeFetchedCustomerBalances({
    walletResponse: {
      status: 'success',
      data: {
        wallet_balance: '200.0000',
        customer: { id: 1, name: 'سلمى عادل', phone: '01012345678' },
      },
    },
    fallbackCustomer: salmaCatalogCustomer,
  });
  assert.equal(merged.walletBalance, 200);
  assert.equal(merged.pointsBalance, 33);
}

// 3. When /customers/{id}/wallet includes live points_balance, it updates pointsBalance cleanly (including overrides after earning/redeeming)
{
  const merged = mergeFetchedCustomerBalances({
    walletResponse: {
      status: 'success',
      data: {
        wallet_balance: '200.0000',
        points_balance: 33,
      },
    },
    fallbackCustomer: { ...salmaCatalogCustomer, points_balance: 10 },
  });
  assert.equal(merged.walletBalance, 200);
  assert.equal(merged.pointsBalance, 33);
}

// 4. Fallback to /customers/{id} supplies points_balance for lookup-created customer objects lacking cached points_balance
{
  const merged = mergeFetchedCustomerBalances({
    walletResponse: {
      data: {
        wallet_balance: '150.0000',
      },
    },
    customerResponse: {
      data: {
        id: 1,
        name: 'سلمى عادل',
        wallet_balance: '150.0000',
        points_balance: 45,
      },
    },
    fallbackCustomer: { id: 1, name: 'سلمى عادل', phone: '01012345678' },
  });
  assert.equal(merged.walletBalance, 150);
  assert.equal(merged.pointsBalance, 45);
}

// 5. Clearing customer resets both balances to null
{
  const cleared = resolveInitialCustomerBalances(null);
  assert.equal(cleared.walletBalance, null);
  assert.equal(cleared.pointsBalance, null);
}

// 6. Loyalty transaction rows format signed delta from points_earned / points_redeemed
{
  assert.equal(
    formatLoyaltyTransactionPointsLabel({ points_earned: 10, points_redeemed: 0 }),
    '+10 نقطة',
  );
  assert.equal(
    formatLoyaltyTransactionPointsLabel({ points_earned: 0, points_redeemed: 20 }),
    '-20 نقطة',
  );
  assert.equal(
    formatLoyaltyTransactionPointsLabel({ points_delta: -5 }),
    '-5 نقطة',
  );
  assert.equal(
    formatLoyaltyTransactionPointsLabel({}),
    '— نقطة',
  );
}

console.log('posCustomerBalance regression checks: OK');

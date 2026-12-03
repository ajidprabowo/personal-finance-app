import assert from 'node:assert/strict';
import test from 'node:test';
import { computeBudgetAllocation } from '@/services/analytics-budget-allocation.service';

const context = { baseCurrency: 'IDR', dateRange: { startDate: '2026-12-01', endDate: '2026-12-31' }, accountId: 'all', categoryId: 'all', transactionType: 'all' } as never;
const account = (id: string, type: string, platformId?: string) => ({ id, type, platformId });
const category = (id: string, name: string) => ({ id, name });
const transaction = (id: string, type: string, amount: number, extra: object = {}) => ({ id, type, amount, date: '2026-12-03', currency: 'IDR', accountId: 'bank', status: 'posted', ...extra });

test('classifies configured Needs and Wants categories with normalized names', () => {
  const categories = ['Transportation', 'Food & Beverage', 'Housing', 'Internet', 'Family', 'Shopping', 'Playing', 'Subscription', 'Others'].map((name, i) => category(String(i), name));
  const transactions = categories.map((item) => transaction(`tx-${item.id}`, 'expense', 100, { categoryId: item.id }));
  const result = computeBudgetAllocation({ transactions: transactions as never, accounts: [account('bank', 'bank')] as never, categories: categories as never, platforms: [], activities: [], manualFxRates: [], context });
  assert.deepEqual(result, { needs: 500, wants: 400, investment: 0, unclassified: 0 });
});

test('counts incoming investment account transfers once and excludes investment movement and buys', () => {
  const transactions = [
    transaction('pluang', 'transfer', 1000, { accountId: 'bank', toAccountId: 'pluang', transferGroupId: 'g1' }),
    transaction('stockbit', 'transfer', 2000, { accountId: 'bank', toAccountId: 'stockbit', transferGroupId: 'g2' }),
    transaction('bitget', 'transfer', 3000, { accountId: 'bank', toAccountId: 'bitget', transferGroupId: 'g3' }),
    transaction('internal', 'transfer', 4000, { accountId: 'pluang', toAccountId: 'stockbit' }),
    transaction('withdrawal', 'transfer', 5000, { accountId: 'bitget', toAccountId: 'bank' }),
    transaction('buy', 'expense', 6000, { accountId: 'stockbit', categoryId: 'unknown' }),
  ];
  const result = computeBudgetAllocation({ transactions: transactions as never, accounts: [account('bank', 'bank'), account('pluang', 'investment_cash', 'p1'), account('stockbit', 'investment_cash', 'p2'), account('bitget', 'investment_cash', 'p3')] as never, categories: [category('unknown', 'Brokerage') as never], platforms: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }] as never, activities: [], manualFxRates: [], context });
  assert.equal(result.investment, 6000);
  assert.equal(result.unclassified, 0);
});

test('counts unlinked contribution activities, avoids linked duplicate, and converts currencies', () => {
  const result = computeBudgetAllocation({
    transactions: [transaction('linked', 'transfer', 5, { toAccountId: 'platform' })] as never,
    accounts: [account('bank', 'bank'), account('platform', 'investment_cash', 'p1')] as never,
    categories: [], platforms: [{ id: 'p1' }] as never,
    activities: [
      { activityType: 'contribution', platformId: 'p1', grossAmount: 5, currency: 'IDR', activityDate: '2026-12-03', linkedTransactionId: 'linked' },
      { activityType: 'contribution', platformId: 'p1', grossAmount: 2, currency: 'USD', activityDate: '2026-12-03' },
    ] as never,
    manualFxRates: [{ fromCurrency: 'USD', toCurrency: 'IDR', rate: 15000, date: '2026-12-03' }] as never,
    context,
  });
  assert.equal(result.investment, 30000);
});


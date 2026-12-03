import { roundCurrencyAmount } from '@/lib/currency';
import { addDecimal } from '@/lib/precision';
import { isDateWithinRange } from '@/lib/dates';
import { convertAnalyticsAmount, matchesAnalyticsTransactionFilters, type ResolvedAnalyticsContext } from '@/services/analytics-filter.service';
import type { Account, Category, InvestmentActivity, InvestmentPlatform, ManualFxRateEntry, Transaction } from '@/types/entities';

export interface BudgetAllocationResult {
  needs: number;
  wants: number;
  investment: number;
  unclassified: number;
}

const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const needsCategories = new Set(['transportation', 'food beverage', 'housing', 'internet', 'family']);
const wantsCategories = new Set(['shopping', 'playing', 'subscription', 'others']);

export function computeBudgetAllocation(params: {
  transactions: Transaction[]; accounts: Account[]; categories: Category[];
  platforms: InvestmentPlatform[]; activities: InvestmentActivity[];
  manualFxRates: ManualFxRateEntry[]; context: ResolvedAnalyticsContext;
}): BudgetAllocationResult {
  const { transactions, accounts, categories, platforms, activities, manualFxRates, context } = params;
  const excluded = new Set<string>();
  const result: BudgetAllocationResult = { needs: 0, wants: 0, investment: 0, unclassified: 0 };
  const categoriesById = new Map(categories.map((category) => [category.id, normalize(category.name)]));
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const investmentAccount = (account?: Account) => Boolean(account && (account.type === 'investment_cash' || account.type === 'investment_pool' || account.isInvestmentPool || account.platformId));
  const accumulate = (key: keyof BudgetAllocationResult, amount: number, currency: string, date: string) => {
    const converted = convertAnalyticsAmount(amount, currency, context.baseCurrency, manualFxRates, excluded, date);
    if (converted !== null) result[key] = roundCurrencyAmount(addDecimal(result[key], converted), context.baseCurrency);
  };

  const eligibleTx = transactions.filter((tx) => isDateWithinRange(tx.date, context.dateRange));
  for (const tx of eligibleTx) {
    if (tx.type === 'expense' && matchesAnalyticsTransactionFilters(tx, context, context.dateRange)) {
      if (investmentAccount(accountById.get(tx.accountId)) || tx.relatedInvestmentActivityId) continue;
      const category = categoriesById.get(tx.categoryId ?? '');
      const key = category && needsCategories.has(category) ? 'needs' : category && wantsCategories.has(category) ? 'wants' : 'unclassified';
      accumulate(key, Math.abs(tx.amount), tx.currency, tx.date);
    }
    if (tx.type !== 'transfer' || !tx.toAccountId || tx.relatedInvestmentActivityId) continue;
    const source = accountById.get(tx.accountId);
    const destination = accountById.get(tx.toAccountId);
    if (!investmentAccount(destination) || investmentAccount(source)) continue;
    if (context.accountId !== 'all' && tx.accountId !== context.accountId && tx.toAccountId !== context.accountId) continue;
    const linked = activities.some((activity) => activity.linkedTransactionId === tx.id && activity.activityType === 'contribution');
    if (!linked) accumulate('investment', Math.abs(tx.amount), tx.currency, tx.date);
  }

  const platformIds = new Set(platforms.map((platform) => platform.id));
  for (const activity of activities) {
    if (activity.activityType !== 'contribution' || !isDateWithinRange(activity.activityDate, context.dateRange)) continue;
    if (activity.platformId && !platformIds.has(activity.platformId)) continue;
    if (activity.linkedTransactionId && eligibleTx.some((tx) => tx.id === activity.linkedTransactionId && tx.type === 'transfer')) continue;
    accumulate('investment', Math.abs(activity.grossAmount), activity.currency, activity.activityDate);
  }
  return result;
}

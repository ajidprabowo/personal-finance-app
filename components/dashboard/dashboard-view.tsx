'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Info,
  Landmark,
  Lightbulb,
  PiggyBank,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import dashboardReference from '@/components/dashboard/dashboard-reference.module.css';
import {
  AssetAllocationBreakdownChart,
  ExpenseBreakdownChart,
  IncomeVsExpenseChart,
  NetWorthTrendChart,
  type NetWorthSeriesKey,
} from '@/components/dashboard/dashboard-charts';
import { AppLayout } from '@/components/layout/app-layout';
import { DateRangeFilter } from '@/components/shared/date-range-filter';
import { PageContainer } from '@/components/layout/page-container';
import { TransactionDetailModal } from '@/components/transactions/transaction-detail-modal';
import { TransactionFormModal } from '@/components/transactions/transaction-form-modal';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { useBootstrap } from '@/hooks/use-bootstrap';
import { useI18n } from '@/hooks/use-i18n';
import { useNotifications } from '@/hooks/use-notifications';
import { APP_CONFIG } from '@/lib/config';
import { formatCurrency, formatNumericValue } from '@/lib/currency';
import {
  formatPrivacySensitiveText,
  formatSensitiveNumber,
  formatSensitiveSignedNumber,
} from '@/lib/privacy-mode';
import {
  formatDisplayDate,
  formatTimestamp,
  type ReportingPeriodPreset,
} from '@/lib/dates';
import { normalizeErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import {
  getBudgetModuleSnapshot,
  subscribeToBudgetChanges,
  type BudgetModuleSnapshot,
} from '@/services/budget.service';
import {
  getDashboardSnapshot,
  subscribeToDashboardChanges,
  type DashboardSnapshot,
} from '@/services/dashboard.service';
import type { TrendInterval } from '@/services/dashboard-chart.service';
import { listUserAccounts, listUserCategoriesWithCounts } from '@/services/settings.service';
import type { EnrichedTransactionItem } from '@/services/transaction.service';
import type { Account, AccountType, Category, Transaction } from '@/types/entities';

const INTERVAL_OPTIONS: Array<{ value: TrendInterval; label: string }> = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  bank: 'Bank',
  cash: 'Cash',
  ewallet: 'E-Wallet',
  investment_pool: 'Investment Pool',
  investment_cash: 'Platform Cash',
  credit_card: 'Card',
  other: 'Other',
};

function ComparisonLine({
  absChange,
  pctChange,
  currency,
  numberFormat,
  invertPolarity = false,
}: {
  absChange: number | null;
  pctChange: number | null;
  currency: string;
  numberFormat: DashboardSnapshot['numberFormat'];
  invertPolarity?: boolean;
}) {
  if (absChange === null) {
    return (
      <p className="mt-1 text-[11px] text-ink-muted">
        No prior equivalent period comparison
      </p>
    );
  }

  const isPositiveOutcome = invertPolarity ? absChange < 0 : absChange > 0;
  const isNegativeOutcome = invertPolarity ? absChange > 0 : absChange < 0;

  return (
    <p
      className={cn(
        'mt-1 text-[11px] tabular-nums',
        isPositiveOutcome
          ? 'text-status-success'
          : isNegativeOutcome
            ? 'text-status-danger'
            : 'text-ink-muted'
      )}
    >
      {absChange > 0 ? '+' : ''}
      {formatCurrency(absChange, currency, numberFormat)}
      {pctChange !== null ? ` (${formatSensitiveSignedNumber(pctChange, 1)}%)` : ''} vs prior
    </p>
  );
}

export function DashboardView() {
  const router = useRouter();
  const { preferences, privacyModeEnabled } = useBootstrap();
  const { t } = useI18n();
  const { notifyError } = useNotifications();

  const timezone = preferences?.timezone ?? APP_CONFIG.defaultTimezone;
  const baseCurrency = preferences?.baseCurrency ?? APP_CONFIG.defaultCurrency;
  const numberFormat = preferences?.numberFormat ?? APP_CONFIG.defaultNumberFormat;
  const dateFormat = preferences?.dateFormat ?? APP_CONFIG.defaultDateFormat;

  const [periodPreset, setPeriodPreset] = useState<ReportingPeriodPreset>('this_month');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [trendIntervalOverride, setTrendIntervalOverride] = useState<TrendInterval | null>(null);
  const [cashflowIntervalOverride, setCashflowIntervalOverride] = useState<TrendInterval | null>(
    null
  );
  const [trendSeriesKey, setTrendSeriesKey] = useState<NetWorthSeriesKey>('netWorth');
  const [allocationView, setAllocationView] = useState<'total_assets' | 'investment_portfolio'>(
    'total_assets'
  );
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>('all');
  const [showCashBreakdown, setShowCashBreakdown] = useState<boolean>(false);

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [budgetSnapshot, setBudgetSnapshot] = useState<BudgetModuleSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // For inspecting/editing a Recent Transaction directly from Dashboard
  const [detailItem, setDetailItem] = useState<EnrichedTransactionItem | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txAccounts, setTxAccounts] = useState<Account[]>([]);
  const [txCategories, setTxCategories] = useState<Category[]>([]);

  const loadDashboard = useCallback(async () => {
    const [dash, accounts, catRes, budget] = await Promise.all([
      getDashboardSnapshot({
        periodPreset,
        customStart: customStart || null,
        customEnd: customEnd || null,
        trendInterval: trendIntervalOverride ?? undefined,
        cashflowInterval: cashflowIntervalOverride ?? undefined,
        recordOrigin: 'user',
        baseCurrency,
      }),
      listUserAccounts(),
      listUserCategoriesWithCounts(),
      getBudgetModuleSnapshot({ recordOrigin: 'user', baseCurrency }).catch(() => null),
    ]);

    return { dash, accounts, categories: catRes.categories, budget };
  }, [
    periodPreset,
    customStart,
    customEnd,
    trendIntervalOverride,
    cashflowIntervalOverride,
    baseCurrency,
  ]);

  useEffect(() => {
    let active = true;
    loadDashboard()
      .then((res) => {
        if (!active) return;
        setSnapshot(res.dash);
        setTxAccounts(res.accounts);
        setTxCategories(res.categories);
        setBudgetSnapshot(res.budget);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        const msg = normalizeErrorMessage(err);
        setLoadError(msg);
        notifyError('Failed to load dashboard overview', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadDashboard, reloadTick, notifyError]);

  // Automatic reactivity when local IndexedDB records change
  useEffect(() => {
    const unsubscribe = subscribeToDashboardChanges(() => {
      setReloadTick((t) => t + 1);
    });
    return unsubscribe;
  }, []);

  useEffect(() =>
    subscribeToBudgetChanges(() => setReloadTick((tick) => tick + 1)),
  []);

  const triggerManualRefresh = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  const handleDrillDownExpenseCategory = (categoryId: string) => {
    const params = new URLSearchParams();
    params.set('type', 'expense');
    if (categoryId !== 'uncategorized') {
      params.set('categoryId', categoryId);
    }
    if (snapshot?.dateRange.startDate) params.set('startDate', snapshot.dateRange.startDate);
    if (snapshot?.dateRange.endDate) params.set('endDate', snapshot.dateRange.endDate);
    router.push(`/transactions?${params.toString()}`);
  };

  const handleAccountNavigation = (acc: Account) => {
    if (acc.type === 'investment_pool' || acc.type === 'investment_cash' || acc.isInvestmentPool) {
      router.push('/investments');
      return;
    }
    const params = new URLSearchParams();
    params.set('accountId', acc.id);
    router.push(`/transactions?${params.toString()}`);
  };

  const filteredExpenseItems = useMemo(() => {
    if (!snapshot) return [];
    if (expenseCategoryFilter === 'all') return snapshot.expenseBreakdown.items;
    return snapshot.expenseBreakdown.items.filter(
      (item) => item.categoryId === expenseCategoryFilter
    );
  }, [snapshot, expenseCategoryFilter]);

  const investmentDisplayMetrics = useMemo(() => {
    if (!snapshot) return null;
    const inv = snapshot.investmentOverview;
    if (inv.convertedTotals.canConvertAll) {
      const c = inv.convertedTotals;
      const simpleReturnPct =
        c.netContributions > 0
          ? Math.round((c.totalInvestmentGainLoss / c.netContributions) * 10000) / 100
          : null;
      return {
        currency: c.baseCurrency,
        totalValue: c.totalInvestmentValue,
        netContributions: c.netContributions,
        unrealizedPnl: c.unrealizedPnl,
        realizedPnl: c.realizedPnl,
        simpleReturnPct,
        isConverted: inv.currencies.length > 1,
      };
    }
    const baseBucket =
      inv.byCurrency[snapshot.baseCurrency] ?? Object.values(inv.byCurrency)[0];
    if (!baseBucket) return null;
    return {
      currency: baseBucket.currency,
      totalValue: baseBucket.totalInvestmentValue,
      netContributions: baseBucket.netContributions,
      unrealizedPnl: baseBucket.unrealizedPnl,
      realizedPnl: baseBucket.realizedPnl,
      simpleReturnPct: baseBucket.simpleReturnOnNetContributionsPct,
      isConverted: false,
    };
  }, [snapshot]);

  const flowScale = snapshot
    ? Math.max(snapshot.metrics.periodIncome, snapshot.metrics.periodExpenses, 1)
    : 1;


  return (
    <AppLayout>
      <PageContainer maxWidth="wide" className="!max-w-none !px-0 !py-0">
        <div className={dashboardReference.shell}>
        <div aria-hidden="true" className={dashboardReference.ambientGlow} />
        <div className={dashboardReference.content}>
        {/* ================================================================
            1. DASHBOARD HEADER
        ================================================================ */}
        <div className="mb-5 flex flex-col justify-between gap-4 border-b border-line/80 pb-5 xl:flex-row xl:items-end">
          <div className="min-w-0">
            <p className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-brand-accent shadow-[0_0_12px_rgba(78,222,163,0.15)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-accent shadow-[0_0_10px_var(--color-accent)]" aria-hidden="true" />
              Point-in-Time Balances
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Dashboard</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/70 px-2.5 py-1 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-brand-accent" aria-hidden="true" />
                {formatDisplayDate(snapshot?.today ?? undefined, dateFormat)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/70 px-2.5 py-1">
                Base Currency:{' '}
                <strong className="font-mono font-semibold text-ink">
                  {snapshot?.baseCurrency ?? baseCurrency}
                </strong>
              </span>
              {snapshot ? (
                <span className="inline-flex items-center rounded-full border border-line bg-surface/70 px-2.5 py-1 tabular-nums">
                  Last Updated: {formatTimestamp(snapshot.generatedAt, timezone)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex w-full flex-col items-stretch gap-2 rounded-2xl border border-line bg-surface-muted/75 p-3 shadow-[var(--shadow-card)] sm:flex-row sm:flex-wrap sm:items-end xl:w-auto">
            <div className="flex min-w-0 flex-wrap items-end gap-2">
              <DateRangeFilter value={periodPreset} startDate={customStart} endDate={customEnd}
                onPresetChange={setPeriodPreset}
                onPresetSelect={() => { setTrendIntervalOverride(null); setCashflowIntervalOverride(null); setExpenseCategoryFilter('all'); }}
                onStartDateChange={setCustomStart} onEndDateChange={setCustomEnd}
                variant="buttons"
                className="flex flex-wrap items-end gap-2" />
            </div>

            <Button
              variant="outline"
              size="md"
              className="w-full sm:w-auto"
              onClick={triggerManualRefresh}
              aria-label="Refresh dashboard data"
            >
              <RefreshCw
                className={cn('h-4 w-4', loading && 'animate-spin')}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{t('common.refresh')}</span>
            </Button>
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading && !snapshot ? (
          <div className="min-w-0 space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Card key={idx} padding="md">
                  <div className="h-4 w-28 animate-pulse rounded bg-surface-muted" />
                  <div className="mt-3 h-7 w-40 animate-pulse rounded bg-surface-muted" />
                  <div className="mt-2 h-3 w-32 animate-pulse rounded bg-surface-muted" />
                </Card>
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card padding="lg">
                <div className="h-64 animate-pulse rounded bg-surface-muted" />
              </Card>
              <Card padding="lg">
                <div className="h-64 animate-pulse rounded bg-surface-muted" />
              </Card>
            </div>
          </div>
        ) : null}

        {/* Error State */}
        {loadError && !snapshot ? (
          <Card padding="lg" className="border-status-danger/40 bg-status-danger/5">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 text-status-danger" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-ink">Unable to load Dashboard</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{loadError}</p>
                </div>
              </div>
              <Button size="sm" onClick={triggerManualRefresh}>
                Try Again
              </Button>
            </div>
          </Card>
        ) : null}

        {snapshot ? (
          <div className="flex flex-col gap-5">
            {/* Multi-Currency Conversion Disclosure */}
            {snapshot.metrics.excludedCurrencies.length > 0 ? (
              <Card padding="sm" className="order-0 border-status-warning/50 bg-status-warning/10">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="text-xs text-ink">
                    <p className="font-semibold">
                      Foreign currency balances excluded from {snapshot.baseCurrency} totals:{' '}
                      <span className="font-mono">
                        {snapshot.metrics.excludedCurrencies.join(', ')}
                      </span>
                    </p>
                    <p className="mt-0.5 text-ink-muted">
                      {snapshot.metrics.excludedCurrencyItems.length > 0
                        ? snapshot.metrics.excludedCurrencyItems
                            .map(
                              (item) =>
                                `${item.currency}: ${formatCurrency(
                                  item.totalValue,
                                  item.currency,
                                  numberFormat
                                )}`
                            )
                            .join(' · ')
                        : 'No manual FX rate recorded yet.'}{' '}
                      — Set explicit manual FX rates on the Investments page to consolidate them
                      safely.
                    </p>
                  </div>
                  <Link href="/investments">
                    <Button variant="outline" size="sm">
                      Manage FX Rates
                    </Button>
                  </Link>
                </div>
              </Card>
            ) : null}

            {/* ================================================================
                2. KEY FINANCIAL METRICS (POINT-IN-TIME VS PERIOD)
            ================================================================ */}
            <section aria-label="Key Financial Metrics" className="order-1 min-w-0 space-y-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-accent">Overview</p>
                  <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-ink">Financial overview</h2>
                </div>
                <p className="text-xs text-ink-muted">Current balances and selected-period performance</p>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-line/80 bg-surface-muted/40 px-4 py-3 text-xs leading-relaxed text-ink-muted">
                <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-brand-accent shadow-[0_0_12px_var(--color-accent)]" aria-hidden="true" />
                <span>
                  <strong className="text-ink">Point-in-Time Balances</strong> reflect current
                  totals; <strong className="text-ink">Cash Flow Metrics</strong> reflect the
                  selected reporting period
                  {snapshot.dateRange.startDate && snapshot.dateRange.endDate
                    ? ` (${formatDisplayDate(snapshot.dateRange.startDate, dateFormat)} – ${formatDisplayDate(
                        snapshot.dateRange.endDate,
                        dateFormat
                      )})`
                    : ''}
                  .
                </span>
              </div>

              {/* Row 1: Point-in-Time Asset Metrics */}
              <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {/* Primary Highlighted Card: Net Worth */}
                <Card
                  padding="md"
                  className="relative isolate overflow-hidden rounded-xl border border-outline-variant/40 bg-gradient-to-b from-surface-muted/90 to-surface/80 shadow-[0_8px_24px_-6px_rgba(16,185,129,0.20)] xl:col-span-2"
                >
                  <div className="pointer-events-none absolute -right-8 -top-8 -z-10 h-36 w-36 rounded-full bg-brand-accent/10 blur-2xl" aria-hidden="true" />
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-medium text-ink-muted">
                        Net Worth ({snapshot.baseCurrency})
                      </p>
                      <span
                        title="Net Worth = Total Eligible Financial Assets (Bank, Cash, E-Wallet, Investment Pool, Platform Cash, and Holdings Market Value). Liability tracking is not yet active."
                        className="text-ink-muted"
                      >
                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                    <span className="rounded-full bg-brand-accent/15 px-2.5 py-1 text-[10px] font-semibold text-brand-accent shadow-[0_0_12px_rgba(78,222,163,0.15)]">
                      Point-in-Time
                    </span>
                  </div>
                  <p className="mt-2 break-words text-[26px] font-bold tracking-tight tabular-nums text-ink sm:text-[32px]">
                    {formatCurrency(
                      snapshot.metrics.netWorth,
                      snapshot.baseCurrency,
                      numberFormat
                    )}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-muted">Total eligible financial assets · Cash + Investments</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: 'netWorth', label: 'Net Worth' },
                          { id: 'availableCash', label: 'Cash' },
                          { id: 'investmentValue', label: 'Investments' },
                        ] as const
                      ).map((series) => (
                        <button
                          key={series.id}
                          type="button"
                          onClick={() => setTrendSeriesKey(series.id)}
                          className={cn(
                            'rounded-full px-2 py-1 text-[10px] font-medium transition-colors',
                            trendSeriesKey === series.id
                              ? 'bg-brand-accent/15 text-brand-accent'
                              : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                          )}
                        >
                          {series.label}
                        </button>
                      ))}
                    </div>
                    <div className="w-24">
                      <Select
                        aria-label="Net worth trend interval"
                        value={trendIntervalOverride ?? snapshot.netWorthTrend.interval}
                        onChange={(e) => setTrendIntervalOverride(e.target.value as TrendInterval)}
                        options={INTERVAL_OPTIONS}
                      />
                    </div>
                  </div>
                  <div className="mt-1 -mb-2">
                    <NetWorthTrendChart
                      points={snapshot.netWorthTrend.points}
                      hasSufficientData={snapshot.netWorthTrend.hasSufficientData}
                      insufficientReason={snapshot.netWorthTrend.insufficientReason}
                      seriesKey={trendSeriesKey}
                      currency={snapshot.baseCurrency}
                      numberFormat={numberFormat}
                      dateFormat={dateFormat}
                      privacyModeEnabled={privacyModeEnabled}
                      compact
                    />
                  </div>
                  <div className="relative z-10 flex items-center justify-between pt-2 text-[11px] text-ink-muted">
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-brand-accent" aria-hidden="true" />
                      {snapshot.netWorthTrend.snapshotPointCount} saved · {snapshot.netWorthTrend.reconstructedPointCount} reconstructed
                    </span>
                    <span className="text-[10px]">{snapshot.netWorthTrend.interval} trend</span>
                  </div>
                </Card>

                {/* Available Cash */}
                <Card padding="md" className="border-brand-secondary/20 bg-gradient-to-br from-brand-secondary/5 to-transparent">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-medium text-ink-muted">
                        Available Cash ({snapshot.baseCurrency})
                      </p>
                      <span
                        title="Includes active Bank, Cash, and E-Wallet accounts. Excludes Investment Pool, Platform Cash, and Holdings."
                        className="text-ink-muted"
                      >
                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                    <Wallet className="h-4 w-4 text-brand-accent" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-ink">
                    {formatCurrency(
                      snapshot.metrics.availableCash,
                      snapshot.baseCurrency,
                      numberFormat
                    )}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-ink-muted">
                    <span>
                      {snapshot.availableCashAccounts.length} active spending account
                      {snapshot.availableCashAccounts.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCashBreakdown((v) => !v)}
                      className="inline-flex items-center gap-0.5 font-medium text-brand-accent hover:underline"
                    >
                      <span>{showCashBreakdown ? 'Hide' : 'Breakdown'}</span>
                      {showCashBreakdown ? (
                        <ChevronUp className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {showCashBreakdown && snapshot.availableCashAccounts.length > 0 ? (
                    <div className="mt-3 space-y-1 border-t border-line pt-2 text-xs tabular-nums">
                      {snapshot.availableCashAccounts.map((acc) => (
                        <div key={acc.account.id} className="flex justify-between gap-2">
                          <span className="truncate text-ink-muted">{acc.account.name}</span>
                          <span className="shrink-0 font-medium text-ink">
                            {formatCurrency(
                              acc.currentBalance,
                              acc.account.currency,
                              numberFormat
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </Card>

                {/* Investment Value */}
                <Card padding="md" className="border-status-warning/20 bg-gradient-to-br from-status-warning/5 to-transparent">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-medium text-ink-muted">
                        Investment Value ({snapshot.baseCurrency})
                      </p>
                      <span
                        title="Includes Investment Pool + Platform Cash + Current Market Value of Holdings from Stage 4."
                        className="text-ink-muted"
                      >
                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                    <PiggyBank className="h-4 w-4 text-brand-secondary" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-ink">
                    {formatCurrency(
                      snapshot.metrics.investmentValue,
                      snapshot.baseCurrency,
                      numberFormat
                    )}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-ink-muted">
                    <span>Pool + Platform Cash + Holdings</span>
                    <Link
                      href="/investments"
                      className="font-medium text-brand-accent hover:underline"
                    >
                      Open Portfolio
                    </Link>
                  </div>
                </Card>
              </div>

              {/* Monthly Flow Summary */}
              <Card
                padding="md"
                className="overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-muted/60"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-ink">Cash Flow &amp; Savings</h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-accent/10 px-2.5 py-1 text-[11px] font-semibold text-brand-accent">
                    {snapshot.metrics.savingsRatePct !== null
                      ? `${formatSensitiveNumber(snapshot.metrics.savingsRatePct, 1)}% Saved`
                      : 'Savings Rate Unavailable'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-canvas/60 p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-brand-accent">
                      <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="text-[11px] font-semibold">Total Inflow</span>
                    </div>
                    <p className="text-lg font-semibold tabular-nums text-ink">
                      {formatCurrency(snapshot.metrics.periodIncome, snapshot.baseCurrency, numberFormat)}
                    </p>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full bg-brand-accent transition-[width]"
                        style={{ width: privacyModeEnabled ? '0%' : `${(snapshot.metrics.periodIncome / flowScale) * 100}%` }}
                      />
                    </div>
                    <ComparisonLine
                      absChange={snapshot.metrics.comparison.incomeChangeAbs}
                      pctChange={snapshot.metrics.comparison.incomeChangePct}
                      currency={snapshot.baseCurrency}
                      numberFormat={numberFormat}
                    />
                  </div>
                  <div className="rounded-lg bg-canvas/60 p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-status-danger">
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="text-[11px] font-semibold">Total Outflow</span>
                    </div>
                    <p className="text-lg font-semibold tabular-nums text-ink">
                      {formatCurrency(snapshot.metrics.periodExpenses, snapshot.baseCurrency, numberFormat)}
                    </p>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full bg-status-danger transition-[width]"
                        style={{ width: privacyModeEnabled ? '0%' : `${(snapshot.metrics.periodExpenses / flowScale) * 100}%` }}
                      />
                    </div>
                    <ComparisonLine
                      absChange={snapshot.metrics.comparison.expenseChangeAbs}
                      pctChange={snapshot.metrics.comparison.expenseChangePct}
                      currency={snapshot.baseCurrency}
                      numberFormat={numberFormat}
                      invertPolarity
                    />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-surface/70 px-3 py-2.5">
                  <span className="text-xs text-ink-muted">Net Retained Surplus</span>
                  <span
                    className={cn(
                      'text-base font-semibold tabular-nums',
                      snapshot.metrics.periodNetCashFlow >= 0 ? 'text-brand-accent' : 'text-status-danger'
                    )}
                  >
                    {snapshot.metrics.periodNetCashFlow > 0 ? '+' : ''}
                    {formatCurrency(snapshot.metrics.periodNetCashFlow, snapshot.baseCurrency, numberFormat)}
                  </span>
                </div>
              </Card>
              <Card padding="md" className="border-brand-accent/20 bg-gradient-to-r from-surface-muted/90 via-surface-muted/60 to-surface/80 shadow-[var(--shadow-card)]">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-accent/15 text-brand-accent shadow-[0_0_12px_rgba(78,222,163,0.20)]">
                    <Lightbulb className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <h2 className="text-sm font-semibold text-ink">Financial Insights</h2>
                      <span className="rounded bg-status-warning/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-status-warning">
                        Local Data
                      </span>
                    </div>
                    {snapshot.insights.length === 0 ? (
                      <p className="text-xs leading-relaxed text-ink-muted">
                        Insufficient data for deterministic insights in this reporting period.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {snapshot.insights.slice(0, 2).map((insight) => (
                          <div key={insight.id}>
                            <p className="text-xs font-semibold text-ink">
                              {formatPrivacySensitiveText(insight.title)}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                              {formatPrivacySensitiveText(insight.description)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            </section>

            {/* Reference Quick Actions mapped to existing application routes */}
            <section aria-label="Quick Actions" className="order-2 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight text-ink">Quick Actions</h2>
                <span className="text-[11px] text-ink-muted">4 shortcuts</span>
              </div>
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                {[
                  { href: '/transactions', label: 'Transactions', icon: ArrowLeftRight, tone: 'text-brand-accent' },
                  { href: '/investments', label: 'Investments', icon: PiggyBank, tone: 'text-brand-secondary' },
                  { href: '/analytics', label: 'Analytics', icon: TrendingUp, tone: 'text-status-warning' },
                  { href: '/profile#accounts', label: 'Accounts', icon: Landmark, tone: 'text-brand-accent' },
                ].map((action) => {
                  const Icon = action.icon;
                  return (
                    <Link
                      key={action.href}
                      href={action.href}
                      className="group flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-xl border border-outline-variant/30 bg-surface-muted/55 px-1.5 py-3 text-center shadow-sm transition-all hover:bg-surface-muted active:scale-[0.98]"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface shadow-inner transition-colors group-hover:bg-canvas">
                        <Icon className={cn('h-5 w-5', action.tone)} aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-semibold leading-tight text-ink sm:text-[11px]">{action.label}</span>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* ================================================================
                3 & 4. NET WORTH TREND + INCOME VS EXPENSES CHARTS
            ================================================================ */}
            <div className="order-8 grid gap-6 lg:grid-cols-12">

              <Card padding="md" className="min-w-0 overflow-hidden lg:col-span-12">
                <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Income vs Expenses</h2>
                    <p className="text-[11px] text-ink-muted">
                      Excludes internal transfers, contributions, and asset purchases
                    </p>
                  </div>
                  <div className="w-28">
                    <Select
                      aria-label="Income vs expenses interval"
                      value={cashflowIntervalOverride ?? snapshot.incomeVsExpenses.interval}
                      onChange={(e) =>
                        setCashflowIntervalOverride(e.target.value as TrendInterval)
                      }
                      options={INTERVAL_OPTIONS}
                    />
                  </div>
                </div>
                <IncomeVsExpenseChart
                  points={snapshot.incomeVsExpenses.points}
                  currency={snapshot.baseCurrency}
                  numberFormat={numberFormat}
                  privacyModeEnabled={privacyModeEnabled}
                />
              </Card>
            </div>

            {/* Asset Allocation and Connected Platforms */}
            <div className="order-4 grid gap-6 lg:grid-cols-12">
              <Card padding="md" className="order-0 min-w-0 overflow-hidden lg:col-span-12">
                <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Asset Allocation</h2>
                    <p className="text-[11px] text-ink-muted">
                      Positive eligible financial assets in {snapshot.baseCurrency}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAllocationView('total_assets')}
                      className={cn(
                        'min-h-9 rounded-lg border px-3 py-1.5 text-[11px] font-medium transition-colors',
                        allocationView === 'total_assets'
                          ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground'
                          : 'border-line bg-surface text-ink-muted hover:bg-surface-muted'
                      )}
                    >
                      Total Assets
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllocationView('investment_portfolio')}
                      className={cn(
                        'min-h-9 rounded-lg border px-3 py-1.5 text-[11px] font-medium transition-colors',
                        allocationView === 'investment_portfolio'
                          ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground'
                          : 'border-line bg-surface text-ink-muted hover:bg-surface-muted'
                      )}
                    >
                      Investment Portfolio
                    </button>
                  </div>
                </div>

                <AssetAllocationBreakdownChart
                  items={
                    allocationView === 'total_assets'
                      ? snapshot.assetAllocation.totalAssetsItems
                      : snapshot.assetAllocation.investmentOnlyItems
                  }
                  currency={snapshot.baseCurrency}
                  numberFormat={numberFormat}
                  emptyMessage={
                    allocationView === 'total_assets'
                      ? 'Add balances or holdings to view your Total Financial Asset allocation.'
                      : 'Add valued investment holdings in Stage 4 to view your asset-class allocation.'
                  }
                  privacyModeEnabled={privacyModeEnabled}
                />
              </Card>

              <Card padding="md" className="order-2 min-w-0 overflow-hidden lg:col-span-12">
                <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Expense Breakdown</h2>
                    <p className="text-[11px] text-ink-muted">
                      Click any category row to inspect transactions in that category
                    </p>
                  </div>
                  {snapshot.expenseBreakdown.items.length > 0 ? (
                    <div className="w-full sm:w-52">
                      <Select
                        aria-label="Filter expense breakdown category"
                        value={expenseCategoryFilter}
                        onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                        options={[
                          { value: 'all', label: 'All Categories' },
                          ...snapshot.expenseBreakdown.items.map((item) => ({
                            value: item.categoryId,
                            label: item.categoryName,
                          })),
                        ]}
                      />
                    </div>
                  ) : null}
                </div>

                <ExpenseBreakdownChart
                  items={filteredExpenseItems}
                  currency={snapshot.baseCurrency}
                  numberFormat={numberFormat}
                  onSelectCategory={handleDrillDownExpenseCategory}
                  privacyModeEnabled={privacyModeEnabled}
                />
              </Card>

              <Card padding="md" className="order-1 min-w-0 overflow-hidden lg:col-span-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Connected Custodies &amp; Brokers</h2>
                    <p className="text-[11px] text-ink-muted">Active investment platforms · native balances</p>
                  </div>
                  <Link href="/investments" aria-label="Open investment platforms" className="text-brand-accent hover:text-brand-primary">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
                {snapshot.investmentOverview.platforms.filter((platform) => !platform.platform.isArchived).length === 0 ? (
                  <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed border-line px-5 text-center text-xs text-ink-muted">
                    Add an investment platform to see its current native-currency balance here.
                  </div>
                ) : (
                  <div className="divide-y divide-line rounded-xl border border-line bg-surface/50">
                    {snapshot.investmentOverview.platforms
                      .filter((platform) => !platform.platform.isArchived)
                      .slice(0, 4)
                      .map((platform) => (
                        <Link
                          key={platform.platform.id}
                          href="/investments"
                          className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-surface-muted/60"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-secondary/15 text-xs font-bold text-brand-secondary">
                              {platform.platform.name.slice(0, 2).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-ink">{platform.platform.name}</p>
                              <p className="mt-0.5 truncate text-[10px] text-ink-muted">{platform.platform.kind.replaceAll('_', ' ')} · {platform.currency}</p>
                            </div>
                          </div>
                          <span className="shrink-0 text-right text-xs font-semibold tabular-nums text-ink">
                            {formatCurrency(platform.totalPlatformValue, platform.currency, numberFormat)}
                          </span>
                        </Link>
                      ))}
                  </div>
                )}
              </Card>
            </div>

            {/* ================================================================
                7 & 8. INVESTMENT OVERVIEW + ACCOUNT BALANCES
            ================================================================ */}
            <div className="order-9 grid gap-6 lg:grid-cols-12">
              {/* Investment Overview */}
              <Card padding="md" className="min-w-0 overflow-hidden lg:col-span-6">
                <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Investment Overview</h2>
                    <p className="text-[11px] text-ink-muted">
                      Consolidated from Stage 4 Portfolio Engine
                    </p>
                  </div>
                  <Link href="/investments">
                    <Button variant="outline" size="sm">
                      <span>Open Investments</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>

                {investmentDisplayMetrics ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3">
                        <p className="text-[11px] text-ink-muted">Total Value</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
                          {formatCurrency(
                            investmentDisplayMetrics.totalValue,
                            investmentDisplayMetrics.currency,
                            numberFormat
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3">
                        <p className="text-[11px] text-ink-muted">Net Contributions</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
                          {formatCurrency(
                            investmentDisplayMetrics.netContributions,
                            investmentDisplayMetrics.currency,
                            numberFormat
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3">
                        <p className="text-[11px] text-ink-muted">Unrealized P/L</p>
                        <p
                          className={cn(
                            'mt-1 text-sm font-semibold tabular-nums',
                            investmentDisplayMetrics.unrealizedPnl > 0
                              ? 'text-status-success'
                              : investmentDisplayMetrics.unrealizedPnl < 0
                                ? 'text-status-danger'
                                : 'text-ink'
                          )}
                        >
                          {investmentDisplayMetrics.unrealizedPnl > 0 ? '+' : ''}
                          {formatCurrency(
                            investmentDisplayMetrics.unrealizedPnl,
                            investmentDisplayMetrics.currency,
                            numberFormat
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3">
                        <p className="text-[11px] text-ink-muted">Realized P/L</p>
                        <p
                          className={cn(
                            'mt-1 text-sm font-semibold tabular-nums',
                            investmentDisplayMetrics.realizedPnl > 0
                              ? 'text-status-success'
                              : investmentDisplayMetrics.realizedPnl < 0
                                ? 'text-status-danger'
                                : 'text-ink'
                          )}
                        >
                          {investmentDisplayMetrics.realizedPnl > 0 ? '+' : ''}
                          {formatCurrency(
                            investmentDisplayMetrics.realizedPnl,
                            investmentDisplayMetrics.currency,
                            numberFormat
                          )}
                        </p>
                      </div>
                    </div>

                    {investmentDisplayMetrics.simpleReturnPct !== null ? (
                      <p className="text-xs tabular-nums text-ink-muted">
                        Simple Return on Net Contributions:{' '}
                        <strong className="text-ink">
                          {formatSensitiveSignedNumber(investmentDisplayMetrics.simpleReturnPct, 2)}%
                        </strong>
                      </p>
                    ) : null}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="mb-2 text-xs font-semibold text-ink">Top Holdings</p>
                        {snapshot.investmentOverview.holdings.filter((h) => h.quantity > 0).length ===
                        0 ? (
                          <p className="text-xs text-ink-muted">No open holdings yet.</p>
                        ) : (
                          <div className="divide-y divide-line rounded-lg border border-line">
                            {snapshot.investmentOverview.holdings
                              .filter((h) => h.quantity > 0)
                              .slice(0, 4)
                              .map((h) => (
                                <div
                                  key={h.holding.id}
                                  className="flex items-center justify-between px-3 py-2 text-xs"
                                >
                                  <div>
                                    <p className="font-semibold text-ink">{h.holding.symbol}</p>
                                    <p className="text-[11px] text-ink-muted">
                                      {h.platformName} ·{' '}
                                      <span className="font-mono tabular-nums">
                                        {formatPrivacySensitiveText(
                                          formatNumericValue(
                                            h.quantity,
                                            h.quantity % 1 === 0 ? 0 : 4,
                                            numberFormat
                                          )
                                        )}
                                      </span>
                                    </p>
                                  </div>
                                  <span className="font-semibold tabular-nums text-ink">
                                    {formatCurrency(h.marketValue, h.holding.currency, numberFormat)}
                                  </span>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>

                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">
                    No investment activity or holdings recorded yet.
                  </p>
                )}
              </Card>

              {/* Account Balances Grouped by Type */}
              <Card padding="md" className="min-w-0 overflow-hidden lg:col-span-6">
                <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Account Balances</h2>
                    <p className="text-[11px] text-ink-muted">
                      Active local accounts grouped by type (click to inspect activity)
                    </p>
                  </div>
                  <Link href="/profile">
                    <Button variant="ghost" size="sm">
                      Manage Accounts
                    </Button>
                  </Link>
                </div>

                {snapshot.groupedAccountBalances.every((g) => g.items.length === 0) ? (
                  <EmptyState
                    icon={<Landmark className="h-5 w-5" />}
                    title="No active accounts"
                    description="Create a Bank, Cash, or E-Wallet account in Profile & Settings to start tracking balances."
                  />
                ) : (
                  <div className="space-y-4">
                    {snapshot.groupedAccountBalances
                      .filter((group) => group.items.length > 0)
                      .map((group) => (
                        <div key={group.groupKey}>
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                            <span>{group.groupLabel}</span>
                            <span className="font-mono tabular-nums">
                              {Object.entries(group.totalsByCurrency)
                                .map(([cur, amt]) => formatCurrency(amt, cur, numberFormat))
                                .join(' · ')}
                            </span>
                          </div>
                          <div className="divide-y divide-line rounded-lg border border-line">
                            {group.items.map((item) => (
                              <button
                                key={item.account.id}
                                type="button"
                                onClick={() => handleAccountNavigation(item.account)}
                                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-surface-muted/50"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-ink">
                                    {item.account.name}
                                  </p>
                                  <p className="text-[11px] text-ink-muted">
                                    {ACCOUNT_TYPE_LABELS[item.account.type]} ·{' '}
                                    <span className="font-mono">{item.account.currency}</span>
                                  </p>
                                </div>
                                <span
                                  className={cn(
                                    'shrink-0 font-semibold tabular-nums',
                                    item.currentBalance < 0 ? 'text-status-danger' : 'text-ink'
                                  )}
                                >
                                  {formatCurrency(
                                    item.currentBalance,
                                    item.account.currency,
                                    numberFormat
                                  )}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Budget preview reuses the existing monthly budget snapshot. */}
            <Card padding="none" className="order-5 overflow-hidden rounded-xl border border-outline-variant/35 bg-surface-muted/45">
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-accent/15 text-brand-accent">
                    <Wallet className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Budget Overview</h2>
                    <p className="text-[11px] text-ink-muted">
                      {budgetSnapshot?.periodLabel ?? 'Current monthly plan'}
                    </p>
                  </div>
                </div>
                <Link href="/budget" className="shrink-0">
                  <Button variant="outline" size="sm">
                    Manage Caps
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              </div>

              {budgetSnapshot ? (
                <div className="p-4 sm:p-5">
                  <div className="mb-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-canvas/55 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Total Budget</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
                        {formatCurrency(budgetSnapshot.summary.totalBudget, budgetSnapshot.baseCurrency, numberFormat)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-canvas/55 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Actual Spending</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
                        {formatCurrency(budgetSnapshot.summary.totalActualBudgetedExpenses, budgetSnapshot.baseCurrency, numberFormat)}
                      </p>
                    </div>
                  </div>
                  {budgetSnapshot.summary.excludedCurrencies.length > 0 ? (
                    <p className="mb-3 rounded-lg border border-status-warning/25 bg-status-warning/10 px-3 py-2 text-[11px] text-status-warning">
                      Some budget currencies are not included in the consolidated total: {budgetSnapshot.summary.excludedCurrencies.join(', ')}.
                    </p>
                  ) : null}
                  {budgetSnapshot.items.length > 0 ? (
                    <div className="space-y-3">
                      {budgetSnapshot.items.slice(0, 3).map((item) => {
                        const statusStyle = item.status === 'over_budget'
                          ? { label: 'Over Budget', badge: 'bg-status-danger/15 text-status-danger', bar: 'bg-status-danger' }
                          : item.status === 'near_limit'
                            ? { label: 'Near Limit', badge: 'bg-status-warning/15 text-status-warning', bar: 'bg-status-warning' }
                            : { label: 'On Track', badge: 'bg-brand-accent/15 text-brand-accent', bar: 'bg-brand-accent' };
                        const progressWidth = item.utilizationPct === null
                          ? 0
                          : Math.min(100, Math.max(0, item.utilizationPct));
                        return (
                          <div key={item.budget.id} className="rounded-lg border border-line/70 bg-surface/50 p-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-ink">{item.categoryName}</p>
                                <p className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
                                  {formatCurrency(item.actualAmount, item.currency, numberFormat)} / {formatCurrency(item.availableBudget, item.currency, numberFormat)}
                                </p>
                              </div>
                              <span className={cn('shrink-0 rounded-full px-2 py-1 text-[9px] font-bold', statusStyle.badge)}>
                                {statusStyle.label}
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                              <div
                                className={cn('h-full rounded-full transition-[width]', statusStyle.bar)}
                                style={{ width: privacyModeEnabled ? '0%' : `${progressWidth}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-line bg-canvas/40 px-4 py-7 text-center">
                      <p className="text-xs font-semibold text-ink">No monthly budgets yet</p>
                      <p className="mt-1 text-[11px] text-ink-muted">Create category limits to track spending against a plan.</p>
                      <Link href="/budget" className="mt-3 inline-flex text-xs font-semibold text-brand-accent hover:underline">Create a budget</Link>
                    </div>
                  )}
                </div>
              ) : (
                <p className="px-5 py-8 text-center text-xs text-ink-muted">Budget details are temporarily unavailable.</p>
              )}
            </Card>

            {/* Recent Activity */}
            <div className="order-7 grid gap-6 lg:grid-cols-12">
              <Card padding="none" className="min-w-0 overflow-hidden lg:col-span-12">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Recent Transactions</h2>
                    <p className="text-[11px] text-ink-muted">
                      Latest logical records (paired transfers displayed once)
                    </p>
                  </div>
                  <Link href="/transactions">
                    <Button variant="outline" size="sm">
                      <span>View All</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>

                {snapshot.recentTransactions.length === 0 ? (
                  <div className="px-5 py-10 text-center text-xs text-ink-muted">
                    No transactions recorded yet. Add your first income, expense, or transfer on the
                    Transactions page.
                  </div>
                ) : (
                  <div className="divide-y divide-line">
                    {snapshot.recentTransactions.map((item) => {
                      const tx = item.transaction;
                      return (
                        <div
                          key={tx.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setDetailItem(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setDetailItem(item);
                            }
                          }}
                          className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-xs transition-colors hover:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary sm:px-5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={cn(
                              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line',
                                tx.type === 'income'
                                  ? 'bg-status-success/10 text-status-success'
                                  : tx.type === 'expense'
                                    ? 'bg-status-danger/10 text-status-danger'
                                    : 'bg-brand-secondary/10 text-brand-secondary'
                              )}
                            >
                              {tx.type === 'income' ? (
                                <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                              ) : tx.type === 'expense' ? (
                                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-ink">{tx.description}</p>
                              <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                                <span className="tabular-nums">
                                  {formatDisplayDate(tx.date, dateFormat)}
                                </span>{' '}
                                · {item.categoryName || 'Transfer'} ·{' '}
                                {tx.type === 'transfer'
                                  ? `${item.accountName} -> ${item.destinationAccountName ?? '—'}`
                                  : item.accountName}
                              </p>
                            </div>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 font-semibold tabular-nums',
                              tx.type === 'income'
                                ? 'text-status-success'
                                : tx.type === 'expense'
                                  ? 'text-status-danger'
                                  : 'text-ink'
                            )}
                          >
                            {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                            {formatCurrency(tx.amount, tx.currency, numberFormat)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

            </div>
          </div>
        ) : null}
        </div>
        </div>
      </PageContainer>

      {/* Detail & Edit Modals for Recent Transactions */}
      <TransactionDetailModal
        item={detailItem}
        onClose={() => setDetailItem(null)}
        onEdit={(item) => setEditingTx(item.transaction)}
        onDeleted={triggerManualRefresh}
        numberFormat={numberFormat}
        dateFormat={dateFormat}
        timezone={timezone}
      />

      <TransactionFormModal
        open={Boolean(editingTx)}
        onClose={() => setEditingTx(null)}
        onSaved={triggerManualRefresh}
        accounts={txAccounts}
        categories={txCategories}
        timezone={timezone}
        initialTransaction={editingTx}
      />
    </AppLayout>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleArrowDown,
  CircleArrowUp,
  Landmark,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { PageContainer } from '@/components/layout/page-container';
import transactionReference from '@/components/transactions/transactions-reference.module.css';
import { TransactionDetailModal } from '@/components/transactions/transaction-detail-modal';
import { DateRangeFilter } from '@/components/shared/date-range-filter';
import { TransactionFormModal } from '@/components/transactions/transaction-form-modal';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { Select } from '@/components/ui/select';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { useI18n } from '@/hooks/use-i18n';
import { useNotifications } from '@/hooks/use-notifications';
import { useBootstrap } from '@/hooks/use-bootstrap';
import { APP_CONFIG } from '@/lib/config';
import { formatCurrency } from '@/lib/currency';
import { formatPrivacySensitiveText } from '@/lib/privacy-mode';
import {
  formatDisplayDate,
  formatTimestamp,
  getPeriodDateRange,
  type ReportingPeriodPreset,
} from '@/lib/dates';
import { cn } from '@/lib/utils';
import {
  getAccountBalancesSnapshot,
  type AccountBalancesSnapshot,
} from '@/services/account-balance.service';
import {
  getFinancialSummaryForPeriod,
  type FinancialSummarySnapshot,
} from '@/services/financial-summary.service';
import { getDashboardSnapshot } from '@/services/dashboard.service';
import type { ExpenseBreakdownResult } from '@/services/dashboard-chart.service';
import { listUserAccounts, listUserCategoriesWithCounts } from '@/services/settings.service';
import {
  deleteTransaction,
  listTransactionsFiltered,
  type EnrichedTransactionItem,
  type PaginatedTransactionsResult,
} from '@/services/transaction.service';
import type {
  Account,
  AccountType,
  Category,
  Subcategory,
  Transaction,
  TransactionType,
} from '@/types/entities';

const ACCOUNT_TYPE_SHORT: Record<AccountType, string> = {
  bank: 'Bank',
  cash: 'Cash',
  ewallet: 'E-Wallet',
  investment_pool: 'Inv. Pool',
  investment_cash: 'Platform Cash',
  credit_card: 'Card',
  other: 'Other',
};

export function TransactionsView() {
  const searchParams = useSearchParams();
  const { preferences, privacyModeEnabled } = useBootstrap();
  const { t } = useI18n();
  const { confirm } = useConfirmDialog();
  const { notifySuccess, notifyError } = useNotifications();

  const timezone = preferences?.timezone ?? APP_CONFIG.defaultTimezone;
  const baseCurrency = preferences?.baseCurrency ?? APP_CONFIG.defaultCurrency;
  const numberFormat = preferences?.numberFormat ?? APP_CONFIG.defaultNumberFormat;
  const dateFormat = preferences?.dateFormat ?? APP_CONFIG.defaultDateFormat;

  // Reporting period & filters (supports deep-link query params from Dashboard drill-downs)
  const [periodPreset, setPeriodPreset] = useState<ReportingPeriodPreset>(() => {
    const startParam = searchParams.get('startDate');
    const endParam = searchParams.get('endDate');
    if (startParam || endParam) return 'custom';
    const presetParam = searchParams.get('preset') as ReportingPeriodPreset | null;
    if (
      presetParam &&
      ['this_month', 'this_year', 'custom'].includes(presetParam)
    ) {
      return presetParam;
    }
    return 'this_month';
  });
  const [customStart, setCustomStart] = useState<string>(
    () => searchParams.get('startDate') ?? ''
  );
  const [customEnd, setCustomEnd] = useState<string>(
    () => searchParams.get('endDate') ?? ''
  );
  const [search, setSearch] = useState<string>(() => searchParams.get('search') ?? '');
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>(() => {
    const t = searchParams.get('type');
    return t === 'income' || t === 'expense' || t === 'transfer' ? t : 'all';
  });
  const [categoryFilter, setCategoryFilter] = useState<string>(
    () => searchParams.get('categoryId') ?? 'all'
  );
  const [accountFilter, setAccountFilter] = useState<string>(
    () => searchParams.get('accountId') ?? 'all'
  );
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // Data state
  const [loading, setLoading] = useState<boolean>(true);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [balances, setBalances] = useState<AccountBalancesSnapshot | null>(null);
  const [summary, setSummary] = useState<FinancialSummarySnapshot | null>(null);
  const [expenseBreakdown, setExpenseBreakdown] = useState<ExpenseBreakdownResult | null>(null);
  const [ledger, setLedger] = useState<PaginatedTransactionsResult>({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 20,
    totalPages: 1,
  });

  // UI state
  const [showBalancesPanel, setShowBalancesPanel] = useState<boolean>(true);
  const [showArchivedAccounts, setShowArchivedAccounts] = useState<boolean>(false);
  const [formModalOpen, setFormModalOpen] = useState<boolean>(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [detailItem, setDetailItem] = useState<EnrichedTransactionItem | null>(null);

  const activeDateRange = useMemo(
    () =>
      getPeriodDateRange(periodPreset, {
        timezone,
        customStart: customStart || null,
        customEnd: customEnd || null,
      }),
    [periodPreset, timezone, customStart, customEnd]
  );

  const fetchAllTransactionData = useCallback(async () => {
    const [accountRows, categoryData, balanceSnapshot, summarySnapshot, dashboardSnapshot, ledgerResult] =
      await Promise.all([
        listUserAccounts(),
        listUserCategoriesWithCounts(),
        getAccountBalancesSnapshot({ recordOrigin: 'user' }),
        getFinancialSummaryForPeriod({
          preset: periodPreset,
          customStart: customStart || null,
          customEnd: customEnd || null,
          timezone,
          primaryCurrency: baseCurrency,
          recordOrigin: 'user',
        }),
        getDashboardSnapshot({
          periodPreset,
          customStart: customStart || null,
          customEnd: customEnd || null,
          baseCurrency,
          recordOrigin: 'user',
        }),
        listTransactionsFiltered({
          recordOrigin: 'user',
          search,
          type: typeFilter,
          categoryId: categoryFilter,
          accountId: accountFilter,
          startDate: activeDateRange.startDate,
          endDate: activeDateRange.endDate,
          sortOrder,
          page,
          pageSize,
        }),
      ]);

    return {
      accountRows,
      categoryRows: categoryData.categories,
      subcategoryRows: categoryData.subcategories,
      balanceSnapshot,
      summarySnapshot,
      dashboardSnapshot,
      ledgerResult,
    };
  }, [
    periodPreset,
    customStart,
    customEnd,
    timezone,
    baseCurrency,
    search,
    typeFilter,
    categoryFilter,
    accountFilter,
    activeDateRange.startDate,
    activeDateRange.endDate,
    sortOrder,
    page,
    pageSize,
  ]);

  useEffect(() => {
    let active = true;
    fetchAllTransactionData()
      .then((data) => {
        if (!active) return;
        setAccounts(data.accountRows);
        setCategories(data.categoryRows);
        setSubcategories(data.subcategoryRows);
        setBalances(data.balanceSnapshot);
        setSummary(data.summarySnapshot);
        setExpenseBreakdown(data.dashboardSnapshot.expenseBreakdown);
        setLedger(data.ledgerResult);
      })
      .catch((error) => {
        if (active) notifyError('Failed to load transaction data', error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAllTransactionData, reloadTick, notifyError]);

  const triggerReload = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  const activeAccounts = useMemo(
    () => accounts.filter((acc) => !acc.isArchived),
    [accounts]
  );

  const archivedAccountCount = useMemo(
    () => accounts.filter((acc) => acc.isArchived).length,
    [accounts]
  );

  const visibleBalanceItems = useMemo(() => {
    if (!balances) return [];
    return showArchivedAccounts
      ? balances.items
      : balances.items.filter((item) => !item.account.isArchived);
  }, [balances, showArchivedAccounts]);

  const currencySummaryEntries = useMemo(() => {
    if (!summary) return [];
    return Object.values(summary.byCurrency);
  }, [summary]);

  const currencyBalanceTotals = useMemo(() => {
    if (!balances) return [];
    return Object.values(balances.totalsByCurrency);
  }, [balances]);

  const hasActiveFilters =
    search.trim() !== '' ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    accountFilter !== 'all' ||
    sortOrder !== 'newest';

  const handleResetFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setAccountFilter('all');
    setSortOrder('newest');
    setPage(1);
  };

  const handleOpenCreate = () => {
    setEditingTx(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (item: EnrichedTransactionItem) => {
    setEditingTx(item.transaction);
    setFormModalOpen(true);
  };

  const handleQuickDelete = async (
    e: React.MouseEvent,
    item: EnrichedTransactionItem
  ) => {
    e.stopPropagation();
    const tx = item.transaction;
    const isTransfer = tx.type === 'transfer';
    const approved = await confirm({
      title: isTransfer ? 'Delete Internal Transfer' : 'Delete Transaction',
      description: isTransfer
        ? `Delete transfer "${tx.description}" (${formatPrivacySensitiveText(formatCurrency(tx.amount, tx.currency, numberFormat))})? Both source and destination balances will be restored.`
        : `Delete "${tx.description}" (${formatPrivacySensitiveText(formatCurrency(tx.amount, tx.currency, numberFormat))})? Account balance will be updated automatically.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!approved) return;

    try {
      await deleteTransaction(tx.id, { recordOrigin: 'user' });
      notifySuccess(
        isTransfer ? 'Transfer deleted' : 'Transaction deleted',
        'Account balances and summaries updated.'
      );
      triggerReload();
    } catch (error) {
      notifyError('Failed to delete transaction', error);
    }
  };

  const activeRangeLabel = useMemo(() => {
    const startLabel = activeDateRange.startDate
      ? formatDisplayDate(activeDateRange.startDate, dateFormat)
      : 'Start';
    const endLabel = activeDateRange.endDate
      ? formatDisplayDate(activeDateRange.endDate, dateFormat)
      : 'Today';
    return `${startLabel} – ${endLabel}`;
  }, [activeDateRange.startDate, activeDateRange.endDate, dateFormat]);

  const showingFrom = ledger.totalCount === 0 ? 0 : (ledger.page - 1) * ledger.pageSize + 1;
  const showingTo = Math.min(ledger.page * ledger.pageSize, ledger.totalCount);
  const groupedTransactions = useMemo(() => {
    const groups = new Map<string, EnrichedTransactionItem[]>();
    for (const item of ledger.items) {
      const date = item.transaction.date;
      groups.set(date, [...(groups.get(date) ?? []), item]);
    }
    return Array.from(groups.entries());
  }, [ledger.items]);
  const distributionColors = ['#7bd0ff', '#ffb95f', '#00a6e0', '#4edea3'];

  return (
    <AppLayout>
      <PageContainer maxWidth="wide" className="!max-w-none !px-0 !py-0">
        <div className={transactionReference.shell}>
          <div aria-hidden="true" className={transactionReference.ambientGlow} />
          <div className={transactionReference.content}>
        <div className="mb-4 flex flex-col gap-3.5">
          <div>
            <h1 className="text-[26px] font-bold tracking-tight text-ink">{t('page.transactions.title')}</h1>
            <p className="mt-1 text-[13px] leading-snug text-ink-muted">{t('page.transactions.description')}</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Link href="/transactions/import" className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-surface-muted/90 px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted">
              <Mail className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              <span>Import Gmail</span>
            </Link>
            <Link href="/profile#accounts" className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-surface-muted/90 px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted">
              <Landmark className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              <span>Accounts</span>
            </Link>
          </div>
          <Button onClick={handleOpenCreate} className="h-11 w-full rounded-xl bg-brand-primary text-sm font-bold text-brand-primary-foreground shadow-[0_2px_16px_rgba(78,222,163,0.35)] hover:bg-brand-primary/90">
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span>Add Transaction</span>
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          {/* Period Selector + Summary KPI Cards */}
          <section aria-label="Financial summary" className="space-y-4">
            <div className="rounded-xl border border-white/5 bg-surface-muted/60 p-1">
              <DateRangeFilter className={transactionReference.dateFilter} value={periodPreset} onPresetChange={(preset) => { setPeriodPreset(preset); setPage(1); }} startDate={customStart} endDate={customEnd} onStartDateChange={(date) => { setCustomStart(date); setPage(1); }} onEndDateChange={(date) => { setCustomEnd(date); setPage(1); }} variant="buttons" />
            </div>


            <Card padding="md" className="overflow-hidden rounded-2xl border-white/5 bg-[#161d24] p-5 shadow-lg">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Net Cash Flow</span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className={cn('text-[28px] font-bold tracking-tight', (summary?.netCashFlow ?? 0) > 0 ? 'text-status-success' : (summary?.netCashFlow ?? 0) < 0 ? 'text-status-danger' : 'text-white')}>
                      {formatPrivacySensitiveText(`${(summary?.netCashFlow ?? 0) > 0 ? '+' : ''}${formatCurrency(summary?.netCashFlow ?? 0, summary?.primaryCurrency ?? baseCurrency, numberFormat)}`)}
                    </span>
                    <span className="rounded-full border border-brand-primary/20 bg-brand-primary/10 px-2 py-0.5 text-[11px] font-bold text-brand-primary">{summary?.transactionCount ?? 0} transactions</span>
                  </div>
                  <p className="text-xs text-ink-muted">{activeRangeLabel}</p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/5 bg-surface-muted/70 text-brand-primary shadow-inner"><Landmark className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" /></div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="flex min-w-0 items-center gap-3 rounded-xl border border-white/5 bg-[#0f151c]/90 p-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-brand-primary/20 bg-brand-primary/10 text-brand-primary"><CircleArrowDown className="h-5 w-5" aria-hidden="true" /></span>
                  <div className="min-w-0"><span className="block truncate text-xs text-ink-muted">Income</span><span className="block truncate text-[15px] font-bold tracking-tight text-brand-primary">{formatPrivacySensitiveText(`+${formatCurrency(summary?.totalIncome ?? 0, summary?.primaryCurrency ?? baseCurrency, numberFormat)}`)}</span></div>
                </div>
                <div className="flex min-w-0 items-center gap-3 rounded-xl border border-white/5 bg-[#0f151c]/90 p-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-status-danger/20 bg-status-danger/10 text-status-danger"><CircleArrowUp className="h-5 w-5" aria-hidden="true" /></span>
                  <div className="min-w-0"><span className="block truncate text-xs text-ink-muted">Expenses</span><span className="block truncate text-[15px] font-bold tracking-tight text-status-danger">{formatPrivacySensitiveText(`-${formatCurrency(summary?.totalExpenses ?? 0, summary?.primaryCurrency ?? baseCurrency, numberFormat)}`)}</span></div>
                </div>
              </div>
              <div className="mt-4 space-y-2.5 border-t border-white/5 pt-4">
                <div className="flex items-center justify-between text-xs"><span className="font-medium text-ink-muted">Spending Distribution</span><span className="text-ink-muted/70">{expenseBreakdown?.items.length ?? 0} categories</span></div>
                {expenseBreakdown && expenseBreakdown.items.length > 0 ? (
                  <>
                    <div className="flex h-2.5 w-full gap-1 overflow-hidden rounded-full" aria-label="Spending category distribution">
                      {expenseBreakdown.items.slice(0, 4).map((item, index) => <span key={item.categoryId} className="h-full rounded-full" style={{ width: privacyModeEnabled ? 0 : `${item.percentageOfTotal}%`, backgroundColor: distributionColors[index] }} />)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                      {expenseBreakdown.items.slice(0, 4).map((item, index) => <span key={item.categoryId} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: distributionColors[index] }} /><span>{formatPrivacySensitiveText(`${item.categoryName} ${item.percentageOfTotal}%`)}</span></span>)}
                    </div>
                  </>
                ) : <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-ink-muted">Expense categories will appear here once transactions are recorded.</p>}
              </div>
            </Card>
            {currencySummaryEntries.length > 1 ? (
              <Card padding="sm" className="bg-surface-muted/60">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                  <span className="font-semibold text-ink">Currency Breakdown:</span>
                  {currencySummaryEntries.map((bucket) => (
                    <div key={bucket.currency} className="flex items-center gap-2 tabular-nums">
                      <span className="font-mono font-semibold text-ink">{bucket.currency}</span>
                      <span className="text-status-success">
                        {formatPrivacySensitiveText(`+${formatCurrency(bucket.totalIncome, bucket.currency, numberFormat)}`)}
                      </span>
                      <span className="text-status-danger">
                        {formatPrivacySensitiveText(`-${formatCurrency(bucket.totalExpenses, bucket.currency, numberFormat)}`)}
                      </span>
                      <span className="text-ink-muted">
                        (Net {formatPrivacySensitiveText(formatCurrency(bucket.netCashFlow, bucket.currency, numberFormat))})
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}
          </section>

          {/* Account Balances Strip */}
          <section aria-label="Account balances">
            <Card padding="none">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-sm font-semibold text-ink">Account Balances</h2>
                  {currencyBalanceTotals.map((tot) => (
                    <span
                      key={tot.currency}
                      className="rounded border border-line bg-surface-muted px-2 py-0.5 text-xs font-medium tabular-nums text-ink"
                    >
                      Total {tot.currency}:{' '}
                      {formatPrivacySensitiveText(formatCurrency(tot.totalAccountBalance, tot.currency, numberFormat))}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  {archivedAccountCount > 0 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowArchivedAccounts((v) => !v)}
                    >
                      {showArchivedAccounts
                        ? 'Hide Archived'
                        : `Show Archived (${archivedAccountCount})`}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowBalancesPanel((v) => !v)}
                  >
                    {showBalancesPanel ? (
                      <>
                        <span>Collapse</span>
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <span>Expand</span>
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {showBalancesPanel ? (
                visibleBalanceItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-between gap-3 px-5 py-6 text-center sm:flex-row sm:text-left">
                    <div>
                      <p className="text-sm font-medium text-ink">
                        Create your first account in Settings
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Add a Bank Account, Cash wallet, or E-Wallet with an opening balance to
                        track transactions.
                      </p>
                    </div>
                    <Link href="/profile#accounts">
                      <Button variant="outline" size="sm">
                        <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Manage Accounts</span>
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
                    {visibleBalanceItems.map((item) => {
                      const acc = item.account;
                      return (
                        <div key={acc.id} className="bg-surface px-5 py-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-ink">{acc.name}</p>
                              <p className="mt-0.5 text-xs text-ink-muted">
                                {ACCOUNT_TYPE_SHORT[acc.type] ?? acc.type} ·{' '}
                                <span className="font-mono">{acc.currency}</span>
                                {acc.isArchived ? ' · Archived' : ''}
                              </p>
                            </div>
                            <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                              {formatPrivacySensitiveText(formatCurrency(item.currentBalance, acc.currency, numberFormat))}
                            </p>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] tabular-nums text-ink-muted">
                            <span>
                              Opening:{' '}
                              {formatPrivacySensitiveText(formatCurrency(item.openingBalance, acc.currency, numberFormat))}
                            </span>
                            <span>
                              {item.excludedFromConsolidatedTotal
                                ? 'Mirrored in Pool'
                                : `${item.transactionCount} tx`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : null}
            </Card>
          </section>

          {/* Search, Filter & Transaction Ledger */}
          <section aria-label="Transaction ledger" className="space-y-4">
            <Card padding="sm">
              <div className="grid gap-3 md:grid-cols-12">
                <div className="relative md:col-span-4">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search transactions"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search description or notes..."
                    className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus-visible:border-brand-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
                  />
                </div>

                <div className="md:col-span-8">
                  <div aria-label="Transaction type filters" className="flex items-center gap-1.5 overflow-x-auto py-1">
                    {([
                      ['all', 'All'],
                      ['expense', 'Expense'],
                      ['income', 'Income'],
                      ['transfer', 'Transfer'],
                    ] as const).map(([value, label]) => (
                      <button key={value} type="button" aria-pressed={typeFilter === value} onClick={() => { setTypeFilter(value); setPage(1); }} className={cn('whitespace-nowrap rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors', typeFilter === value ? 'border-brand-primary/20 bg-surface-bright text-brand-primary shadow-sm' : 'border-transparent bg-surface-muted text-ink-muted hover:text-ink')}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-4">
                  <Select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setPage(1);
                    }}
                    options={[
                      { value: 'all', label: 'All Categories' },
                      ...categories.map((c) => ({
                        value: c.id,
                        label: `${c.name}${c.isArchived ? ' (Archived)' : ''}`,
                      })),
                    ]}
                  />
                </div>

                <div className="md:col-span-2">
                  <Select
                    aria-label="Filter by account"
                    value={accountFilter}
                    onChange={(e) => {
                      setAccountFilter(e.target.value);
                      setPage(1);
                    }}
                    options={[
                      { value: 'all', label: 'All Accounts' },
                      ...accounts.map((a) => ({
                        value: a.id,
                        label: `${a.name}${a.isArchived ? ' (Archived)' : ''}`,
                      })),
                    ]}
                  />
                </div>

                <div className="md:col-span-2">
                  <Select
                    aria-label="Sort transactions"
                    value={sortOrder}
                    onChange={(e) => {
                      setSortOrder(e.target.value as 'newest' | 'oldest');
                      setPage(1);
                    }}
                    options={[
                      { value: 'newest', label: 'Newest First' },
                      { value: 'oldest', label: 'Oldest First' },
                    ]}
                  />
                </div>
              </div>

              {hasActiveFilters ? (
                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-xs">
                  <span className="text-ink-muted">
                    Showing filtered results ({ledger.totalCount} match
                    {ledger.totalCount === 1 ? '' : 'es'})
                  </span>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 font-medium text-brand-secondary hover:underline"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset filters</span>
                  </button>
                </div>
              ) : null}
            </Card>

            {loading ? (
              <Card padding="lg">
                <div className="py-8 text-center text-sm text-ink-muted">
                  Loading local transaction ledger...
                </div>
              </Card>
            ) : accounts.length === 0 ? (
              <EmptyState
                icon={<Landmark className="h-5 w-5" aria-hidden="true" />}
                title="Create your first account in Settings"
                description="Transactions require at least one local account (bank, cash, or e-wallet) to track opening and current balances."
                action={
                  <Link href="/profile#accounts">
                    <Button size="sm">Go to Account Settings</Button>
                  </Link>
                }
              />
            ) : ledger.items.length === 0 ? (
              <EmptyState
                icon={<ArrowLeftRight className="h-5 w-5" aria-hidden="true" />}
                title={
                  hasActiveFilters || true
                    ? 'No transactions match this period or filter'
                    : 'No transactions recorded yet'
                }
                description={
                  hasActiveFilters || true
                    ? 'Try changing the reporting period or resetting your active search and filters.'
                    : 'Record your first income, expense, or internal transfer to start tracking local balances.'
                }
                action={
                  hasActiveFilters || true ? (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {hasActiveFilters ? (
                        <Button variant="outline" size="sm" onClick={handleResetFilters}>
                          Reset Filters
                        </Button>
                      ) : null}
                      {activeAccounts.length > 0 ? (
                        <Button size="sm" onClick={handleOpenCreate}>
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Add Transaction</span>
                        </Button>
                      ) : null}
                    </div>
                  ) : (
                    <Button size="sm" onClick={handleOpenCreate}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add First Transaction</span>
                    </Button>
                  )
                }
              />
            ) : (
              <>
              <Card padding="none" className="overflow-hidden">
                <div className="divide-y divide-white/5">
                  {groupedTransactions.map(([date, items]) => (
                    <section key={date} className="px-3 py-4 sm:px-5">
                      <div className="mb-2 flex items-center justify-between px-1">
                        <h3 className="text-[13px] font-semibold text-ink-muted">{formatDisplayDate(date, dateFormat)}</h3>
                        <span className="text-[11px] text-ink-muted/80">{items.length} {items.length === 1 ? 'transaction' : 'transactions'}</span>
                      </div>
                      <div className="space-y-2">
                        {items.map((item) => {
                          const tx = item.transaction;
                          const TypeIcon = tx.type === 'income' ? ArrowDownLeft : tx.type === 'expense' ? ArrowUpRight : ArrowLeftRight;
                          const typeColor = tx.type === 'income' ? 'text-status-success' : tx.type === 'expense' ? 'text-status-danger' : 'text-brand-secondary';
                          const typeTone = tx.type === 'income' ? 'border-status-success/20 bg-status-success/10' : tx.type === 'expense' ? 'border-status-danger/20 bg-status-danger/10' : 'border-brand-secondary/20 bg-brand-secondary/10';
                          return (
                            <div key={tx.id} role="button" tabIndex={0} onClick={() => setDetailItem(item)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setDetailItem(item); } }} className="group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/5 bg-surface/70 p-3 transition-colors hover:bg-surface-muted/90">
                              <div className="flex min-w-0 items-center gap-3">
                                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', typeTone, typeColor)}><TypeIcon className="h-5 w-5" aria-hidden="true" /></span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-ink">{tx.description || item.categoryName}</p>
                                  <p className="mt-0.5 truncate text-xs text-ink-muted">{item.categoryName}{item.subcategoryName ? ` · ${item.subcategoryName}` : ''} · {tx.type === 'transfer' ? `${item.accountName} → ${item.destinationAccountName ?? '—'}` : item.accountName}</p>
                                  <p className="mt-0.5 text-[10px] capitalize text-ink-muted/80">{formatTimestamp(tx.createdAt, timezone)} · {tx.type}</p>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <p className={cn('text-right text-sm font-bold tabular-nums', typeColor)}>{tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}{formatPrivacySensitiveText(formatCurrency(tx.amount, tx.currency, numberFormat))}</p>
                                <div className="hidden items-center gap-0.5 group-hover:flex sm:flex" onClick={(event) => event.stopPropagation()}>
                                  <IconButton label={`Edit ${tx.description}`} variant="ghost" size="sm" onClick={() => handleOpenEdit(item)}><Pencil className="h-3.5 w-3.5" /></IconButton>
                                  <IconButton label={`Delete ${tx.description}`} variant="ghost" size="sm" onClick={(event) => void handleQuickDelete(event, item)}><Trash2 className="h-3.5 w-3.5 text-status-danger" /></IconButton>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
                {/* Pagination Bar */}
                <div className="flex flex-col items-center justify-between gap-3 border-t border-line bg-surface-muted/40 px-5 py-3 text-xs sm:flex-row">
                  <div className="flex items-center gap-3 text-ink-muted tabular-nums">
                    <span>
                      Showing {showingFrom}–{showingTo} of {ledger.totalCount}
                    </span>
                    <select
                      aria-label="Rows per page"
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(1);
                      }}
                      className="h-8 rounded-md border border-line bg-surface px-2 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
                    >
                      <option value={10}>10 / page</option>
                      <option value={20}>20 / page</option>
                      <option value={50}>50 / page</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={ledger.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Previous</span>
                    </Button>
                    <span className="px-2 font-mono text-xs tabular-nums text-ink-muted">
                      Page {ledger.page} of {ledger.totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={ledger.page >= ledger.totalPages}
                      onClick={() => setPage((p) => Math.min(ledger.totalPages, p + 1))}
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </Card>
              <Button variant="outline" onClick={handleOpenCreate} className="h-11 w-full rounded-xl border-white/10 bg-surface-muted/70 text-brand-primary hover:bg-surface-muted">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Another Transaction</span>
              </Button>
              </>
            )}
          </section>
        </div>
          </div>
        </div>
      </PageContainer>

      <TransactionFormModal
        open={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingTx(null);
        }}
        onSaved={triggerReload}
        accounts={accounts}
        categories={categories}
        subcategories={subcategories}
        timezone={timezone}
        initialTransaction={editingTx}
      />

      <TransactionDetailModal
        item={detailItem}
        onClose={() => setDetailItem(null)}
        onEdit={handleOpenEdit}
        onDeleted={triggerReload}
        numberFormat={numberFormat}
        dateFormat={dateFormat}
        timezone={timezone}
      />
    </AppLayout>
  );
}

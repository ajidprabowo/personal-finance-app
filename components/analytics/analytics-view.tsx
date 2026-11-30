'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Briefcase,
  Filter,
  Info,
  Landmark,
  Lightbulb,
  PiggyBank,
  RefreshCw,
  RotateCcw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  ExpenseCategoryDonutChart,
  ExpenseCategoryHorizontalChart,
  ExpenseTrendSeriesChart,
  IncomeTrendChart,
  InvestmentActivityHistoryChart,
  InvestmentValueHistoryChart,
  NetWorthAnalyticsTrendChart,
  SavingsMonthlyTrendChart,
} from '@/components/analytics/analytics-charts';
import { AppLayout } from '@/components/layout/app-layout';
import analyticsReference from '@/components/analytics/analytics-reference.module.css';
import { DateRangeFilter } from '@/components/shared/date-range-filter';
import { PageContainer } from '@/components/layout/page-container';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useBootstrap } from '@/hooks/use-bootstrap';
import { useI18n } from '@/hooks/use-i18n';
import { APP_CONFIG } from '@/lib/config';
import { formatCurrency as formatCurrencyValue } from '@/lib/currency';
import {
  formatPrivacySensitiveText,
  formatSensitiveNumber,
  formatSensitiveSignedNumber,
} from '@/lib/privacy-mode';
import { formatDisplayDate, getTodayInTimezone, type ReportingPeriodPreset } from '@/lib/dates';
import { normalizeErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import {
  getAnalyticsSnapshot,
  subscribeToAnalyticsChanges,
  type AnalyticsSnapshot,
  type HealthIndicatorStatus,
} from '@/services/analytics.service';

type AnalyticsSectionTab =
  | 'all'
  | 'cashflow'
  | 'behavior_savings'
  | 'investments_networth'
  | 'health_insights';

const SECTION_TABS: Array<{ id: AnalyticsSectionTab; label: string }> = [
  { id: 'all', label: 'Full Report' },
  { id: 'cashflow', label: 'Income & Expenses' },
  { id: 'behavior_savings', label: 'Behavior & Savings' },
  { id: 'investments_networth', label: 'Investments & Net Worth' },
  { id: 'health_insights', label: 'Health & Insights' },
];

function healthStatusStyles(status: HealthIndicatorStatus): {
  label: string;
  badge: string;
} {
  if (status === 'healthy') {
    return {
      label: 'On Track',
      badge: 'border-status-success/30 bg-status-success/10 text-status-success',
    };
  }
  if (status === 'caution') {
    return {
      label: 'Moderate',
      badge: 'border-status-warning/30 bg-status-warning/10 text-status-warning',
    };
  }
  if (status === 'attention') {
    return {
      label: 'Elevated',
      badge: 'border-status-danger/30 bg-status-danger/10 text-status-danger',
    };
  }
  return {
    label: 'Insufficient Data',
    badge: 'border-line bg-surface-muted text-ink-muted',
  };
}

export function AnalyticsView() {
  const router = useRouter();
  const { preferences, privacyModeEnabled } = useBootstrap();
  const { t } = useI18n();

  const [periodPreset, setPeriodPreset] = useState<ReportingPeriodPreset>('this_month');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [transactionType, setTransactionType] = useState<'all' | 'income' | 'expense'>('all');
  const [platformId, setPlatformId] = useState<string>('all');
  const [assetClassId, setAssetClassId] = useState<string>('all');
  const [holdingId, setHoldingId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<AnalyticsSectionTab>('all');
  const [expenseChartMode, setExpenseChartMode] = useState<'monthly' | 'daily'>('monthly');
  const [calendarMonth, setCalendarMonth] = useState(() => getTodayInTimezone(APP_CONFIG.defaultTimezone).slice(0, 7));
  const [selectedHeatmapDate, setSelectedHeatmapDate] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [annualSnapshot, setAnnualSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [annualLoading, setAnnualLoading] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadSnapshot = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await getAnalyticsSnapshot({
          periodPreset,
          customStart: customStart || null,
          customEnd: customEnd || null,
          accountId,
          categoryId,
          transactionType,
          platformId,
          assetClassId,
          holdingId,
        });
        setSnapshot(data);
      } catch (err) {
        setError(normalizeErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      periodPreset,
      customStart,
      customEnd,
      accountId,
      categoryId,
      transactionType,
      platformId,
      assetClassId,
      holdingId,
    ]
  );

  useEffect(() => {
    let cancelled = false;
    getAnalyticsSnapshot({
      periodPreset,
      customStart: customStart || null,
      customEnd: customEnd || null,
      accountId,
      categoryId,
      transactionType,
      platformId,
      assetClassId,
      holdingId,
    })
      .then((data) => {
        if (!cancelled) {
          setSnapshot(data);
          setError(null);
          setLoading(false);
          setRefreshing(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(normalizeErrorMessage(err));
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    periodPreset,
    customStart,
    customEnd,
    accountId,
    categoryId,
    transactionType,
    platformId,
    assetClassId,
    holdingId,
  ]);

  useEffect(() => {
    return subscribeToAnalyticsChanges(() => {
      void loadSnapshot(true);
    });
  }, [loadSnapshot]);

  useEffect(() => {
    const timezone = preferences?.timezone ?? APP_CONFIG.defaultTimezone;
    const today = getTodayInTimezone(timezone);
    const end = new Date(`${today}T00:00:00.000Z`);
    const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
    const customStart = start.toISOString().slice(0, 10);
    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (!cancelled) setAnnualLoading(true);
        return getAnalyticsSnapshot({
          periodPreset: 'custom',
          customStart,
          customEnd: today,
          accountId,
          categoryId,
          transactionType,
          platformId,
          assetClassId,
          holdingId,
        });
      })
      .then((data) => { if (!cancelled) setAnnualSnapshot(data); })
      .catch(() => { if (!cancelled) setAnnualSnapshot(null); })
      .finally(() => { if (!cancelled) setAnnualLoading(false); });
    return () => { cancelled = true; };
  }, [preferences?.timezone, accountId, categoryId, transactionType, platformId, assetClassId, holdingId]);

  const resetFilters = () => {
    setPeriodPreset('this_month');
    setCustomStart('');
    setCustomEnd('');
    setAccountId('all');
    setCategoryId('all');
    setTransactionType('all');
    setPlatformId('all');
    setAssetClassId('all');
    setHoldingId('all');
    setSelectedHeatmapDate(null);
    setCalendarMonth(getTodayInTimezone(preferences?.timezone ?? APP_CONFIG.defaultTimezone).slice(0, 7));
  };

  const handlePeriodPresetChange = (preset: ReportingPeriodPreset) => {
    setPeriodPreset(preset);
    setSelectedHeatmapDate(null);
    const month = preset === 'custom' && customStart
      ? customStart.slice(0, 7)
      : getTodayInTimezone(preferences?.timezone ?? APP_CONFIG.defaultTimezone).slice(0, 7);
    setCalendarMonth(month);
  };

  const handleCustomStartChange = (date: string) => {
    setCustomStart(date);
    setSelectedHeatmapDate(null);
    if (date) setCalendarMonth(date.slice(0, 7));
  };

  const baseCurrency =
    snapshot?.overview.currency ?? preferences?.baseCurrency ?? APP_CONFIG.defaultCurrency;
  const numberFormat =
    snapshot?.numberFormat ?? preferences?.numberFormat ?? APP_CONFIG.defaultNumberFormat;
  const dateFormat =
    snapshot?.dateFormat ?? preferences?.dateFormat ?? APP_CONFIG.defaultDateFormat;
  const formatCurrency = (amount: number, currency: string, format = numberFormat) =>
    formatPrivacySensitiveText(formatCurrencyValue(amount, currency, format));

  const scoredIndicators = (snapshot?.healthIndicators ?? []).filter((indicator) => indicator.status !== 'insufficient');
  const allocationRows = (() => {
    if (!snapshot) return null;
    const normalizeCategory = (name: string) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const needsNames = new Set(['transportation', 'food beverage', 'housing', 'internet', 'family']);
    const wantsNames = new Set(['shopping', 'playing entertainment', 'entertainment', 'subscription']);
    let needs = 0;
    let wants = 0;
    let unclassified = 0;
    for (const item of snapshot.expenses.byCategory) {
      const name = normalizeCategory(item.categoryName);
      if (needsNames.has(name)) needs += item.amount;
      else if (wantsNames.has(name)) wants += item.amount;
      else unclassified += item.amount;
    }
    const investment = snapshot.investments.periodGrossContributions;
    const total = needs + wants + investment;
    return {
      total,
      unclassified,
      rows: [
        { label: 'Needs', target: 40, actual: total > 0 ? (needs / total) * 100 : null, amount: needs, color: '#7bd0ff' },
        { label: 'Wants', target: 30, actual: total > 0 ? (wants / total) * 100 : null, amount: wants, color: '#ffb95f' },
        { label: 'Investment', target: 30, actual: total > 0 ? (investment / total) * 100 : null, amount: investment, color: '#4edea3' },
      ],
    };
  })();
  const healthScore = scoredIndicators.length > 0
    ? Math.round(scoredIndicators.reduce((total, indicator) => total + (indicator.status === 'healthy' ? 100 : indicator.status === 'caution' ? 65 : 30), 0) / scoredIndicators.length)
    : null;
  const [calendarYear, calendarMonthNumber] = calendarMonth.split('-').map(Number);
  const calendarDateCount = new Date(Date.UTC(calendarYear, calendarMonthNumber, 0)).getUTCDate();
  const calendarOffset = (new Date(Date.UTC(calendarYear, calendarMonthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const heatmapPoints = snapshot?.expenses.dailySeries ?? [];
  const heatmapByDate = new Map(heatmapPoints.map((point) => [point.bucketKey, point]));
  const heatmapDateInRange = (date: string) => {
    if (!snapshot) return false;
    return (!snapshot.context.dateRange.startDate || date >= snapshot.context.dateRange.startDate) &&
      (!snapshot.context.dateRange.endDate || date <= snapshot.context.dateRange.endDate);
  };
  const maxDailySpending = Math.max(...heatmapPoints.map((point) => point.amount), 0);
  const monthTitle = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(calendarYear, calendarMonthNumber - 1, 1)));
  const selectedHeatmapPoint = selectedHeatmapDate ? heatmapByDate.get(selectedHeatmapDate) : null;
  const selectedDayTransactions = selectedHeatmapDate
    ? (snapshot?.expenses.dailyTransactions ?? []).filter((tx) => tx.date === selectedHeatmapDate)
    : [];
  const todayDate = getTodayInTimezone(preferences?.timezone ?? APP_CONFIG.defaultTimezone);
  const formatCompactSpending = (amount: number) => {
    const absoluteAmount = Math.abs(amount);
    if (absoluteAmount >= 1_000_000) {
      return `${(absoluteAmount / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt`;
    }
    if (absoluteAmount >= 1_000) {
      return `${(absoluteAmount / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}k`;
    }
    return Math.round(absoluteAmount).toLocaleString('id-ID');
  };

  const moveHeatmapMonth = (offset: number) => {
    const nextMonth = new Date(Date.UTC(calendarYear, calendarMonthNumber - 1 + offset, 1));
    const year = nextMonth.getUTCFullYear();
    const month = String(nextMonth.getUTCMonth() + 1).padStart(2, '0');
    const start = `${year}-${month}-01`;
    const end = `${year}-${month}-${String(new Date(Date.UTC(year, nextMonth.getUTCMonth() + 1, 0)).getUTCDate()).padStart(2, '0')}`;
    setCalendarMonth(`${year}-${month}`);
    setSelectedHeatmapDate(null);
    setPeriodPreset('custom');
    setCustomStart(start);
    setCustomEnd(end);
  };

  const calendarCells: Array<{ date: string; day: number } | null> = [
    ...Array.from({ length: calendarOffset }, () => null),
    ...Array.from({ length: calendarDateCount }, (_, index) => {
      const day = index + 1;
      return { date: `${calendarMonth}-${String(day).padStart(2, '0')}`, day };
    }),
  ];

  const navigateToExpenseCategory = (catId: string) => {
    const params = new URLSearchParams();
    params.set('type', 'expense');
    if (catId !== 'uncategorized') params.set('categoryId', catId);
    if (snapshot?.context.dateRange.startDate) {
      params.set('startDate', snapshot.context.dateRange.startDate);
    }
    if (snapshot?.context.dateRange.endDate) {
      params.set('endDate', snapshot.context.dateRange.endDate);
    }
    router.push(`/transactions?${params.toString()}`);
  };

  const showSection = (group: Exclude<AnalyticsSectionTab, 'all'>) =>
    activeTab === 'all' || activeTab === group;

  return (
    <AppLayout>
      <PageContainer maxWidth="wide" className="!max-w-none !px-0 !py-0">
        <div className={analyticsReference.shell}>
          <div aria-hidden="true" className={analyticsReference.ambientGlow} />
          <div className={analyticsReference.content}>
        <PageHeader
          title={t('page.analytics.title')}
          description={t('page.analytics.description')}
          action={
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                {t('common.reset')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadSnapshot(true)}
                loading={refreshing}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('common.refresh')}
              </Button>
            </div>
          }
        />
        <div className="space-y-6">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-surface-muted/60 px-4 py-2.5">
            <div className="flex items-center gap-2 text-[11px] text-ink-muted">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-primary opacity-50" /><span className="relative inline-flex h-2 w-2 rounded-full bg-brand-primary" /></span>
              <span>{snapshot ? `Local ledger · Updated ${formatDisplayDate(snapshot.generatedAt.slice(0, 10), dateFormat)}` : 'Reading local ledger…'}</span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-primary/20 bg-brand-primary/10 px-2.5 py-1 text-[11px] font-bold text-brand-primary">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              {healthScore === null ? 'Financial Health · Unavailable' : `Financial Health · ${healthScore}/100`}
            </span>
          </div>

          {/* Global Analytics Filter Toolbar */}
          <Card className="relative z-10 border-white/5 bg-[#161c23]/90 p-4 shadow-lg">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <Filter className="h-3.5 w-3.5 text-brand-accent" />
              <span>Analytics Filters</span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <DateRangeFilter className={analyticsReference.timeframeFilter} value={periodPreset} onPresetChange={handlePeriodPresetChange}
                startDate={customStart} endDate={customEnd}
                onStartDateChange={handleCustomStartChange} onEndDateChange={setCustomEnd} variant="buttons" />
              <Select
                label="Account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                options={[
                  { value: 'all', label: 'All Accounts' },
                  ...(snapshot?.filterOptions.accounts ?? []).map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.currency})`,
                  })),
                ]}
              />
              <Select
                label="Category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                options={[
                  { value: 'all', label: 'All Categories' },
                  ...(snapshot?.filterOptions.categories ?? []).map((c) => ({
                    value: c.id,
                    label: `${c.name} (${c.kind})`,
                  })),
                ]}
              />
            </div>

            {periodPreset === 'custom' ? (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-line pt-3 sm:grid-cols-3">
                <Select
                  label="Holding Filter"
                  value={holdingId}
                  onChange={(e) => setHoldingId(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Holdings' },
                    ...(snapshot?.filterOptions.holdings ?? []).map((h) => ({
                      value: h.id,
                      label: `${h.symbol} — ${h.name}`,
                    })),
                  ]}
                />
              </div>
            ) : null}

          </Card>

          {error ? (
            <Card className="border-status-danger/30 bg-status-danger/5 p-4 text-xs text-status-danger">
              {error}
            </Card>
          ) : null}

          {loading || !snapshot ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Card key={idx} className="h-28 animate-pulse bg-surface-muted/60" />
              ))}
            </div>
          ) : (
            <>
              {snapshot.excludedCurrencies.length > 0 ? (
                <Card className="border-status-warning/30 bg-status-warning/10 p-3.5 text-xs text-ink">
                  <p className="font-semibold text-status-warning">Some currencies are omitted from converted totals: {snapshot.excludedCurrencies.join(', ')}</p>
                  <p className="mt-1 text-ink-muted">No manual FX rate was available for the selected dates. These amounts are excluded rather than estimated.</p>
                </Card>
              ) : null}

              {/* Financial Health Score */}
              <Card className="relative isolate overflow-hidden rounded-2xl border-white/5 bg-gradient-to-b from-[#1a2027] to-[#161c23] p-4 shadow-[0_12px_32px_rgba(0,0,0,0.4)]">
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-primary/40 to-transparent" />
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Financial Health Score</span>
                    <div className="mt-1 flex flex-wrap items-baseline gap-2">
                      <span className="text-[30px] font-bold leading-9 tracking-tight text-ink">{healthScore === null ? '—' : formatPrivacySensitiveText(String(healthScore))}</span>
                      <span className="text-sm text-ink-muted">/100</span>
                      <span className="rounded-full bg-brand-primary/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-brand-primary">
                        {healthScore === null ? 'Insufficient Data' : healthScore >= 80 ? 'On Track' : healthScore >= 60 ? 'Moderate' : 'Needs Attention'}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-ink-muted">Average available local indicator status: On Track 100, Moderate 65, Elevated 30. Unavailable indicators are excluded.</p>
                  </div>
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full p-[5px]" style={{ background: healthScore === null || privacyModeEnabled ? '#2f353d' : `conic-gradient(#4edea3 ${healthScore}%, #2f353d ${healthScore}% 100%)` }}>
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-[#1a2027] text-[11px] font-bold text-brand-primary">{healthScore === null ? '—' : `${formatPrivacySensitiveText(String(healthScore))}%`}</div>
                  </div>
                </div>
                <div className="mb-4 grid grid-cols-2 gap-2">
                  {snapshot.healthIndicators.map((indicator) => {
                    const points = indicator.status === 'healthy' ? 100 : indicator.status === 'caution' ? 65 : indicator.status === 'attention' ? 30 : null;
                    return <div key={indicator.id} className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-surface-muted/70 p-2.5"><span className="truncate text-[10px] text-ink-muted">{indicator.label}</span><span className="shrink-0 text-xs font-bold text-ink">{points === null ? '—' : formatPrivacySensitiveText(`${points}`)}<span className="text-[9px] font-normal text-ink-muted">/100</span></span></div>;
                  })}
                </div>
                <div className="flex items-start gap-2 rounded-xl bg-surface-muted/60 p-3 text-xs text-ink-muted"><Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" /><p>{snapshot.insights[0] ? <><strong className="font-semibold text-ink">{formatPrivacySensitiveText(snapshot.insights[0].title)}</strong> {formatPrivacySensitiveText(snapshot.insights[0].description)}</> : 'More local transaction history is needed before a deterministic financial insight is available.'}</p></div>
              </Card>

              {/* Cash Flow Trajectory */}
              <Card className="rounded-2xl border-white/5 bg-[#1a2027] p-4 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                <div className="mb-3 flex items-center justify-between gap-3"><div><span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Cash Flow Trajectory</span><h2 className="text-sm font-semibold text-ink">Inflow vs Outflow</h2></div><span className="rounded-full bg-brand-primary/10 px-2.5 py-1 text-[10px] font-bold text-brand-primary">{snapshot.overview.netSavings >= 0 ? 'Surplus' : 'Deficit'} · {formatPrivacySensitiveText(formatSensitiveNumber(snapshot.overview.savingsRatePct ?? 0, 1))}%</span></div>
                <div className="mb-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-surface-muted/60 p-2.5"><span className="mb-1 flex items-center gap-1.5 text-[10px] text-ink-muted"><span className="h-2 w-2 rounded-full bg-[#4edea3]" />Inflow</span><strong className="text-sm font-bold text-brand-primary">{formatCurrency(snapshot.overview.totalIncome, baseCurrency)}</strong></div>
                  <div className="rounded-xl bg-surface-muted/60 p-2.5"><span className="mb-1 flex items-center gap-1.5 text-[10px] text-ink-muted"><span className="h-2 w-2 rounded-full bg-[#ffb4ab]" />Outflow</span><strong className="text-sm font-bold text-status-danger">{formatCurrency(snapshot.overview.totalExpenses, baseCurrency)}</strong></div>
                </div>
                <div className="grid gap-3 md:grid-cols-2"><div className="rounded-xl bg-surface/60 p-2"><p className="px-2 pt-1 text-[10px] font-semibold text-ink-muted">Income</p><IncomeTrendChart points={snapshot.income.trendSeries} currency={baseCurrency} numberFormat={numberFormat} /></div><div className="rounded-xl bg-surface/60 p-2"><p className="px-2 pt-1 text-[10px] font-semibold text-ink-muted">Expenses</p><ExpenseTrendSeriesChart points={snapshot.expenses.trendSeries} currency={baseCurrency} numberFormat={numberFormat} /></div></div>
                <p className="mt-2 rounded-lg border border-dashed border-line px-3 py-2 text-[10px] text-ink-muted">Projection unavailable. This view shows recorded transaction history only; no forecast is inferred.</p>
              </Card>

              {/* Daily Spending Heatmap */}
              <Card className="rounded-2xl border-white/5 bg-[#1a2027] p-4 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                <div className="mb-3 flex items-center justify-between gap-3"><div><span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Daily Spending Heatmap</span><h2 className="text-sm font-semibold text-ink">{monthTitle}</h2></div><div className="flex items-center gap-1"><button type="button" onClick={() => moveHeatmapMonth(-1)} aria-label="Previous heatmap month" className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-muted text-ink-muted hover:text-brand-primary"><ChevronLeft className="h-4 w-4" /></button><button type="button" onClick={() => moveHeatmapMonth(1)} aria-label="Next heatmap month" className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-muted text-ink-muted hover:text-brand-primary"><ChevronRight className="h-4 w-4" /></button></div></div>
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <span key={day} className="py-1 text-[9px] font-semibold uppercase text-ink-muted">{day}</span>)}
                  {calendarCells.map((cell, index) => {
                    if (!cell) return <span key={`blank-${index}`} />;
                    const point = heatmapByDate.get(cell.date);
                    const inRange = heatmapDateInRange(cell.date);
                    const intensity = point && maxDailySpending > 0 ? Math.max(0.12, point.amount / maxDailySpending) : 0;
                    const selected = selectedHeatmapDate === cell.date;
                    const isToday = cell.date === todayDate;
                    const ariaLabel = !inRange ? `${cell.date}, outside active date range` : privacyModeEnabled ? `${cell.date}, financial details hidden` : `${cell.date}, spending ${formatCurrency(point?.amount ?? 0, baseCurrency)}`;
                    return <button key={cell.date} type="button" disabled={!inRange} aria-pressed={selected} aria-label={ariaLabel} onClick={() => setSelectedHeatmapDate(cell.date)} className={cn('flex aspect-square min-h-11 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg border px-0.5 text-[11px] font-semibold leading-none transition-all disabled:cursor-not-allowed disabled:opacity-30 sm:min-h-12', selected ? 'border-brand-primary text-brand-primary ring-1 ring-brand-primary/40' : isToday ? 'border-[#7bd0ff] text-ink ring-1 ring-[#7bd0ff]/50' : 'border-white/5 text-ink-muted hover:border-brand-primary/40 hover:text-ink')} style={{ backgroundColor: privacyModeEnabled ? '#1a2027' : point ? `rgba(78,222,163,${0.12 + intensity * 0.62})` : 'rgba(255,255,255,0.025)' }}><span>{cell.day}</span>{point && !privacyModeEnabled ? <span className="max-w-full truncate text-[8px] font-medium tabular-nums sm:text-[9px]">{formatCompactSpending(point.amount)}</span> : null}</button>;
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted/50 px-3 py-2.5"><div><p className="text-[10px] text-ink-muted">{selectedHeatmapDate ? formatDisplayDate(selectedHeatmapDate, dateFormat) : 'Select a day'}</p><p className="text-xs font-semibold text-ink">{selectedHeatmapDate ? !heatmapDateInRange(selectedHeatmapDate) ? 'Outside active date range' : selectedHeatmapPoint ? `${selectedHeatmapPoint.transactionCount} expense(s)` : 'No recorded expenses' : 'Daily spending details'}</p></div><strong className="text-sm font-bold tabular-nums text-brand-primary">{privacyModeEnabled ? '••••••' : selectedHeatmapDate && heatmapDateInRange(selectedHeatmapDate) ? formatCurrency(selectedHeatmapPoint?.amount ?? 0, baseCurrency) : '—'}</strong></div>
                {selectedHeatmapDate && heatmapDateInRange(selectedHeatmapDate) && selectedDayTransactions.length > 0 ? <div className="mt-2 max-h-52 space-y-1.5 overflow-y-auto">{selectedDayTransactions.map((tx) => <div key={tx.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted/35 px-3 py-2"><div className="min-w-0"><p className="truncate text-[11px] font-medium text-ink">{tx.merchant || tx.description}</p><p className="truncate text-[9px] text-ink-muted">{tx.merchant ? `${tx.description} · ` : ''}{tx.accountName}</p></div><span className="shrink-0 text-[10px] font-semibold tabular-nums text-ink">{privacyModeEnabled ? '••••••' : formatCurrency(tx.convertedAmount, baseCurrency)}</span></div>)}</div> : null}
                <div className="mt-3 flex items-center justify-end gap-1.5 text-[9px] text-ink-muted"><span>Low</span>{[0.12, 0.28, 0.46, 0.64, 0.78].map((opacity) => <span key={opacity} className="h-3 w-3 rounded-sm" style={{ backgroundColor: privacyModeEnabled ? '#1a2027' : `rgba(78,222,163,${opacity})` }} />)}<span>High</span></div>
              </Card>

              {/* Budget allocation & recurring merchants */}
              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="rounded-2xl border-white/5 bg-[#1a2027] p-4 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                  <div className="mb-3 flex items-center justify-between"><div><span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Budget Allocation Analysis</span><h2 className="text-sm font-semibold text-ink">40 / 30 / 30 Rule</h2></div><span className="rounded-full bg-[#ffb95f]/15 px-2 py-1 text-[9px] font-bold text-[#ffb95f]">Target allocation</span></div>
                  <div className="space-y-3">{(allocationRows?.rows ?? []).map((item) => <div key={item.label}><div className="mb-1 flex items-center justify-between gap-2 text-[11px]"><span className="font-semibold text-ink">{item.label}</span><span className="text-right text-ink-muted">Target {item.target}% · {item.actual === null ? 'Actual unavailable' : `Actual ${formatPrivacySensitiveText(formatSensitiveNumber(item.actual, 1))}%`}</span></div><div className="relative h-2 overflow-hidden rounded-full bg-surface-muted"><div className="absolute inset-y-0 left-0 rounded-full bg-white/15" style={{ width: `${item.target}%` }} /><div className="relative h-full rounded-full transition-all" style={{ width: privacyModeEnabled || item.actual === null ? '0%' : `${Math.max(0, Math.min(100, item.actual))}%`, backgroundColor: item.color }} /></div><p className="mt-1 text-[10px] text-ink-muted">{privacyModeEnabled ? '••••••' : formatCurrency(item.amount, snapshot.overview.currency, numberFormat)}</p></div>)}</div>
                  {allocationRows?.unclassified ? <p className="mt-3 rounded-lg border border-status-warning/20 bg-status-warning/5 px-3 py-2 text-[10px] leading-relaxed text-status-warning">Unclassified expenses: {privacyModeEnabled ? '••••••' : formatCurrency(allocationRows.unclassified, snapshot.overview.currency, numberFormat)}. Rename categories in Profile &amp; Settings to match Needs or Wants groups.</p> : null}
                  <p className="mt-3 text-[10px] leading-relaxed text-ink-muted">Actuals use the selected period. Investment includes recorded contributions only; internal transfers and buys are not counted as new contributions.</p>
                </Card>
                <Card className="rounded-2xl border-white/5 bg-[#1a2027] p-4 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                  <div className="mb-3"><span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Top Merchants</span><h2 className="text-sm font-semibold text-ink">Recurring spend descriptions</h2><p className="mt-1 text-[10px] text-ink-muted">Deterministic recurring candidates from local expense records.</p></div>
                  {snapshot.spendingBehavior.recurringCandidates.length > 0 ? <div className="divide-y divide-white/5 rounded-xl border border-white/5 bg-surface/40">{snapshot.spendingBehavior.recurringCandidates.slice(0, 4).map((candidate, index) => <div key={`${candidate.merchantOrDescription}-${candidate.categoryName}`} className="flex items-center justify-between gap-3 px-3 py-2.5"><div className="flex min-w-0 items-center gap-2.5"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7bd0ff]/10 text-xs font-bold text-[#7bd0ff]">{index + 1}</span><div className="min-w-0"><p className="truncate text-xs font-semibold text-ink">{candidate.merchantOrDescription}</p><p className="truncate text-[10px] text-ink-muted">{candidate.categoryName} · {candidate.occurrences} occurrences</p></div></div><span className="shrink-0 text-xs font-bold tabular-nums text-ink">{formatCurrency(candidate.totalAmount, candidate.currency)}</span></div>)}</div> : <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-xs text-ink-muted">Not enough recurring expense history to identify merchant or description patterns.</div>}
                </Card>
              </div>

              {/* Insight & Optimization */}
              <Card className="rounded-2xl border-white/5 bg-[#161c23] p-4 shadow-lg">
                <div className="mb-3 flex items-center justify-between gap-2"><div className="flex items-center gap-2"><Lightbulb className="h-5 w-5 text-brand-primary" /><h2 className="text-sm font-bold text-ink">Insight &amp; Optimization</h2></div><span className="text-[10px] text-ink-muted">Deterministic · local only</span></div>
                {snapshot.insights.length > 0 ? <div className="grid gap-3 md:grid-cols-2">{snapshot.insights.slice(0, 4).map((insight) => <div key={insight.id} className={cn('rounded-2xl border p-3.5', insight.tone === 'warning' ? 'border-[#ffb95f]/20 bg-[#ffb95f]/5' : insight.tone === 'positive' ? 'border-brand-primary/20 bg-brand-primary/5' : 'border-white/5 bg-surface-muted/40')}><div className="flex items-start gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-brand-primary"><Info className="h-4 w-4" /></span><div><h3 className="text-xs font-bold text-ink">{formatPrivacySensitiveText(insight.title)}</h3><p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{formatPrivacySensitiveText(insight.description)}</p></div></div></div>)}</div> : <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-xs text-ink-muted">More verified local records are needed to generate financial insights.</div>}
              </Card>

              {/* Twelve-month Net Worth Growth */}
              <Card className="rounded-2xl border-white/5 bg-[#1a2027] p-4 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                <div className="mb-2 flex items-start justify-between gap-3"><div><span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">12-month history</span><h2 className="text-sm font-semibold text-ink">Net Worth Growth</h2></div><div className="text-right"><strong className="text-sm font-bold text-brand-primary">{annualSnapshot ? formatCurrency(annualSnapshot.netWorth.currentNetWorth, baseCurrency) : '—'}</strong><p className="text-[10px] font-semibold text-ink-muted">{annualSnapshot?.netWorth.periodGrowthPct === null || annualSnapshot?.netWorth.periodGrowthPct === undefined ? 'Change unavailable' : `${formatPrivacySensitiveText(formatSensitiveSignedNumber(annualSnapshot.netWorth.periodGrowthPct, 1))}% over available checkpoints`}</p></div></div>
                {annualLoading || !annualSnapshot ? <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-line px-5 text-center text-xs text-ink-muted">{annualLoading ? 'Loading available valuation history…' : 'Unable to load net-worth history.'}</div> : <NetWorthAnalyticsTrendChart trend={annualSnapshot.netWorth.trend} numberFormat={numberFormat} dateFormat={dateFormat} />}
              </Card>

              <details className="group rounded-2xl border border-white/5 bg-[#111820]/80 shadow-lg">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-xs font-semibold text-ink marker:hidden">
                  <span>Full Analytics Report &amp; Existing Breakdowns</span><ChevronDown className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-5 border-t border-white/5 p-3 sm:p-4">
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-line pb-3">
                {SECTION_TABS.map((tab) => (
                  <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={cn('min-h-10 shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent', activeTab === tab.id ? 'bg-brand-primary text-brand-primary-foreground shadow-sm' : 'text-ink-muted hover:bg-surface-muted hover:text-ink')}>
                    {tab.label}
                  </button>
                ))}
              </div>
              {/* Multi-Currency Notice */}
              {snapshot.excludedCurrencies.length > 0 ? (
                <Card className="border-status-warning/30 bg-status-warning/10 p-4 text-xs text-ink">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />
                      <div>
                        <p className="font-semibold">
                          Excluded Currencies Without Manual FX Rate:{' '}
                          {snapshot.excludedCurrencies.join(', ')}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Amounts in currencies lacking a manual exchange rate to {baseCurrency}{' '}
                          are excluded rather than converted with guessed rates.
                        </p>
                      </div>
                    </div>
                    <Link
                      href="/investments"
                      className="inline-flex items-center gap-1 font-medium text-brand-primary hover:underline"
                    >
                      Add Manual FX Rate <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </Card>
              ) : null}

              {/* 1. Financial Overview Strip */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Card className="border-status-success/20 bg-gradient-to-br from-status-success/5 to-transparent p-4">
                  <p className="text-xs font-medium text-ink-muted">Period Income</p>
                  <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-status-success">
                    {formatCurrency(snapshot.overview.totalIncome, baseCurrency, numberFormat)}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Avg/mo:{' '}
                    {formatCurrency(snapshot.income.averageMonthlyIncome, baseCurrency, numberFormat)}
                  </p>
                </Card>

                <Card className="border-status-danger/20 bg-gradient-to-br from-status-danger/5 to-transparent p-4">
                  <p className="text-xs font-medium text-ink-muted">Period Expenses</p>
                  <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-ink">
                    {formatCurrency(snapshot.overview.totalExpenses, baseCurrency, numberFormat)}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Avg/mo:{' '}
                    {formatCurrency(
                      snapshot.expenses.averageMonthlyExpenses,
                      baseCurrency,
                      numberFormat
                    )}
                  </p>
                </Card>

                <Card className="border-brand-primary/20 bg-gradient-to-br from-brand-primary/5 to-transparent p-4">
                  <p className="text-xs font-medium text-ink-muted">Net Savings &amp; Rate</p>
                  <p
                    className={cn(
                      'mt-1.5 font-mono text-xl font-bold tabular-nums',
                      snapshot.overview.netSavings < 0 ? 'text-status-danger' : 'text-status-success'
                    )}
                  >
                    {formatCurrency(snapshot.overview.netSavings, baseCurrency, numberFormat)}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Savings rate:{' '}
                    {snapshot.overview.savingsRatePct !== null
                      ? `${formatSensitiveNumber(snapshot.overview.savingsRatePct, 1)}%`
                      : 'Unavailable (0 income)'}
                  </p>
                </Card>

                <Card className="border-brand-secondary/20 bg-gradient-to-br from-brand-secondary/5 to-transparent p-4">
                  <p className="text-xs font-medium text-ink-muted">Filtered Portfolio</p>
                  <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-ink">
                    {formatCurrency(snapshot.overview.investmentValue, baseCurrency, numberFormat)}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Unrealized P/L:{' '}
                    {formatCurrency(snapshot.investments.unrealizedPnl, baseCurrency, numberFormat)}
                  </p>
                </Card>

                <Card className="border-brand-accent/20 bg-gradient-to-br from-brand-accent/5 to-transparent p-4">
                  <p className="text-xs font-medium text-ink-muted">Consolidated Net Worth</p>
                  <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-ink">
                    {formatCurrency(snapshot.overview.netWorth, baseCurrency, numberFormat)}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {snapshot.netWorth.cashSharePct !== null
                      ? `${formatSensitiveNumber(snapshot.netWorth.cashSharePct, 0)}% Cash · ${
                          formatSensitiveNumber(snapshot.netWorth.investmentSharePct ?? 0, 0)
                        }% Inv`
                      : 'Assets only'}
                  </p>
                </Card>
              </div>

              {/* 2. Income & Expense Analysis */}
              {showSection('cashflow') ? (
                <div className="space-y-6">
                  {/* Income Section */}
                  <Card className="p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-status-success" />
                        <h2 className="text-base font-semibold text-ink">Income Analysis</h2>
                      </div>
                      <span className="text-xs text-ink-muted">
                        Strictly posted income transactions · Excludes internal transfers
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Total Income</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(snapshot.income.totalIncome, baseCurrency, numberFormat)}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          {snapshot.income.transactionCount} income record(s)
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Average Monthly Income</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(
                            snapshot.income.averageMonthlyIncome,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Across {snapshot.income.monthCount} month(s)
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Period Growth vs. Prior</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {snapshot.income.incomeChangePct !== null
                            ? `${formatSensitiveSignedNumber(snapshot.income.incomeChangePct, 1)}%`
                            : '—'}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          {snapshot.income.incomeChangeAbs !== null
                            ? `${snapshot.income.incomeChangeAbs >= 0 ? '+' : ''}${formatCurrency(
                                snapshot.income.incomeChangeAbs,
                                baseCurrency,
                                numberFormat
                              )}`
                            : 'No prior baseline'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Largest Income Entry</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {snapshot.income.largestTransaction
                            ? formatCurrency(
                                snapshot.income.largestTransaction.convertedAmount,
                                baseCurrency,
                                numberFormat
                              )
                            : '—'}
                        </p>
                        <p className="mt-0.5 truncate text-ink-muted">
                          {snapshot.income.largestTransaction
                            ? `${snapshot.income.largestTransaction.description} · ${formatDisplayDate(
                                snapshot.income.largestTransaction.date,
                                dateFormat
                              )}`
                            : 'None recorded'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
                      <div className="lg:col-span-2">
                        <IncomeTrendChart
                          points={snapshot.income.trendSeries}
                          currency={baseCurrency}
                          numberFormat={numberFormat}
                        />
                      </div>
                      <div className="space-y-4 text-xs">
                        <div>
                          <p className="font-semibold text-ink">Income by Category</p>
                          {snapshot.income.byCategory.length === 0 ? (
                            <p className="mt-1 text-ink-muted">No category data.</p>
                          ) : (
                            <ul className="mt-2 space-y-1.5">
                              {snapshot.income.byCategory.slice(0, 5).map((c) => (
                                <li
                                  key={c.categoryId}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="truncate text-ink">{c.categoryName}</span>
                                  <span className="font-mono tabular-nums text-ink-muted">
                                    {formatCurrency(c.amount, baseCurrency, numberFormat)} (
                                    {formatSensitiveNumber(c.percentageOfTotal, 0)}%)
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="border-t border-line pt-3">
                          <p className="font-semibold text-ink">Income by Account</p>
                          {snapshot.income.byAccount.length === 0 ? (
                            <p className="mt-1 text-ink-muted">No account data.</p>
                          ) : (
                            <ul className="mt-2 space-y-1.5">
                              {snapshot.income.byAccount.slice(0, 5).map((a) => (
                                <li
                                  key={a.accountId}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="truncate text-ink">{a.accountName}</span>
                                  <span className="font-mono tabular-nums text-ink-muted">
                                    {formatCurrency(a.amount, baseCurrency, numberFormat)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>

                  {/* Expense Analysis Section */}
                  <Card className="p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <TrendingDown className="h-4 w-4 text-status-danger" />
                          <h2 className="text-base font-semibold text-ink">Expense Analysis</h2>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Click any category slice or row to inspect matching expenses in
                          Transactions.
                        </p>
                      </div>

                      <div className="inline-flex rounded-lg border border-line bg-surface-muted p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setExpenseChartMode('monthly')}
                          className={cn(
                            'rounded-md px-3 py-1 font-medium',
                            expenseChartMode === 'monthly'
                              ? 'bg-surface text-ink shadow-xs'
                              : 'text-ink-muted hover:text-ink'
                          )}
                        >
                          Monthly Trend
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpenseChartMode('daily')}
                          className={cn(
                            'rounded-md px-3 py-1 font-medium',
                            expenseChartMode === 'daily'
                              ? 'bg-surface text-ink shadow-xs'
                              : 'text-ink-muted hover:text-ink'
                          )}
                        >
                          Daily Spending
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          Category Breakdown (Donut)
                        </h3>
                        <ExpenseCategoryDonutChart
                          items={snapshot.expenses.byCategory}
                          currency={baseCurrency}
                          numberFormat={numberFormat}
                          onSelectCategory={navigateToExpenseCategory}
                        />
                      </div>
                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          {expenseChartMode === 'monthly'
                            ? 'Monthly Expense Trend'
                            : 'Daily Spending Pattern'}
                        </h3>
                        <ExpenseTrendSeriesChart
                          points={
                            expenseChartMode === 'monthly'
                              ? snapshot.expenses.monthlySeries
                              : snapshot.expenses.dailySeries
                          }
                          currency={baseCurrency}
                          numberFormat={numberFormat}
                        />
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          Top Expense Categories Comparison
                        </h3>
                        <ExpenseCategoryHorizontalChart
                          items={snapshot.expenses.byCategory}
                          currency={baseCurrency}
                          numberFormat={numberFormat}
                        />
                      </div>

                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          Category Details &amp; Prior Comparison
                        </h3>
                        {snapshot.expenses.byCategory.length === 0 ? (
                          <p className="text-xs text-ink-muted">No expenses in period.</p>
                        ) : (
                          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                            {snapshot.expenses.byCategory.map((cat) => (
                              <button
                                key={cat.categoryId}
                                type="button"
                                onClick={() => navigateToExpenseCategory(cat.categoryId)}
                                className="flex w-full items-center justify-between rounded-lg border border-line bg-surface-muted/40 px-3 py-2 text-left text-xs transition-colors hover:bg-surface-muted"
                              >
                                <div>
                                  <p className="font-semibold text-ink">{cat.categoryName}</p>
                                  <p className="text-[11px] text-ink-muted">
                                    {cat.transactionCount} tx · {formatSensitiveNumber(cat.percentageOfTotal, 1)}%
                                    {cat.percentageChange !== null
                                      ? ` · ${formatSensitiveSignedNumber(cat.percentageChange, 1)}% vs prior`
                                      : ''}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 font-mono font-semibold text-ink">
                                  <span>{formatCurrency(cat.amount, baseCurrency, numberFormat)}</span>
                                  <ArrowRight className="h-3.5 w-3.5 text-ink-muted" />
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                </div>
              ) : null}

              {/* 3. Spending Behavior & Savings Analysis */}
              {showSection('behavior_savings') ? (
                <div className="space-y-6">
                  {/* Spending Behavior */}
                  <Card className="p-5">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <BarChart3 className="h-4 w-4 text-brand-accent" />
                        <h2 className="text-base font-semibold text-ink">Spending Behavior</h2>
                      </div>
                      <span className="text-xs text-ink-muted">
                        Sample: {snapshot.spendingBehavior.sampleSize.expenseCount} expense(s)
                        across {snapshot.spendingBehavior.sampleSize.activeDayCount} active day(s)
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Average Daily Spending</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(
                            snapshot.spendingBehavior.averageDailySpending,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Over {snapshot.spendingBehavior.sampleSize.spanDays} calendar day(s)
                        </p>
                      </div>

                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Average Transaction Size</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(
                            snapshot.spendingBehavior.averageTransactionSize,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Most frequent:{' '}
                          {snapshot.spendingBehavior.mostFrequentCategory
                            ? `${snapshot.spendingBehavior.mostFrequentCategory.categoryName} (${snapshot.spendingBehavior.mostFrequentCategory.transactionCount}x)`
                            : '—'}
                        </p>
                      </div>

                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Highest Spending Day</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {snapshot.spendingBehavior.highestSpendingDay
                            ? formatCurrency(
                                snapshot.spendingBehavior.highestSpendingDay.amount,
                                baseCurrency,
                                numberFormat
                              )
                            : '—'}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          {snapshot.spendingBehavior.highestSpendingDay
                            ? formatDisplayDate(
                                snapshot.spendingBehavior.highestSpendingDay.date,
                                dateFormat
                              )
                            : 'No expenses recorded'}
                        </p>
                      </div>

                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Category Concentration</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {snapshot.spendingBehavior.topCategoryConcentrationPct !== null
                            ? `${formatSensitiveNumber(snapshot.spendingBehavior.topCategoryConcentrationPct, 1)}%`
                            : '—'}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Top 3 share:{' '}
                          {snapshot.spendingBehavior.top3CategoryConcentrationPct !== null
                            ? `${formatSensitiveNumber(snapshot.spendingBehavior.top3CategoryConcentrationPct, 1)}%`
                            : '—'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="rounded-lg border border-line bg-surface-muted/30 p-4 text-xs">
                        <p className="font-semibold text-ink">Weekday vs. Weekend Spending</p>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <div>
                            <p className="text-ink-muted">
                              Weekdays ({snapshot.spendingBehavior.weekdayVsWeekend.weekdayCount}{' '}
                              tx)
                            </p>
                            <p className="mt-1 font-mono text-sm font-semibold text-ink">
                              {formatCurrency(
                                snapshot.spendingBehavior.weekdayVsWeekend.weekdayTotal,
                                baseCurrency,
                                numberFormat
                              )}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              {formatSensitiveNumber(snapshot.spendingBehavior.weekdayVsWeekend.weekdaySharePct, 1)}
                              % of spending
                            </p>
                          </div>
                          <div>
                            <p className="text-ink-muted">
                              Weekends ({snapshot.spendingBehavior.weekdayVsWeekend.weekendCount}{' '}
                              tx)
                            </p>
                            <p className="mt-1 font-mono text-sm font-semibold text-ink">
                              {formatCurrency(
                                snapshot.spendingBehavior.weekdayVsWeekend.weekendTotal,
                                baseCurrency,
                                numberFormat
                              )}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              {formatSensitiveNumber(snapshot.spendingBehavior.weekdayVsWeekend.weekendSharePct, 1)}
                              % of spending
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg border border-line bg-surface-muted/30 p-4 text-xs">
                        <p className="font-semibold text-ink">Recurring / Subscription Patterns</p>
                        {snapshot.spendingBehavior.recurringCandidates.length === 0 ? (
                          <p className="mt-2 text-ink-muted">
                            No repeated multi-month recurring expenses detected inside this period.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-1.5">
                            {snapshot.spendingBehavior.recurringCandidates.map((r) => (
                              <li
                                key={r.merchantOrDescription}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="truncate text-ink">
                                  {r.merchantOrDescription}{' '}
                                  <span className="text-ink-muted">
                                    ({r.distinctMonths} mo · {r.categoryName})
                                  </span>
                                </span>
                                <span className="font-mono font-medium text-ink">
                                  ~{formatCurrency(r.averageAmount, r.currency, numberFormat)}/tx
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </Card>

                  {/* Savings Analysis */}
                  <Card className="p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <PiggyBank className="h-4 w-4 text-brand-accent" />
                        <h2 className="text-base font-semibold text-ink">Savings Analysis</h2>
                      </div>
                      {snapshot.savings.incompletePeriodIncluded ? (
                        <span className="text-[11px] text-ink-muted">
                          Includes current in-progress month
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Total Net Savings</p>
                        <p
                          className={cn(
                            'mt-1 font-mono text-base font-bold',
                            snapshot.savings.hasNegativeSavings
                              ? 'text-status-danger'
                              : 'text-status-success'
                          )}
                        >
                          {formatCurrency(snapshot.savings.totalSavings, baseCurrency, numberFormat)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Savings Rate</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {snapshot.savings.savingsRatePct !== null
                            ? `${formatSensitiveNumber(snapshot.savings.savingsRatePct, 1)}%`
                            : 'Unavailable (0 income)'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Expense-to-Income Ratio</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {snapshot.savings.expenseToIncomeRatioPct !== null
                            ? `${formatSensitiveNumber(snapshot.savings.expenseToIncomeRatioPct, 1)}%`
                            : 'Unavailable (0 income)'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Average Monthly Savings</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(
                            snapshot.savings.averageMonthlySavings,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5">
                      <SavingsMonthlyTrendChart
                        points={snapshot.savings.monthlyTrend}
                        currency={baseCurrency}
                        numberFormat={numberFormat}
                      />
                    </div>
                  </Card>
                </div>
              ) : null}

              {/* 4. Investment Analytics & Net Worth Analysis */}
              {showSection('investments_networth') ? (
                <div className="space-y-6">
                  {/* Investment Analytics */}
                  <Card className="p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <Briefcase className="h-4 w-4 text-brand-primary" />
                        <h2 className="text-base font-semibold text-ink">
                          Investment Analytics
                          {snapshot.investments.isFilteredSubset ? ' (Filtered Subset)' : ''}
                        </h2>
                      </div>
                      <Link
                        href="/investments"
                        className="inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline"
                      >
                        Manage Portfolio <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Filtered Investment Value</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(
                            snapshot.investments.totalInvestmentValue,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Holdings:{' '}
                          {formatCurrency(
                            snapshot.investments.holdingsMarketValue,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Remaining Cost Basis</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(
                            snapshot.investments.remainingCostBasis,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Period Net Contrib:{' '}
                          {formatCurrency(
                            snapshot.investments.periodNetContributions,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Unrealized P/L</p>
                        <p
                          className={cn(
                            'mt-1 font-mono text-base font-bold',
                            snapshot.investments.unrealizedPnl >= 0
                              ? 'text-status-success'
                              : 'text-status-danger'
                          )}
                        >
                          {snapshot.investments.unrealizedPnl >= 0 ? '+' : ''}
                          {formatCurrency(
                            snapshot.investments.unrealizedPnl,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          {snapshot.investments.unrealizedPnlPct !== null
                            ? `${formatSensitiveSignedNumber(snapshot.investments.unrealizedPnlPct, 1)}% on cost basis`
                            : 'No cost basis'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Realized P/L &amp; Income</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(
                            snapshot.investments.realizedPnl +
                              snapshot.investments.dividendAndInterestTotal,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Fees: {formatCurrency(snapshot.investments.totalFees, baseCurrency, numberFormat)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          Investment Value &amp; Snapshot History
                        </h3>
                        <InvestmentValueHistoryChart
                          points={snapshot.investments.valueTrend}
                          currency={baseCurrency}
                          numberFormat={numberFormat}
                          dateFormat={dateFormat}
                        />
                      </div>
                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          Contribution &amp; Trading Activity History
                        </h3>
                        <InvestmentActivityHistoryChart
                          points={snapshot.investments.activityTrend}
                          currency={baseCurrency}
                          numberFormat={numberFormat}
                        />
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          Asset Class Performance
                        </h3>
                        {snapshot.investments.byAssetClass.length === 0 ? (
                          <p className="text-xs text-ink-muted">No matching asset classes.</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-xs">
                              <thead>
                                <tr className="border-b border-line text-ink-muted">
                                  <th className="py-2 pr-3 font-medium">Asset Class</th>
                                  <th className="py-2 pr-3 font-medium">Market Value</th>
                                  <th className="py-2 pr-3 font-medium">Weight</th>
                                  <th className="py-2 font-medium">Unrealized P/L</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {snapshot.investments.byAssetClass.map((ac) => (
                                  <tr key={ac.assetClassId}>
                                    <td className="py-2 pr-3 font-medium text-ink">
                                      {ac.assetClassName}
                                    </td>
                                    <td className="py-2 pr-3 font-mono tabular-nums text-ink">
                                      {formatCurrency(ac.marketValue, baseCurrency, numberFormat)}
                                    </td>
                                    <td className="py-2 pr-3 font-mono tabular-nums text-ink-muted">
                                      {formatSensitiveNumber(ac.allocationPct, 1)}%
                                    </td>
                                    <td
                                      className={cn(
                                        'py-2 font-mono tabular-nums',
                                        ac.unrealizedPnl >= 0
                                          ? 'text-status-success'
                                          : 'text-status-danger'
                                      )}
                                    >
                                      {ac.unrealizedPnl >= 0 ? '+' : ''}
                                      {formatCurrency(ac.unrealizedPnl, baseCurrency, numberFormat)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          Platform Performance
                        </h3>
                        {snapshot.investments.byPlatform.length === 0 ? (
                          <p className="text-xs text-ink-muted">No matching platforms.</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-xs">
                              <thead>
                                <tr className="border-b border-line text-ink-muted">
                                  <th className="py-2 pr-3 font-medium">Platform</th>
                                  <th className="py-2 pr-3 font-medium">Total Value</th>
                                  <th className="py-2 pr-3 font-medium">Share</th>
                                  <th className="py-2 font-medium">Total P/L</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {snapshot.investments.byPlatform.map((p) => (
                                  <tr key={p.platformId}>
                                    <td className="py-2 pr-3 font-medium text-ink">
                                      {p.platformName}
                                    </td>
                                    <td className="py-2 pr-3 font-mono tabular-nums text-ink">
                                      {formatCurrency(
                                        p.totalPlatformValue,
                                        baseCurrency,
                                        numberFormat
                                      )}
                                    </td>
                                    <td className="py-2 pr-3 font-mono tabular-nums text-ink-muted">
                                      {formatSensitiveNumber(p.allocationPct, 1)}%
                                    </td>
                                    <td
                                      className={cn(
                                        'py-2 font-mono tabular-nums',
                                        p.totalPnl >= 0
                                          ? 'text-status-success'
                                          : 'text-status-danger'
                                      )}
                                    >
                                      {p.totalPnl >= 0 ? '+' : ''}
                                      {formatCurrency(p.totalPnl, baseCurrency, numberFormat)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="mt-4 flex items-start gap-1.5 text-[11px] text-ink-muted">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {snapshot.investments.returnMethodologyNote}
                    </p>
                  </Card>

                  {/* Net Worth Analysis */}
                  <Card className="p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <Landmark className="h-4 w-4 text-brand-primary" />
                        <h2 className="text-base font-semibold text-ink">Net Worth Analysis</h2>
                      </div>
                      <span className="text-xs text-ink-muted">
                        Assets only (Liabilities module not yet active)
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Consolidated Net Worth</p>
                        <p className="mt-1 font-mono text-base font-bold text-ink">
                          {formatCurrency(
                            snapshot.netWorth.currentNetWorth,
                            baseCurrency,
                            numberFormat
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Cash vs. Investment Composition</p>
                        <p className="mt-1 font-mono text-sm font-semibold text-ink">
                          {formatCurrency(
                            snapshot.netWorth.availableCash,
                            baseCurrency,
                            numberFormat
                          )}{' '}
                          Cash ·{' '}
                          {formatCurrency(
                            snapshot.netWorth.investmentValue,
                            baseCurrency,
                            numberFormat
                          )}{' '}
                          Inv
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
                        <p className="text-ink-muted">Period Net Worth Change</p>
                        <p
                          className={cn(
                            'mt-1 font-mono text-base font-bold',
                            (snapshot.netWorth.periodGrowthAbs ?? 0) >= 0
                              ? 'text-status-success'
                              : 'text-status-danger'
                          )}
                        >
                          {snapshot.netWorth.periodGrowthAbs !== null
                            ? `${snapshot.netWorth.periodGrowthAbs >= 0 ? '+' : ''}${formatCurrency(
                                snapshot.netWorth.periodGrowthAbs,
                                baseCurrency,
                                numberFormat
                              )}`
                            : 'Insufficient checkpoints'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
                      <div className="lg:col-span-2">
                        <NetWorthAnalyticsTrendChart
                          trend={snapshot.netWorth.trend}
                          numberFormat={numberFormat}
                          dateFormat={dateFormat}
                        />
                      </div>
                      <div>
                        <h3 className="mb-2 text-xs font-semibold text-ink">Asset Breakdown</h3>
                        {snapshot.netWorth.assetBreakdown.length === 0 ? (
                          <p className="text-xs text-ink-muted">No asset balances recorded.</p>
                        ) : (
                          <div className="space-y-2 text-xs">
                            {snapshot.netWorth.assetBreakdown.map((item) => (
                              <div
                                key={item.id}
                                className="rounded-lg border border-line bg-surface-muted/40 p-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-ink">{item.name}</span>
                                  <span className="font-mono font-semibold text-ink">
                                    {formatCurrency(item.value, baseCurrency, numberFormat)}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-ink-muted">
                                  {formatSensitiveNumber(item.percentage, 1)}% · {item.detail}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                </div>
              ) : null}

              {/* 5. Financial Health Indicators & Automated Insights */}
              {showSection('health_insights') ? (
                <div className="space-y-6">
                  <Card className="p-5">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-brand-accent" />
                      <h2 className="text-base font-semibold text-ink">
                        Financial Health Indicators
                      </h2>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Each indicator exposes its exact mathematical formula and reporting window
                      computed directly from your local ledger.
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {snapshot.healthIndicators.map((ind) => {
                        const meta = healthStatusStyles(ind.status);
                        return (
                          <div
                            key={ind.id}
                            className="flex flex-col justify-between rounded-xl border border-line bg-surface-muted/30 p-4 text-xs"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-ink">{ind.label}</span>
                                <span
                                  className={cn(
                                    'rounded-md border px-2 py-0.5 text-[11px] font-medium',
                                    meta.badge
                                  )}
                                >
                                  {meta.label}
                                </span>
                              </div>
                              <p className="mt-2 font-mono text-lg font-bold text-ink">
                                {formatPrivacySensitiveText(ind.formattedValue)}
                              </p>
                              <p className="mt-1 text-ink-muted">
                                {formatPrivacySensitiveText(ind.dataSummary)}
                              </p>
                            </div>
                            <div className="mt-3 border-t border-line pt-2 text-[11px] text-ink-muted">
                              <p>Formula: {ind.formula}</p>
                              <p>Period: {ind.reportingPeriod}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card>

                  <Card className="p-5">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="h-4 w-4 text-status-warning" />
                      <h2 className="text-base font-semibold text-ink">
                        Local Financial Insights
                      </h2>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Deterministic observations derived strictly from verified local records. No
                      speculative investment advice or external AI processing.
                    </p>

                    {snapshot.insights.length === 0 ? (
                      <div className="mt-4 rounded-lg border border-dashed border-line bg-surface-muted/40 p-4 text-xs text-ink-muted">
                        Insufficient data in the active filter window to produce verified pattern
                        observations yet.
                      </div>
                    ) : (
                      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                        {snapshot.insights.map((ins) => (
                          <div
                            key={ins.id}
                            className={cn(
                              'rounded-lg border p-3.5 text-xs',
                              ins.tone === 'warning'
                                ? 'border-status-warning/30 bg-status-warning/10'
                                : ins.tone === 'positive'
                                  ? 'border-status-success/30 bg-status-success/10'
                                  : 'border-line bg-surface-muted/40'
                            )}
                          >
                            <div className="flex items-start gap-2">
                              {ins.tone === 'positive' ? (
                                <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
                              ) : ins.tone === 'warning' ? (
                                <ArrowDownRight className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />
                              ) : (
                                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
                              )}
                              <div>
                                <p className="font-semibold text-ink">
                                  {formatPrivacySensitiveText(ins.title)}
                                </p>
                                <p className="mt-1 leading-relaxed text-ink-muted">
                                  {formatPrivacySensitiveText(ins.description)}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              ) : null}
                </div>
              </details>
            </>
          )}
        </div>
          </div>
        </div>
      </PageContainer>
    </AppLayout>
  );
}

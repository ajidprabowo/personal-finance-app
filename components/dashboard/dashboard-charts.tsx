'use client';

import React from 'react';
import { EyeOff } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ResponsiveChartContainer as ResponsiveContainer } from '@/components/charts/responsive-chart-container';
import { formatCurrency } from '@/lib/currency';
import { formatDisplayDate } from '@/lib/dates';
import {
  formatCompactFinancialAxis,
  formatSensitiveNumber,
  formatSensitiveSignedNumber,
} from '@/lib/privacy-mode';
import { cn } from '@/lib/utils';
import type {
  DashboardAssetAllocationItem,
  ExpenseBreakdownItem,
  IncomeVsExpensePoint,
  NetWorthTrendPoint,
} from '@/services/dashboard-chart.service';
import type { DateFormatPreference, NumberFormatPreference } from '@/types/entities';

const ALLOCATION_COLORS = [
  'var(--color-primary)',
  'var(--color-accent)',
  'var(--color-secondary)',
  'var(--color-warning)',
  'var(--color-success)',
  '#a78bfa',
  '#f472b6',
];

export type NetWorthSeriesKey = 'netWorth' | 'availableCash' | 'investmentValue';

function formatIdrAxis(value: number): string {
  const absValue = Math.abs(value);
  const formatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  if (absValue >= 1_000_000_000) return `Rp${formatter.format(value / 1_000_000_000)} M`;
  if (absValue >= 1_000_000) return `Rp${formatter.format(value / 1_000_000)} jt`;
  return `Rp${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value)}`;
}

function getNetWorthAxis(values: number[]) {
  const finiteValues = values.filter(Number.isFinite);
  const dataMin = Math.min(0, ...finiteValues);
  const dataMax = Math.max(0, ...finiteValues);
  const range = dataMax - dataMin;
  if (range === 0) return { domain: [0, 1], ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] };
  const roughStep = range / 5;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = factor * magnitude;
  const min = Math.floor(dataMin / step) * step;
  const max = Math.ceil(dataMax / step) * step || step;
  const ticks: number[] = [];
  for (let tick = min; tick <= max + step * 0.001 && ticks.length < 8; tick += step) ticks.push(tick);
  return { domain: [min, max], ticks };
}

function PrivacyChartPlaceholder({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn('flex w-full items-center justify-center rounded-xl border border-dashed border-line bg-surface-muted/40 px-5 text-center', compact ? 'h-24' : 'h-60 sm:h-64')}>
      <div>
        {!compact ? <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-brand-accent/20 bg-brand-accent/10 text-brand-accent">
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        </span> : null}
        <p className={cn('text-xs font-semibold text-ink', !compact && 'mt-3')}>Chart values are hidden</p>
        {!compact ? <p className="mt-1 text-[11px] text-ink-muted">Turn off Privacy Mode to view this visualization.</p> : null}
      </div>
    </div>
  );
}

const SERIES_META: Record<
  NetWorthSeriesKey,
  { label: string; stroke: string; fill: string }
> = {
  netWorth: { label: 'Net Worth', stroke: 'var(--color-primary)', fill: 'var(--color-primary)' },
  availableCash: { label: 'Available Cash', stroke: 'var(--color-accent)', fill: 'var(--color-accent)' },
  investmentValue: { label: 'Investments', stroke: 'var(--color-secondary)', fill: 'var(--color-secondary)' },
};

export function NetWorthTrendChart({
  points,
  hasSufficientData,
  insufficientReason,
  seriesKey,
  currency,
  numberFormat,
  dateFormat,
  privacyModeEnabled = false,
  compact = false,
}: {
  points: NetWorthTrendPoint[];
  hasSufficientData: boolean;
  insufficientReason?: string;
  seriesKey: NetWorthSeriesKey;
  currency: string;
  numberFormat: NumberFormatPreference;
  dateFormat: DateFormatPreference;
  privacyModeEnabled?: boolean;
  compact?: boolean;
}) {
  if (!hasSufficientData || points.length < 2) {
    return (
      <div className={cn('flex items-center justify-center rounded-lg border border-dashed border-line bg-surface-muted/40 px-6 text-center text-xs leading-relaxed text-ink-muted', compact ? 'h-24' : 'h-64')}>
        {insufficientReason ||
          'Historical Net Worth trend requires at least two valid dated financial checkpoints.'}
      </div>
    );
  }

  if (privacyModeEnabled) return <PrivacyChartPlaceholder compact={compact} />;

  const meta = SERIES_META[seriesKey];
  const axis = getNetWorthAxis(points.map((point) => point[seriesKey]));

  return (
    <div className={cn('w-full min-w-0', compact ? 'h-24' : 'h-60 sm:h-64')}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 360, height: compact ? 96 : 240 }}>
        <AreaChart
          data={points}
          margin={compact ? { top: 8, right: 8, left: 8, bottom: 4 } : { top: 10, right: 16, left: 12, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
          {!compact ? (
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              axisLine={false}
              tickLine={false}
              tickMargin={8}
              minTickGap={18}
              interval="preserveStartEnd"
            />
          ) : null}
          <YAxis
            domain={axis.domain}
            ticks={axis.ticks}
            tickFormatter={(value: number) => currency.toUpperCase() === 'IDR' ? formatIdrAxis(value) : formatCompactFinancialAxis(value, numberFormat)}
            tick={{ fontSize: compact ? 9 : 11, fill: 'var(--color-text-secondary)' }}
            axisLine={false}
            tickLine={false}
            width={compact ? 68 : 84}
            tickMargin={4}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const point = payload[0]?.payload as NetWorthTrendPoint | undefined;
              if (!point) return null;
              const val = point[seriesKey];
              return (
                <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-sm">
                  <p className="font-semibold text-ink">
                    {formatDisplayDate(point.date, dateFormat)}
                  </p>
                  <p className="mt-1 font-mono font-semibold tabular-nums text-ink">
                    {meta.label}:{' '}{currency.toUpperCase() === 'IDR'
                      ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val)
                      : formatCurrency(val, currency, numberFormat)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    Source:{' '}
                    {point.dataSource === 'snapshot'
                      ? 'Includes saved valuation snapshot'
                      : 'Reconstructed from dated transactions'}
                  </p>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey={seriesKey}
            name={meta.label}
            stroke={meta.stroke}
            strokeWidth={2}
            fill={meta.fill}
            fillOpacity={0.12}
            dot={{ r: 3, strokeWidth: 1.5, fill: 'var(--color-surface)' }}
            activeDot={{ r: 5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function IncomeVsExpenseChart({
  points,
  currency,
  numberFormat,
  privacyModeEnabled = false,
}: {
  points: IncomeVsExpensePoint[];
  currency: string;
  numberFormat: NumberFormatPreference;
  privacyModeEnabled?: boolean;
}) {
  if (points.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-line bg-surface-muted/40 px-6 text-center text-xs leading-relaxed text-ink-muted">
        No actual income or expense transactions recorded in this reporting period. Internal
        transfers and investment funding are excluded automatically.
      </div>
    );
  }

  if (privacyModeEnabled) return <PrivacyChartPlaceholder />;

  return (
    <div className="h-60 w-full min-w-0 sm:h-64">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 360, height: 240 }}>
        <BarChart data={points} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
            axisLine={false}
            tickLine={false}
            tickMargin={8}
            minTickGap={18}
            interval="preserveStartEnd"
          />
          <YAxis
            tickFormatter={(v: number) => formatCompactFinancialAxis(v, numberFormat)}
            tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }}
            axisLine={false}
            tickLine={false}
            width={58}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const point = payload[0]?.payload as IncomeVsExpensePoint | undefined;
              if (!point) return null;
              return (
                <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-sm tabular-nums">
                  <p className="font-semibold text-ink">{point.label}</p>
                  <p className="mt-1 text-status-success">
                    Income: {formatCurrency(point.income, currency, numberFormat)}
                  </p>
                  <p className="mt-0.5 text-status-danger">
                    Expenses: {formatCurrency(point.expenses, currency, numberFormat)}
                  </p>
                  <p className="mt-1 border-t border-line pt-1 font-semibold text-ink">
                    Net Cash Flow: {point.netCashFlow >= 0 ? '+' : ''}
                    {formatCurrency(point.netCashFlow, currency, numberFormat)}
                  </p>
                </div>
              );
            }}
          />
          <Bar dataKey="income" name="Income" fill="var(--color-success)" radius={[5, 5, 0, 0]} maxBarSize={28} />
          <Bar dataKey="expenses" name="Expenses" fill="var(--color-danger)" radius={[5, 5, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AssetAllocationBreakdownChart({
  items,
  currency,
  numberFormat,
  emptyMessage,
  privacyModeEnabled = false,
}: {
  items: DashboardAssetAllocationItem[];
  currency: string;
  numberFormat: NumberFormatPreference;
  emptyMessage: string;
  privacyModeEnabled?: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-line bg-surface-muted/40 px-4 text-center text-xs text-ink-muted">
        {emptyMessage}
      </div>
    );
  }

  if (privacyModeEnabled) return <PrivacyChartPlaceholder />;

  return (
    <div className="grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-12 lg:items-center">
      <div className="h-56 w-full lg:col-span-5">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 360, height: 224 }}>
          <PieChart>
            <Pie
              data={items}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={76}
              paddingAngle={2}
            >
              {items.map((entry, idx) => (
                <Cell key={entry.id} fill={ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: unknown) =>
                formatCurrency(Number(value) || 0, currency, numberFormat)
              }
              contentStyle={{
                backgroundColor: 'var(--color-surface)',
                borderColor: 'var(--color-border)',
                borderRadius: '0.875rem',
                fontSize: '12px',
                color: 'var(--color-text-primary)',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="divide-y divide-line lg:col-span-7">
        {items.map((item, idx) => (
          <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length] }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{item.name}</p>
                {item.detail ? (
                  <p className="truncate text-[11px] text-ink-muted">{item.detail}</p>
                ) : null}
              </div>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="font-semibold text-ink">
                {formatCurrency(item.value, item.currency, numberFormat)}
              </p>
              <p className="font-mono text-[11px] text-ink-muted">
                {formatSensitiveNumber(item.percentage, 1)}%
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExpenseBreakdownChart({
  items,
  currency,
  numberFormat,
  onSelectCategory,
  privacyModeEnabled = false,
}: {
  items: ExpenseBreakdownItem[];
  currency: string;
  numberFormat: NumberFormatPreference;
  onSelectCategory?: (categoryId: string) => void;
  privacyModeEnabled?: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-line bg-surface-muted/40 px-4 text-center text-xs text-ink-muted">
        No expense transactions recorded in the selected reporting period.
      </div>
    );
  }

  if (privacyModeEnabled) return <PrivacyChartPlaceholder />;

  const topForChart = items.slice(0, 7);

  return (
    <div className="min-w-0 space-y-4">
      <div className="h-52 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 360, height: 208 }}>
          <BarChart
            data={topForChart}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
            <XAxis
              type="number"
              tickFormatter={(v: number) => formatCompactFinancialAxis(v, numberFormat)}
              tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="categoryName"
              width={94}
              tick={{ fontSize: 10, fill: 'var(--color-text-primary)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value: unknown) =>
                formatCurrency(Number(value) || 0, currency, numberFormat)
              }
              contentStyle={{
                backgroundColor: 'var(--color-surface)',
                borderColor: 'var(--color-border)',
                borderRadius: '0.875rem',
                fontSize: '12px',
                color: 'var(--color-text-primary)',
              }}
            />
            <Bar dataKey="amount" name="Expenses" fill="var(--color-primary)" radius={[0, 5, 5, 0]} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="divide-y divide-line border-t border-line">
        {items.map((item) => (
          <button
            key={item.categoryId}
            type="button"
            onClick={() => onSelectCategory?.(item.categoryId)}
            className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-xs transition-colors hover:bg-surface-muted/50"
          >
            <div className="min-w-0">
              <p className="truncate font-medium text-ink">{item.categoryName}</p>
              <p className="text-[11px] tabular-nums text-ink-muted">
                {formatSensitiveNumber(item.percentageOfTotal, 1)}% of expenses · {item.transactionCount} tx
                {item.percentageChange !== null ? (
                  <span
                    className={cn(
                      'ml-1.5',
                      item.percentageChange > 0
                        ? 'text-status-danger'
                        : item.percentageChange < 0
                          ? 'text-status-success'
                          : 'text-ink-muted'
                    )}
                  >
                    ({item.percentageChange > 0 ? '+' : ''}
                    {formatSensitiveSignedNumber(item.percentageChange, 1)}% vs prior)
                  </span>
                ) : null}
              </p>
            </div>
            <span className="shrink-0 font-semibold tabular-nums text-ink">
              {formatCurrency(item.amount, item.currency, numberFormat)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  LayoutDashboard,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '@/hooks/use-i18n';
import { APP_CONFIG } from '@/lib/config';
import type { I18nKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const NAV_ICONS: Record<string, LucideIcon> = {
  transaction: ArrowLeftRight,
  investment: TrendingUp,
  dashboard: LayoutDashboard,
  analytics: ChartNoAxesCombined,
  budget: Wallet,
};

const NAV_I18N_KEYS: Record<string, I18nKey> = {
  transaction: 'nav.transaction',
  investment: 'nav.investment',
  dashboard: 'nav.dashboard',
  analytics: 'nav.analytics',
  budget: 'nav.budget',
};

export function BottomNavigation() {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav
      aria-label="Primary Navigation"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] z-30 px-2 sm:bottom-4 sm:px-4"
    >
      <div className="pointer-events-auto mx-auto grid h-[4.25rem] w-full max-w-3xl grid-cols-5 items-center rounded-2xl border border-line/90 bg-surface/95 px-1 shadow-[var(--shadow-float)] backdrop-blur-xl sm:h-[4.5rem] sm:px-3">
        {APP_CONFIG.navigationRoutes.map((item) => {
          const Icon = NAV_ICONS[item.id] ?? LayoutDashboard;
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const isCenterDashboard = item.id === 'dashboard';
          const labelKey = NAV_I18N_KEYS[item.id];
          const label = labelKey ? t(labelKey) : item.label;

          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'group flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/70',
                isActive ? 'text-[#4edea3]' : 'text-ink-muted hover:bg-surface-muted/70 hover:text-ink',
                'min-h-12 min-w-0'
              )}
            >
              {isCenterDashboard ? (
                <span
                  className={cn(
                    'flex h-9 w-12 items-center justify-center rounded-xl transition-all',
                    isActive
                      ? 'bg-[#4edea3] text-[#003824] shadow-[0_0_14px_rgba(78,222,163,0.25)]'
                      : 'border border-line bg-surface-muted text-ink group-hover:border-[#4edea3]/40 group-hover:text-[#4edea3]'
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={2.1} aria-hidden="true" />
                </span>
              ) : (
                <span
                  className={cn(
                    'flex h-8 w-10 items-center justify-center rounded-xl transition-colors',
                    isActive
                      ? 'bg-[#102c31] text-[#4edea3]'
                      : 'text-ink-muted group-hover:text-ink'
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                </span>
              )}

              <span
                className={cn(
                  'max-w-full truncate whitespace-nowrap text-[10px] leading-tight tracking-tight sm:text-[11px]',
                  isCenterDashboard || isActive ? 'font-semibold' : 'font-medium',
                  isActive && !isCenterDashboard ? 'text-[#4edea3]' : ''
                )}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

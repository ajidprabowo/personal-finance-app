'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Landmark, Settings } from 'lucide-react';
import { PrivacyModeToggle } from '@/components/layout/privacy-mode-toggle';
import { ProfileAvatar } from '@/components/ui/profile-avatar';
import { useBootstrap } from '@/hooks/use-bootstrap';
import { useI18n } from '@/hooks/use-i18n';
import { APP_CONFIG } from '@/lib/config';
import { cn } from '@/lib/utils';

const emptySubscribe = () => () => {};

function getTimeGreeting(language: string | undefined, timezone?: string): string {
  let hour = new Date().getHours();
  if (timezone) {
    try {
      const hourStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        hour12: false,
      }).format(new Date());
      const parsed = Number(hourStr);
      if (Number.isFinite(parsed)) hour = parsed;
    } catch {
      // Fallback to browser local hour
    }
  }
  if (language === 'id') {
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  }
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function getFormattedToday(language: string | undefined, timezone?: string): string {
  const locale = language === 'id' ? 'id-ID' : 'en-US';
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date());
  }
}

export function AppHeader() {
  const pathname = usePathname();
  const { preferences } = useBootstrap();
  const { t } = useI18n();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isProfileActive = pathname === '/profile';
  const isReferencePage = pathname === '/transactions' || pathname === '/analytics' || pathname === '/budget' || pathname === '/investments' || pathname === '/profile';

  const greetingText = useMemo(() => {
    if (!isClient) return '\u00A0';
    const base = getTimeGreeting(preferences?.language, preferences?.timezone);
    const firstName = preferences?.profileName?.trim().split(/\s+/)[0];
    return firstName ? `${base}, ${firstName}` : base;
  }, [isClient, preferences?.language, preferences?.profileName, preferences?.timezone]);

  const currentDateText = useMemo(() => {
    if (!isClient) return '\u00A0';
    return getFormattedToday(preferences?.language, preferences?.timezone);
  }, [isClient, preferences?.language, preferences?.timezone]);

  return (
    <header className={cn('sticky top-0 z-40 border-b border-line/80 bg-surface/90 shadow-sm backdrop-blur-xl supports-[backdrop-filter]:bg-surface/80', isReferencePage && 'border-white/5 bg-[#090f16]/85 shadow-[0_4px_20px_rgba(0,0,0,0.35)] pt-[env(safe-area-inset-top)] supports-[backdrop-filter]:bg-[#090f16]/85')}>
      <div className={cn('mx-auto flex min-h-14 w-full max-w-7xl items-center justify-between gap-2.5 px-3 py-2 sm:min-h-16 sm:gap-4 sm:px-6 lg:px-8', isReferencePage && 'min-h-16 max-w-none gap-2.5 px-5 py-0 sm:min-h-16 sm:px-5 lg:px-5')}>
        {/* Left: Configurable application name + minimal mark */}
        <Link
          href="/dashboard"
          className={cn('flex min-w-0 items-center gap-2 rounded-xl py-1 pr-1 transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary sm:gap-2.5 sm:pr-2', isReferencePage && 'gap-2.5 pr-0 sm:pr-0')}
        >
          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-primary to-brand-accent text-brand-primary-foreground shadow-sm', isReferencePage && 'border border-white/10 bg-gradient-to-tr from-[#252a32] to-[#1a2027] text-[#4edea3] shadow-[0_0_14px_rgba(78,222,163,0.2)]')}>
            <Landmark className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
          </div>
          <span className={cn('max-w-[min(45vw,15rem)] truncate font-display text-[13px] font-semibold tracking-tight text-ink sm:max-w-none sm:text-base', isReferencePage && 'max-w-[min(70vw,22rem)] text-[17px] font-bold text-[#dde3ed] sm:text-[17px]')}>
            {APP_CONFIG.appName}
          </span>
        </Link>

        {/* Right: Greeting, subtle date, and Profile & Settings trigger */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className={cn('hidden text-right sm:block', isReferencePage && 'sm:hidden')}>
            <p className="text-xs font-medium text-ink">{greetingText}</p>
            <p className="font-mono text-[11px] text-ink-muted tabular-nums">{currentDateText}</p>
          </div>

          <PrivacyModeToggle reference={isReferencePage} />

          {pathname === '/investments' ? (
            <Link
              href="/profile"
              aria-label="Settings"
              title="Settings"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/5 bg-[#1a2027]/60 text-[#bbcabf] transition-colors hover:bg-[#1a2027] hover:text-[#4edea3]"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}

          <Link
            href="/profile"
            aria-label={t('nav.openProfile')}
            className={cn(
              'flex min-h-11 shrink-0 items-center gap-2 rounded-full border p-1 pr-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/70 sm:gap-2.5 sm:pr-3',
              isReferencePage
                ? 'ml-1 h-9 min-h-9 w-9 justify-center overflow-hidden rounded-xl border-white/10 bg-gradient-to-tr from-surface-muted/90 to-[#252a32] p-0 text-[#4edea3] shadow-sm'
                : isProfileActive
                  ? 'border-brand-accent bg-brand-accent-soft text-ink'
                  : 'border-line bg-surface-muted/70 text-ink hover:bg-surface-muted'
            )}
          >
            <ProfileAvatar
              name={preferences?.profileName}
              avatarUrl={preferences?.profileAvatar}
              size="sm"
            />
            <span className={cn('hidden whitespace-nowrap text-xs font-medium sm:inline', isReferencePage && 'sm:hidden')}>
              {preferences?.profileName?.trim() || t('nav.profile')}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}

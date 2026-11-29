'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Coins,
  Database,
  FolderKanban,
  Info,
  Landmark,
  Layers,
  LayoutGrid,
  Mail,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { PageContainer } from '@/components/layout/page-container';
import { PageHeader } from '@/components/layout/page-header';
import { AccountsManagementSection } from '@/components/profile/accounts-management-section';
import { AppearancePreferencesSection } from '@/components/profile/appearance-preferences-section';
import { AssetClassesManagementSection } from '@/components/profile/asset-classes-management-section';
import { CategoriesManagementSection } from '@/components/profile/categories-management-section';
import { CurrencyFxSection } from '@/components/profile/currency-fx-section';
import { PersonalInfoSection } from '@/components/profile/personal-info-section';
import { PlatformsManagementSection } from '@/components/profile/platforms-management-section';
import { SecurityPrivacySection } from '@/components/profile/security-privacy-section';
import {
  AboutAppSection,
  EmailIntegrationSection,
  StorageBackupSection,
} from '@/components/profile/storage-email-about-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ProfileAvatar } from '@/components/ui/profile-avatar';
import { Select } from '@/components/ui/select';
import { useBootstrap } from '@/hooks/use-bootstrap';
import { useI18n } from '@/hooks/use-i18n';
import { APP_CONFIG } from '@/lib/config';
import type { I18nKey } from '@/lib/i18n';
import styles from '@/components/profile/profile-reference.module.css';

export type SettingsSectionKey =
  | 'all'
  | 'personal'
  | 'security'
  | 'appearance'
  | 'preferences'
  | 'accounts'
  | 'categories'
  | 'platforms'
  | 'assetClasses'
  | 'currencyFx'
  | 'email'
  | 'storage'
  | 'about';

interface NavSectionItem {
  key: Exclude<SettingsSectionKey, 'all'>;
  labelKey: I18nKey;
  anchor: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  groupKey: I18nKey;
  items: NavSectionItem[];
}

const SETTINGS_NAV_GROUPS: NavGroup[] = [
  {
    groupKey: 'settings.group.identity',
    items: [
      { key: 'personal', labelKey: 'settings.section.personal', anchor: 'personal-info', icon: User },
      {
        key: 'security',
        labelKey: 'settings.section.security',
        anchor: 'security-privacy',
        icon: ShieldCheck,
      },
    ],
  },
  {
    groupKey: 'settings.group.regional',
    items: [
      {
        key: 'appearance',
        labelKey: 'settings.section.appearance',
        anchor: 'appearance',
        icon: Palette,
      },
      {
        key: 'preferences',
        labelKey: 'settings.section.preferences',
        anchor: 'preferences',
        icon: SlidersHorizontal,
      },
    ],
  },
  {
    groupKey: 'settings.group.taxonomy',
    items: [
      { key: 'accounts', labelKey: 'settings.section.accounts', anchor: 'accounts', icon: Landmark },
      {
        key: 'categories',
        labelKey: 'settings.section.categories',
        anchor: 'categories',
        icon: FolderKanban,
      },
      {
        key: 'platforms',
        labelKey: 'settings.section.platforms',
        anchor: 'platforms',
        icon: Layers,
      },
      {
        key: 'assetClasses',
        labelKey: 'settings.section.assetClasses',
        anchor: 'asset-classes',
        icon: LayoutGrid,
      },
      {
        key: 'currencyFx',
        labelKey: 'settings.section.currencyFx',
        anchor: 'currency-fx',
        icon: Coins,
      },
    ],
  },
  {
    groupKey: 'settings.group.data',
    items: [
      {
        key: 'email',
        labelKey: 'settings.section.email',
        anchor: 'email-integration',
        icon: Mail,
      },
      {
        key: 'storage',
        labelKey: 'settings.section.storage',
        anchor: 'storage-backup',
        icon: Database,
      },
      { key: 'about', labelKey: 'settings.section.about', anchor: 'about', icon: Info },
    ],
  },
];

const ALL_ITEMS = SETTINGS_NAV_GROUPS.flatMap((g) => g.items);

const URL_CHANGE_EVENT = 'pfa-settings-url-change';

function subscribeUrlLocation(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener('popstate', callback);
  window.addEventListener('hashchange', callback);
  window.addEventListener(URL_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener('hashchange', callback);
    window.removeEventListener(URL_CHANGE_EVENT, callback);
  };
}

function getClientUrlSnapshot(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.search}|${window.location.hash}`;
}

function getServerUrlSnapshot(): string {
  return '';
}

function resolveSectionFromSnapshot(snapshot: string): SettingsSectionKey {
  if (!snapshot) return 'all';
  const [search = '', hashRaw = ''] = snapshot.split('|');
  const params = new URLSearchParams(search);
  const querySection = params.get('section');
  const hash = hashRaw.replace(/^#/, '');

  const matchByKey = ALL_ITEMS.find((item) => item.key === querySection);
  if (matchByKey) return matchByKey.key;

  const matchByAnchor = ALL_ITEMS.find((item) => item.anchor === hash || item.key === hash);
  if (matchByAnchor) return matchByAnchor.key;

  return 'all';
}

export function ProfileSettingsView() {
  const { t } = useI18n();
  const { installation, preferences } = useBootstrap();
  const urlSnapshot = useSyncExternalStore(
    subscribeUrlLocation,
    getClientUrlSnapshot,
    getServerUrlSnapshot
  );
  const activeSection = resolveSectionFromSnapshot(urlSnapshot);

  const handleSelectSection = (nextKey: SettingsSectionKey) => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextKey === 'all') {
        url.searchParams.delete('section');
        url.hash = '';
      } else {
        url.searchParams.set('section', nextKey);
        url.hash = '';
      }
      window.history.replaceState(null, '', url.toString());
      window.dispatchEvent(new Event(URL_CHANGE_EVENT));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const mobileSelectOptions = useMemo(() => [
    { value: 'all', label: 'All Sections' },
    { value: 'personal', label: 'Personal Information' },
    { value: 'security', label: 'Security & Privacy' },
    { value: 'preferences', label: 'Financial & Regional Preferences' },
    { value: 'accounts', label: 'Account Management' },
    { value: 'categories', label: 'Transaction Categories' },
    { value: 'platforms', label: 'Investment Platforms & Asset Classes' },
    { value: 'storage', label: 'Storage & Backup' },
    { value: 'about', label: 'About Application' },
  ], []);

  const showSection = (key: Exclude<SettingsSectionKey, 'all'>): boolean =>
    activeSection === 'all' || activeSection === key;
  const showRegional = activeSection === 'all' || ['appearance', 'preferences', 'currencyFx'].includes(activeSection);
  const showInvestmentSetup = activeSection === 'all' || ['platforms', 'assetClasses'].includes(activeSection);
  const showStorage = activeSection === 'all' || ['email', 'storage'].includes(activeSection);
  const sectionSelectValue = activeSection === 'all'
    ? 'all'
    : ['appearance', 'preferences', 'currencyFx'].includes(activeSection)
      ? 'preferences'
      : ['platforms', 'assetClasses'].includes(activeSection)
        ? 'platforms'
        : ['email', 'storage'].includes(activeSection)
          ? 'storage'
          : activeSection;

  return (
    <AppLayout>
      <PageContainer maxWidth="wide" className={styles.profilePage}>
        <PageHeader
          title={t('page.profile.title')}
          description={t('page.profile.description')}
          action={
            <Link href="/dashboard">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('nav.backToDashboard')}</span>
              </Button>
            </Link>
          }
        />

        {activeSection === 'all' ? (
          <Card className="mb-6 overflow-hidden border-brand-primary/20 bg-gradient-to-br from-brand-primary/10 via-surface to-brand-accent/5 p-5 sm:p-6">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <ProfileAvatar
                  name={preferences?.profileName}
                  avatarUrl={preferences?.profileAvatar}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Local profile</p>
                  <h2 className="mt-1 truncate text-xl font-semibold tracking-tight text-ink">
                    {preferences?.profileName?.trim() || 'Your personal workspace'}
                  </h2>
                  <p className="mt-1 truncate text-sm text-ink-muted">
                    {preferences?.profileEmail?.trim() || 'Personal finance data stays in this browser profile.'}
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[360px]">
                <div className="rounded-xl border border-line/80 bg-surface/70 px-3.5 py-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Device workspace</p>
                  <p className="mt-1 truncate font-mono text-xs font-semibold text-ink">
                    {installation?.installationId ?? 'Initializing local workspace'}
                  </p>
                </div>
                <div className="rounded-xl border border-line/80 bg-surface/70 px-3.5 py-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Preferences</p>
                  <p className="mt-1 text-xs font-semibold text-ink">
                    {preferences?.baseCurrency ?? APP_CONFIG.defaultCurrency}{' '}
                    <span className="text-ink-muted">·</span>{' '}
                    {(preferences?.language ?? APP_CONFIG.defaultLanguage) === 'id'
                      ? 'Bahasa Indonesia'
                      : 'English'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => handleSelectSection('personal')}>
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  Profile
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleSelectSection('security')}>
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Privacy
                </Button>
                <Button size="sm" onClick={() => handleSelectSection('preferences')}>
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Settings
                </Button>
              </div>
            </div>
          </Card>
        ) : null}

        {/* Reference section jump selector */}
        <div className={styles.sectionSelector}>
          <Select
            aria-label="Navigate settings sections"
            value={sectionSelectValue}
            onChange={(e) => handleSelectSection(e.target.value as SettingsSectionKey)}
            options={mobileSelectOptions}
          />
        </div>

        <div className={styles.profileSections}>
          {showSection('personal') ? <div id="section-personal" className={styles.profileGroup}><GroupTitle number="01" title="Personal Information" /><PersonalInfoSection /></div> : null}
          {showSection('security') ? <div id="section-security" className={styles.profileGroup}><GroupTitle number="02" title="Security & Privacy" /><SecurityPrivacySection /></div> : null}
          {showRegional ? <div id="section-preferences" className={styles.profileGroup}><GroupTitle number="03" title="Financial & Regional Preferences" /><AppearancePreferencesSection mode="both" /><CurrencyFxSection /></div> : null}
          {showSection('accounts') ? <div id="section-accounts" className={styles.profileGroup}><GroupTitle number="04" title="Account Management" /><AccountsManagementSection /></div> : null}
          {showSection('categories') ? <div id="section-categories" className={styles.profileGroup}><GroupTitle number="05" title="Transaction Categories" /><CategoriesManagementSection /></div> : null}
          {showInvestmentSetup ? <div id="section-platforms" className={styles.profileGroup}><GroupTitle number="06" title="Investment Platforms & Asset Classes" /><PlatformsManagementSection /><AssetClassesManagementSection /></div> : null}
          {showStorage ? <div id="section-storage" className={styles.profileGroup}><GroupTitle number="07" title="Storage & Backup" /><EmailIntegrationSection /><StorageBackupSection /></div> : null}
          {showSection('about') ? <div id="section-about" className={styles.profileGroup}><GroupTitle number="08" title="About Application" /><AboutAppSection /></div> : null}
        </div>
      </PageContainer>
    </AppLayout>
  );
}

function GroupTitle({ number, title }: { number: string; title: string }) {
  return <div className={styles.groupTitle}><span>{number}</span><h2>{title}</h2></div>;
}

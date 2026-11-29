'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useBootstrap } from '@/hooks/use-bootstrap';
import { useNotifications } from '@/hooks/use-notifications';

export function PrivacyModeToggle({ dark = false, reference = false }: { dark?: boolean; reference?: boolean }) {
  const { installation, privacyModeEnabled, setPrivacyModeEnabled } = useBootstrap();
  const { notifyError } = useNotifications();
  const label = privacyModeEnabled ? 'Show Values' : 'Hide Values';

  const handleToggle = async () => {
    try {
      await setPrivacyModeEnabled(!privacyModeEnabled);
    } catch (error) {
      notifyError('Privacy setting could not be saved', error);
    }
  };

  const Icon = privacyModeEnabled ? EyeOff : Eye;

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={!installation}
      aria-label={label}
      aria-pressed={privacyModeEnabled}
      title={label}
      className={
        reference
          ? 'inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/5 bg-[#1a2027]/60 text-[#bbcabf] transition-colors hover:bg-[#1a2027] hover:text-[#4edea3] disabled:opacity-50'
          : dark
          ? 'inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50'
          : 'inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface-muted/70 text-ink transition-colors hover:border-brand-primary/40 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/70 disabled:opacity-50'
      }
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Download, RefreshCw, Wifi, WifiOff, X } from 'lucide-react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot() { return navigator.onLine; }
function getOnlineServerSnapshot() { return true; }

function subscribeInstalled(callback: () => void) {
  window.addEventListener('appinstalled', callback);
  const displayMode = window.matchMedia('(display-mode: standalone)');
  displayMode.addEventListener('change', callback);
  return () => {
    window.removeEventListener('appinstalled', callback);
    displayMode.removeEventListener('change', callback);
  };
}

function isStandaloneSnapshot() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
function isStandaloneServerSnapshot() { return false; }

function isAppleMobileInstallAvailable() {
  const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return appleMobile && !isStandaloneSnapshot();
}
function isAppleMobileServerSnapshot() { return false; }

export function PwaRuntime() {
  const online = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, getOnlineServerSnapshot);
  const [updateReady, setUpdateReady] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const installed = useSyncExternalStore(subscribeInstalled, isStandaloneSnapshot, isStandaloneServerSnapshot);
  const iosInstall = useSyncExternalStore(subscribeInstalled, isAppleMobileInstallAvailable, isAppleMobileServerSnapshot);
  const [iosHelp, setIosHelp] = useState(false);

  useEffect(() => {
    const onInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onAppInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    let registration: ServiceWorkerRegistration | undefined;
    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((nextRegistration) => {
        registration = nextRegistration;
        if (registration.waiting && navigator.serviceWorker.controller) setUpdateReady(true);
        registration.addEventListener('updatefound', () => {
          const worker = registration?.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) setUpdateReady(true);
          });
        });
      }).catch(() => {
        // The app remains usable online if worker registration is unavailable.
      });
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) {
      setIosHelp(true);
      return;
    }
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const applyUpdate = () => {
    navigator.serviceWorker?.getRegistration().then((registration) => {
      registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    });
  };

  return (
    <>
      {!online && (
        <div role="status" className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-amber-600 px-3 py-2 text-center text-xs font-medium text-white shadow">
          <WifiOff className="h-4 w-4" /> Offline — changes are saved on this device
        </div>
      )}
      {online && (
        <div className="fixed bottom-[calc(5.25rem_+_env(safe-area-inset-bottom))] right-3 z-[90] flex max-w-[calc(100vw-1.5rem)] items-center gap-2 sm:bottom-24 sm:right-6">
          {!installed && (installPrompt || iosInstall) && <button type="button" onClick={() => void install()} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-xs font-medium text-ink shadow-lg"><Download className="h-4 w-4" /> Install app</button>}
          {updateReady && <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-xs text-ink shadow-lg"><Wifi className="h-4 w-4 text-brand-primary" /> Update available <button type="button" onClick={applyUpdate} className="inline-flex items-center gap-1 rounded-full bg-brand-primary px-3 py-1.5 font-medium text-white"><RefreshCw className="h-3.5 w-3.5" /> Update</button></div>}
        </div>
      )}
      {iosHelp && <div role="dialog" aria-modal="true" aria-labelledby="install-help-title" className="fixed inset-0 z-[110] grid place-items-center bg-black/40 p-5"><div className="w-full max-w-sm rounded-2xl bg-surface p-6 text-ink shadow-xl"><div className="flex items-start justify-between"><h2 id="install-help-title" className="text-lg font-semibold">Add to Home Screen</h2><button type="button" aria-label="Close" onClick={() => setIosHelp(false)}><X className="h-5 w-5" /></button></div><p className="mt-3 text-sm leading-6 text-ink-muted">In Safari, tap Share, then choose <strong className="text-ink">Add to Home Screen</strong> to install Personal Finance App.</p><button type="button" onClick={() => setIosHelp(false)} className="mt-5 w-full rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-medium text-white">Got it</button></div></div>}
    </>
  );
}

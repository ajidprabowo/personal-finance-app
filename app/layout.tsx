import type { Metadata, Viewport } from 'next';
import { AppBootstrapProvider } from '@/components/providers/app-bootstrap-provider';
import { ConfirmDialogProvider } from '@/components/providers/confirm-dialog-provider';
import { ThemeProvider } from '@/components/providers/theme-provider';
import { ToastProvider } from '@/components/providers/toast-provider';
import { PwaRuntime } from '@/components/providers/pwa-runtime';
import { APP_CONFIG } from '@/lib/config';
import './globals.css';

export const metadata: Metadata = {
  title: APP_CONFIG.appName,
  description: APP_CONFIG.appDescription,
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Personal Finance' },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: APP_CONFIG.appName,
    description: APP_CONFIG.appDescription,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: APP_CONFIG.appName,
    description: APP_CONFIG.appDescription,
  },
};

export const viewport: Viewport = {
  themeColor: '#0e141b',
  colorScheme: 'light dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('pfa_theme_hint');var d=t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light';}catch(e){}try{var p=window.performance;var entries=p&&p.getEntriesByType?p.getEntriesByType('navigation'):[];var reload=entries.length?entries[0].type==='reload':!!(p&&p.navigation&&p.navigation.type===1);if(reload&&window.location.pathname!=='/transactions'){document.documentElement.style.visibility='hidden';window.location.replace('/transactions');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="bg-canvas text-ink antialiased" suppressHydrationWarning>
        <ToastProvider>
          <PwaRuntime />
          <AppBootstrapProvider>
            <ThemeProvider>
              <ConfirmDialogProvider>{children}</ConfirmDialogProvider>
            </ThemeProvider>
          </AppBootstrapProvider>
        </ToastProvider>
      </body>
    </html>
  );
}

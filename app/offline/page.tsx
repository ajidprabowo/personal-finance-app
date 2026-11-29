import Link from 'next/link';

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6 text-ink">
      <section className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-brand-primary/10 text-brand-primary" aria-hidden="true">↗</div>
        <h1 className="text-xl font-semibold">You’re offline</h1>
        <p className="mt-2 text-sm leading-6 text-ink-muted">
          Reconnect to open a page that hasn’t been saved on this device yet. Your finance records stay in this browser’s local database.
        </p>
        <Link className="mt-6 inline-flex rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-medium text-white" href="/dashboard">
          Try dashboard again
        </Link>
      </section>
    </main>
  );
}

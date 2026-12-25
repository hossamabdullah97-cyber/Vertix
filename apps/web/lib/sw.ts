'use client';

/**
 * Registers the service worker (public/sw.js) once per page load; quiet when
 * the browser has none. Kept apart from lib/pwa.ts so the public card can
 * register it without carrying the signed-in app's code.
 */
let registration: Promise<ServiceWorkerRegistration | null> | null = null;
export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve(null);
  registration ??= navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => null);
  return registration;
}

/**
 * Asks the service worker to keep this page and what it loaded, so it opens
 * again without a signal (sw.js keeps only card pages and "Met someone").
 * The first visit arrives before the worker runs, so the page hands over the
 * list itself; what it loads later (a font's bold, once something is written
 * in it) is handed over as it arrives, for as long as this page is the one open.
 */
export function keepThisPage(extra: string[] = []): void {
  void registerServiceWorker()
    .then((reg) => (reg ? navigator.serviceWorker.ready : null))
    .then((reg) => {
      if (!reg) return;
      const page = window.location.pathname;
      const keep = (urls: string[]) => urls.length > 0 && reg.active?.postMessage({ type: 'keep-card', urls });
      const names = (entries: PerformanceEntryList) => entries.map((e) => e.name);
      keep([window.location.href, ...extra, ...names(performance.getEntriesByType('resource'))]);
      later?.disconnect();
      later = new PerformanceObserver((list) => {
        if (window.location.pathname !== page) return later?.disconnect();
        keep(names(list.getEntries()).filter((u) => /\/_next\/static\/|\/fonts\//.test(u)));
      });
      later.observe({ type: 'resource' });
    })
    .catch(() => undefined);
}
let later: PerformanceObserver | null = null;

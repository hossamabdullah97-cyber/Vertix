import { cookies } from 'next/headers';
import { VMark } from '@/components/brand/VMark';
import { LOCALE_COOKIE, dirOf, resolveLocale } from '@/lib/i18n/config';
import { resources } from '@/lib/i18n/resources';

/** Seconds before the page asks again on its own. */
const AGAIN_IN = 5;

/**
 * A card that could not be fetched just now (the API restarting during a
 * deploy, or down), seen only when no copy of it was kept either. Unlike "not
 * found", it says the card is still there, and the page reloads itself a few
 * seconds later, so a visitor who tapped a chip just waits a moment.
 */
export async function CardUnavailable() {
  const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const t = (resources[locale].cards as { unavailable: Record<'title' | 'body' | 'retry', string> }).unavailable;

  return (
    <main dir={dirOf(locale)} data-testid="card-unavailable" className="flex min-h-[100dvh] items-center justify-center bg-[#f5f4f1] px-6 text-[#17171a]">
      <meta httpEquiv="refresh" content={String(AGAIN_IN)} />
      <meta name="robots" content="noindex" />
      <div className="w-full max-w-[360px] rounded-[20px] bg-white p-7 text-center shadow-[0_0_0_1px_#ecebe7,0_24px_48px_-24px_rgba(0,0,0,0.2)]">
        <span className="mx-auto flex h-12 w-12 animate-pulse items-center justify-center rounded-full bg-[#f5f4f1] text-[#5e5d63]">
          <VMark size={20} strokeWidth={3} />
        </span>
        <h1 className="mt-4 text-2xl font-semibold">{t.title}</h1>
        <p className="mt-1.5 text-base leading-relaxed text-[#5e5d63]">{t.body}</p>
        {/* A plain link, so it works before any script has loaded. */}
        <a href="" className="mt-5 inline-flex h-11 items-center justify-center rounded-full bg-[#17171a] px-6 text-base font-medium text-white">
          {t.retry}
        </a>
      </div>
    </main>
  );
}

import { Suspense } from 'react';
import { getT, serverLocale } from '@/lib/i18n/server';
import { Header } from './Header';
import { ClosingActions } from './LandingActions';
import { TryCard } from './TryCard';
import { How } from './How';
import { Product } from './Product';
import { Pricing } from './Pricing';
import { Faq } from './Faq';
import { Footer } from './Footer';
import { WRAP } from './shared';

/**
 * The home page. It renders on the server: only the header, the hero's card
 * and the sign-in-dependent buttons are client components, so a first visit
 * hydrates a small part of the page. The theme is on <html> (see
 * lib/themeScript.ts).
 */
export function Landing({ prices }: { prices: Partial<Record<'PERSONAL' | 'PRO' | 'BUSINESS', number | null>> }) {
  return (
    <div className="min-h-screen bg-canvas text-ink antialiased">
      <Suspense fallback={null}>
        <Header />
      </Suspense>
      <main>
        <Hero />
        <How />
        <Product />
        <Pricing prices={prices} />
        <Faq />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}

async function Hero() {
  const t = getT((await serverLocale()), 'landing');
  return (
    <section aria-labelledby="hero-title">
      {/* On a phone: the title, the card, the fields under it. On a wide screen the card stands beside both. */}
      <div className={`${WRAP} grid gap-4 pb-6 pt-3 sm:gap-6 sm:pt-12 lg:grid-cols-2 lg:gap-x-6 lg:gap-y-8 lg:pb-20 lg:pt-14`}>
        <div className="max-w-xl max-lg:mx-auto max-lg:text-center lg:self-end">
          <h1 id="hero-title" className="text-4xl font-medium leading-[1.12] tracking-[-0.025em] text-ink sm:text-[46px] lg:text-[52px] rtl:leading-[1.35] rtl:tracking-normal">
            {t('hero.title')}
          </h1>
          <p className="mt-3 max-w-lg text-base leading-relaxed text-muted max-lg:mx-auto sm:mt-5 sm:text-lg">{t('hero.subtitle')}</p>
        </div>
        {/* Its own boundary, so React hydrates the card in the phone in a task of its
            own and lets the browser in between, rather than in one long block with
            the rest of the page. Nothing in it waits, so the server still renders it
            straight into the HTML. */}
        <Suspense fallback={null}>
          <TryCard />
        </Suspense>
      </div>
    </section>
  );
}

async function Closing() {
  const t = getT((await serverLocale()), 'landing');
  return (
    <section aria-labelledby="cta-title" className="border-t border-line py-10 sm:py-24">
      <div className={WRAP}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <h2 id="cta-title" className="text-4xl font-medium leading-[1.2] tracking-[-0.02em] text-ink sm:text-[34px] rtl:leading-[1.4] rtl:tracking-normal">
              {t('cta.title')}
            </h2>
            <p className="mt-3 text-md leading-relaxed text-muted max-sm:hidden">{t('cta.body')}</p>
          </div>
          <ClosingActions />
        </div>
      </div>
    </section>
  );
}

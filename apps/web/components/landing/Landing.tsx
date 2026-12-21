import { Suspense } from 'react';
import { getT, serverLocale } from '@/lib/i18n/server';
import { Header } from './Header';
import { ClosingActions, HeroActions } from './LandingActions';
import { HeroVisual } from './HeroVisual';
import { Product } from './Product';
import { Pricing } from './Pricing';
import { Faq } from './Faq';
import { Footer } from './Footer';
import { SectionHead, WRAP } from './shared';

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
        <Product />
        <How />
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
      <div className={`${WRAP} grid items-center gap-10 pb-16 pt-8 sm:pt-16 lg:grid-cols-2 lg:gap-6 lg:pb-24 lg:pt-20`}>
        <div className="max-w-xl">
          <h1 id="hero-title" className="text-[34px] font-medium leading-[1.12] tracking-[-0.025em] text-ink sm:text-[46px] lg:text-[52px] rtl:leading-[1.35] rtl:tracking-normal">
            {t('hero.title')}
          </h1>
          <p className="mt-5 max-w-lg text-md leading-relaxed text-muted sm:text-lg">{t('hero.subtitle')}</p>
          <HeroActions />
          {/* The plain facts, as one quiet line rather than a row of ticks. */}
          <p className="mt-6 text-sm leading-relaxed text-faint">{(['free', 'phones', 'languages'] as const).map((k) => t(`hero.facts.${k}`)).join(' · ')}</p>
        </div>
        {/* Its own boundary, so React hydrates the card in the phone in a task of its
            own and lets the browser in between, rather than in one long block with
            the rest of the page. Nothing in it waits, so the server still renders it
            straight into the HTML. */}
        <Suspense fallback={null}>
          <HeroVisual />
        </Suspense>
      </div>
    </section>
  );
}

const STEPS = ['create', 'share', 'follow'] as const;

async function How() {
  const t = getT((await serverLocale()), 'landing');
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-16 py-20 sm:py-28">
      <div className={WRAP}>
        <SectionHead id="how-title" title={t('how.title')} />
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-10">
          {STEPS.map((s, i) => (
            <li key={s} className="border-t border-line pt-5">
              <span className="tabular text-sm text-faint">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="mt-3 text-md font-medium text-ink">{t(`how.steps.${s}.title`)}</h3>
              <p className="mt-1.5 max-w-xs text-base leading-relaxed text-muted">{t(`how.steps.${s}.body`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

async function Closing() {
  const t = getT((await serverLocale()), 'landing');
  return (
    <section aria-labelledby="cta-title" className="pb-20 sm:pb-28">
      <div className={WRAP}>
        <div className="flex flex-col gap-8 border-t border-line pt-16 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <h2 id="cta-title" className="text-4xl font-medium leading-[1.2] tracking-[-0.02em] text-ink sm:text-[34px] rtl:leading-[1.4] rtl:tracking-normal">
              {t('cta.title')}
            </h2>
            <p className="mt-3 text-md leading-relaxed text-muted">{t('cta.body')}</p>
          </div>
          <ClosingActions />
        </div>
      </div>
    </section>
  );
}

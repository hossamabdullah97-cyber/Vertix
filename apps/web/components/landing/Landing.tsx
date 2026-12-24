import { getT, serverLocale } from '@/lib/i18n/server';
import { Header } from './Header';
import { ClosingActions } from './LandingActions';
import { TryCard } from './TryCard';
import { Trades } from './Trades';
import { Identity } from './Identity';
import { How } from './How';
import { Product } from './Product';
import { Pricing } from './Pricing';
import { Faq } from './Faq';
import { Footer } from './Footer';
import { H2, WRAP } from './shared';

/**
 * The home page. It renders on the server: only the header, the hero's card
 * and the sign-in-dependent buttons are client components, so a first visit
 * hydrates a small part of the page. The theme is on <html> (see
 * lib/themeScript.ts).
 */
export function Landing({ prices }: { prices: Partial<Record<'PERSONAL' | 'PRO' | 'BUSINESS', number | null>> }) {
  return (
    <div className="v-calm min-h-screen bg-surface text-ink antialiased">
      {/* Without a boundary of their own: React sends a large one after the page
          and puts it in place later, which pushed everything under it down. */}
      <Header />
      <main>
        <Hero />
        <Trades />
        <How />
        <Identity />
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
      <div className={`${WRAP} grid gap-4 pb-6 pt-2 sm:gap-6 sm:pt-10 lg:grid-cols-[1fr_1.08fr] lg:gap-x-14 lg:gap-y-7 lg:pb-14 lg:pt-6`}>
        <div className="max-w-xl max-lg:mx-auto max-lg:text-center lg:self-end">
          <h1 id="hero-title" className="text-4xl font-semibold leading-[1.15] tracking-[-0.025em] text-ink [text-wrap:balance] sm:text-[46px] lg:text-[50px] rtl:leading-[1.35] rtl:tracking-normal">
            {t('hero.title')}
          </h1>
          <p className="mt-2.5 max-w-lg text-md leading-relaxed text-muted max-lg:mx-auto sm:mt-5 sm:text-xl">{t('hero.subtitle')}</p>
        </div>
        <TryCard />
      </div>
    </section>
  );
}

async function Closing() {
  const t = getT((await serverLocale()), 'landing');
  return (
    <section aria-labelledby="cta-title" className="py-6 sm:py-12">
      <div className={WRAP}>
        <div className="flex flex-col gap-6 rounded-[26px] bg-[#1557e6] p-6 text-white sm:rounded-[30px] sm:p-12 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <h2 id="cta-title" className={H2.replace('text-ink', '')}>
              {t('cta.title')}
            </h2>
            <p className="mt-2.5 text-lg leading-relaxed text-white/85 max-sm:hidden">{t('cta.body')}</p>
          </div>
          <ClosingActions />
        </div>
      </div>
    </section>
  );
}

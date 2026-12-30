import { Suspense } from 'react';
import { getT, serverLocale } from '@/lib/i18n/server';
import { Phone } from './Phone';
import { SAMPLE_TRADES, sampleCard } from './samples';
import { SECTION, SectionHead, TILE, WRAP } from './shared';

/** The card three kinds of work make of it: side by side, or on a phone a row to swipe. */
export async function Trades() {
  const locale = await serverLocale();
  const t = getT(locale, 'landing');
  return (
    <section id="trades" aria-labelledby="trades-title" className={SECTION}>
      <div className={WRAP}>
        <SectionHead id="trades-title" title={t('trades.title')} subtitle={t('trades.subtitle')} />
        <ul className="no-scrollbar -mx-4 mt-6 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-6 sm:mt-10 sm:scroll-px-6 sm:gap-5 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
          {SAMPLE_TRADES.map((trade) => (
            <li key={trade} className={`${TILE} flex h-[544px] w-[min(310px,82vw)] shrink-0 snap-start flex-col overflow-hidden px-5 pt-5 sm:h-[620px] sm:w-[340px] sm:px-7 sm:pt-7 lg:w-auto`}>
              <h3 className="text-xl font-semibold text-ink">{t(`trades.items.${trade}.title`)}</h3>
              <p className="mt-1 min-h-[3.2em] text-md leading-relaxed text-muted">{t(`trades.items.${trade}.body`)}</p>
              <div className="mt-5 flex justify-center sm:mt-6">
                {/* A boundary each, so the browser is let in between one card and the next; its room is kept until then. */}
                <Suspense fallback={<div className="h-[574px] w-[288px] rounded-[46px] bg-line" />}>
                  <Phone profile={sampleCard(trade, locale)} later />
                </Suspense>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-md leading-relaxed text-muted max-sm:text-base sm:mt-6">{t('trades.more')}</p>
      </div>
    </section>
  );
}

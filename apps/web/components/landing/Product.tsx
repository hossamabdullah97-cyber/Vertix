import { getT, serverLocale } from '@/lib/i18n/server';
import { formatNumber } from '@/lib/format';
import { SectionHead, WRAP } from './shared';

const REST = ['chips', 'team'] as const;
const MORE = ['save', 'qr', 'profiles', 'payments', 'webhooks', 'alerts'] as const;

/**
 * What comes after the card: following up and measuring, each with a picture
 * drawn from the app's own pieces (not on a phone, where the words are
 * enough), then the rest in a line. The numbers and names are samples.
 */
export async function Product() {
  const t = getT((await serverLocale()), 'landing');
  return (
    <section id="product" aria-labelledby="product-title" className="scroll-mt-16 py-10 sm:py-24">
      <div className={WRAP}>
        <SectionHead id="product-title" title={t('product.title')} subtitle={t('product.subtitle')} />
        <div className="mt-7 grid gap-x-12 gap-y-5 sm:mt-12 sm:gap-y-12 lg:grid-cols-2">
          <Tile title={t('product.pipeline.title')} body={t('product.pipeline.body')}>
            <Board />
          </Tile>
          <Tile title={t('product.analytics.title')} body={t('product.analytics.body')}>
            <Chart />
          </Tile>
          {REST.map((k) => (
            <Tile key={k} title={t(`product.${k}.title`)} body={t(`product.${k}.body`)} />
          ))}
        </div>
        <p className="mt-5 border-t border-line pt-5 text-sm leading-relaxed text-muted sm:mt-12 sm:pt-6 sm:text-base">
          <span className="font-medium text-ink">{t('product.more.title')}: </span>
          {MORE.map((k) => t(`product.more.items.${k}`)).join('\u00a0· ')}
        </p>
      </div>
    </section>
  );
}

function Tile({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <article className="flex min-w-0 flex-col border-t border-line pt-5 sm:pt-6">
      <h3 className="text-md font-medium text-ink">{title}</h3>
      <p className="mt-1 max-w-lg text-base leading-relaxed text-muted">{body}</p>
      {/* Illustration: read by the text above, not by a screen reader. */}
      {children && (
        <div aria-hidden className="mt-6 hidden flex-1 select-none flex-col justify-end overflow-hidden rounded-xl bg-elevated/70 p-6 md:flex">
          {children}
        </div>
      )}
    </article>
  );
}

/* --- Pipeline ------------------------------------------------------------ */

async function Board() {
  const t = getT((await serverLocale()), ['landing', 'crm']);
  const columns: { stage: string; cards: { name: string; card: string; hot?: boolean }[]; className?: string }[] = [
    { stage: 'new', cards: [{ name: t('sample.people.omar'), card: t('sample.name'), hot: true }, { name: t('sample.people.youssef'), card: t('sample.people.karim') }] },
    { stage: 'contacted', cards: [{ name: t('sample.people.salma'), card: t('sample.name') }] },
    { stage: 'qualified', cards: [{ name: t('sample.people.laila'), card: t('sample.people.nour'), hot: true }], className: 'hidden sm:block' },
    { stage: 'proposal', cards: [{ name: t('sample.people.karim'), card: t('sample.name') }], className: 'hidden md:block lg:hidden' },
  ];
  return (
    <div className="flex gap-3">
      <div className="grid min-w-0 flex-1 grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3">
        {columns.map((c) => (
          <div key={c.stage} className={`min-w-0 rounded-lg bg-surface/60 p-2 ring-1 ring-inset ring-line ${c.className ?? ''}`}>
            <p className="flex items-center justify-between px-1 pb-2 text-xs font-medium text-muted">
              <span className="truncate">{t(`crm:stages.${c.stage}`)}</span>
              <span className="tabular text-faint">{c.cards.length}</span>
            </p>
            <div className="space-y-1.5">
              {c.cards.map((card) => (
                <div key={card.name} className="rounded-md bg-surface px-2.5 py-2 shadow-sm ring-1 ring-line">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-ink">
                    <span className="truncate">{card.name}</span>
                    {card.hot && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-orange-500" />}
                  </p>
                  <p className="truncate text-2xs text-faint">{card.card}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex w-10 shrink-0 items-start justify-center rounded-lg bg-surface/60 pt-2 text-xs font-medium text-faint ring-1 ring-inset ring-line">
        <span dir="ltr">{t('landing:product.pipeline.more', { count: 3 })}</span>
      </div>
    </div>
  );
}

/* --- Analytics ----------------------------------------------------------- */

// Thirty days of sample views: this period and the one before.
const NOW = [28, 31, 29, 34, 32, 36, 33, 35, 38, 36, 40, 37, 41, 39, 43, 42, 46, 44, 48, 58, 52, 47, 49, 51, 50, 53, 52, 55, 54, 57];
const BEFORE = [24, 26, 25, 27, 26, 28, 27, 29, 28, 30, 29, 31, 30, 32, 31, 33, 32, 33, 34, 36, 35, 34, 35, 36, 35, 37, 36, 38, 37, 38];

function path(values: number[], w: number, h: number, max: number) {
  const step = w / (values.length - 1);
  return values.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${(h - (v / max) * h).toFixed(1)}`).join(' ');
}

async function Chart() {
  const t = getT((await serverLocale()), 'landing');
  const locale = (await serverLocale());
  const W = 400;
  const H = 110;
  const max = 64;
  const line = path(NOW, W, H, max);
  return (
    <div className="rounded-lg bg-surface p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs text-muted">{t('product.analytics.views')}</p>
          <p className="mt-1 flex items-center gap-2">
            <span className="tabular text-3xl font-semibold leading-none tracking-tight text-ink">{formatNumber(1232, locale)}</span>
            <span dir="ltr" className="v-badge v-badge-success">
              +28%
            </span>
          </p>
        </div>
        <p className="flex items-center gap-3 text-2xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded-full bg-accent" /> {t('product.analytics.views')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-3 border-t border-dashed border-faint" /> {t('product.analytics.previous')}
          </span>
        </p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-4 block h-[110px] w-full overflow-visible">
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={`${line} L${W} ${H} L0 ${H} Z`} className="fill-accent/[0.08]" />
        <path d={path(BEFORE, W, H, max)} fill="none" className="stroke-faint" strokeWidth="1.5" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        <path d={line} fill="none" className="stroke-accent" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

import { getT, serverLocale } from '@/lib/i18n/server';
import { formatNumber } from '@/lib/format';
import { Icon } from '@/components/Icon';
import { SECTION, SectionHead, WRAP } from './shared';

const REST = ['chips', 'team'] as const;
const MORE = ['save', 'qr', 'profiles', 'payments', 'webhooks', 'alerts'] as const;

/**
 * What comes after the card: following up and measuring, each with a picture
 * of its page in the app (not on a phone, where the words are enough), then
 * the rest in a line. The numbers and names are samples.
 */
export async function Product() {
  const t = getT(await serverLocale(), 'landing');
  return (
    <section id="product" aria-labelledby="product-title" className={SECTION}>
      <div className={WRAP}>
        <SectionHead id="product-title" title={t('product.title')} subtitle={t('product.subtitle')} />
        <div className="mt-3 grid max-sm:divide-y max-sm:divide-line sm:mt-10 sm:gap-5 md:grid-cols-2">
          <Part title={t('product.pipeline.title')} body={t('product.pipeline.body')}>
            <Leads />
          </Part>
          <Part title={t('product.analytics.title')} body={t('product.analytics.body')}>
            <Views />
          </Part>
          {REST.map((k) => (
            <Part key={k} title={t(`product.${k}.title`)} body={t(`product.${k}.body`)} />
          ))}
        </div>
        <p className="mt-8 text-md leading-relaxed text-muted max-sm:hidden">
          <span className="font-semibold text-ink">{t('product.more.title')}: </span>
          {MORE.map((k) => t(`product.more.items.${k}`)).join('\u00a0· ')}
        </p>
      </div>
    </section>
  );
}

function Part({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <article className={`flex min-w-0 flex-col max-sm:py-3.5 sm:rounded-[30px] sm:bg-surface sm:p-7 sm:shadow-[var(--v-sheet)]`}>
      <h3 className="text-lg font-semibold text-ink sm:text-xl">{title}</h3>
      <p className="mt-1 max-w-lg text-md leading-relaxed text-muted">{body}</p>
      {/* Illustration: read by the text above, not by a screen reader. */}
      {children && (
        <div aria-hidden className="mt-6 hidden flex-1 select-none flex-col rounded-[22px] bg-elevated p-5 md:flex">
          {children}
        </div>
      )}
    </article>
  );
}

/** A lead as the Leads page has it: who, what they asked for, where they stand, and a chat a tap away. */
async function Leads() {
  const t = getT(await serverLocale(), ['landing', 'crm']);
  const rows = [
    { who: 'omar', kind: 'MEETING', stage: 'new', tone: 'bg-[#fdebdd] text-[#8d420b] dark:bg-[#3a2413] dark:text-[#f3b388]' },
    { who: 'salma', kind: 'QUOTE', stage: 'contacted', tone: 'bg-[#e3edff] text-[#1448bd] dark:bg-[#172a52] dark:text-[#a9c4ff]' },
    { who: 'youssef', kind: 'CONTACT', stage: 'proposal', tone: 'bg-[#fff3cc] text-[#6c4d00] dark:bg-[#37300f] dark:text-[#eed58a]' },
    { who: 'laila', kind: 'MEETING', stage: 'won', tone: 'bg-[#e1f5e8] text-[#12693a] dark:bg-[#13301f] dark:text-[#86d5a5]' },
  ] as const;
  return (
    <ul className="flex flex-1 flex-col justify-between gap-3">
      {rows.map((r) => (
        <li key={r.who} className="flex items-center gap-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-semibold leading-snug text-ink">{t(`sample.people.${r.who}`)}</span>
            <span className="block truncate text-md text-muted">{t(`product.leads.kinds.${r.kind}`)}</span>
          </span>
          <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium ${r.tone}`}>{t(`crm:stages.${r.stage}`)}</span>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#d5f0df] text-[#14833b] dark:bg-[#13301f] dark:text-[#86d5a5]">
            <Icon name="whatsapp" size={21} />
          </span>
        </li>
      ))}
    </ul>
  );
}

// Thirty days of sample views: this period and the one before.
const NOW = [28, 31, 29, 34, 32, 36, 33, 35, 38, 36, 40, 37, 41, 39, 43, 42, 46, 44, 48, 58, 52, 47, 49, 51, 50, 53, 52, 55, 54, 57];
const BEFORE = [24, 26, 25, 27, 26, 28, 27, 29, 28, 30, 29, 31, 30, 32, 31, 33, 32, 33, 34, 36, 35, 34, 35, 36, 35, 37, 36, 38, 37, 38];

function path(values: number[], width: number, height: number, max: number) {
  const step = width / (values.length - 1);
  return values.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${(height - (v / max) * height).toFixed(1)}`).join(' ');
}

async function Views() {
  const locale = await serverLocale();
  const t = getT(locale, 'landing');
  const W = 400;
  const H = 150;
  const max = 64;
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  return (
    <>
      <p className="text-md text-muted">{t('product.analytics.views')}</p>
      <p className="mt-1 flex items-baseline gap-3">
        <span className="tabular text-5xl font-semibold leading-none text-ink">{formatNumber(sum(NOW), locale)}</span>
        <span className="text-md text-muted">
          {t('product.analytics.previous')} <span className="tabular">{formatNumber(sum(BEFORE), locale)}</span>
        </span>
      </p>
      {/* Time runs the way the page reads, as on the app's own charts. */}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-auto block h-[150px] w-full overflow-visible pt-4 rtl:-scale-x-100">
        <path d={path(BEFORE, W, H, max)} fill="none" className="stroke-faint" strokeWidth="1.5" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
        <path d={path(NOW, W, H, max)} fill="none" className="stroke-accent" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-3 flex justify-between text-sm text-muted">
        <span>{t('product.analytics.start')}</span>
        <span>{t('product.analytics.end')}</span>
      </p>
    </>
  );
}

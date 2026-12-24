import { getT, serverLocale } from '@/lib/i18n/server';
import { Icon } from '@/components/Icon';
import { SECTION, SectionHead, WRAP } from './shared';

const QUESTIONS = ['app', 'phones', 'work', 'change', 'brand', 'lost', 'leads', 'arabic'] as const;

export async function Faq() {
  const t = getT((await serverLocale()), 'landing');
  return (
    <section id="faq" aria-labelledby="faq-title" className={SECTION}>
      <div className={`${WRAP} grid gap-3 lg:grid-cols-[1fr_1.6fr] lg:gap-16`}>
        <SectionHead id="faq-title" title={t('faq.title')} />
        <div className="max-sm:divide-y max-sm:divide-line sm:space-y-2">
          {QUESTIONS.map((q) => (
            <details key={q} className="group sm:rounded-[20px] sm:bg-surface sm:shadow-[var(--v-sheet)]">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-[12px] py-2.5 text-md font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:rounded-[18px] sm:px-6 sm:py-4 sm:text-lg [&::-webkit-details-marker]:hidden">
                {t(`faq.items.${q}.q`)}
                <Icon name="plus" size={18} className="shrink-0 text-muted transition-transform duration-200 group-open:rotate-45" />
              </summary>
              <p className="max-w-2xl pb-4 text-md sm:px-6 sm:pb-5 leading-relaxed text-muted">{t(`faq.items.${q}.a`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

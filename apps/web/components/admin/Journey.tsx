'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authFetch } from '@/lib/client';
import { formatDate, formatNumber } from '@/lib/format';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { PanelHeader } from '@/components/analytics/parts';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { Pills } from './shared';

type Step = 'signedUp' | 'card' | 'published' | 'viewed' | 'lead';
type Range = '30' | '90' | 'all';
interface JourneyView {
  steps: { step: Step; reached: number; stopped: number }[];
}
interface Person {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
}

/**
 * From an account to its first client: how many reached each step, where the
 * rest stopped, and who they are, so they can be written to.
 */
export function Journey() {
  const { t } = useTranslation('admin');
  const { locale } = useLocale();
  const [range, setRange] = useState<Range>('30');
  const [v, setV] = useState<JourneyView | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Step | null>(null);

  useEffect(() => {
    let current = true;
    setV(null);
    setError('');
    authFetch<JourneyView>(`/admin/usage/journey?range=${range}`)
      .then((x) => current && setV(x))
      .catch((e) => current && setError((e as Error).message));
    return () => {
      current = false;
    };
  }, [range]);

  const n = (x: number) => formatNumber(x, locale);
  const all = v?.steps[0]?.reached ?? 0;
  const most = v?.steps.reduce((a, b) => (b.stopped > a.stopped ? b : a));

  return (
    <section className="v-card" data-testid="journey">
      <PanelHeader title={t('journey.title')} />
      <div className="px-5 pb-3 md:px-[22px]">
        <Pills
          label={t('usage.range')}
          value={range}
          onChange={setRange}
          options={[
            { key: '30', label: t('usage.days', { count: 30 }) },
            { key: '90', label: t('usage.days', { count: 90 }) },
            { key: 'all', label: t('journey.all') },
          ]}
        />
      </div>
      {error ? (
        <p className="px-5 pb-5 text-md text-muted md:px-[22px]">{error}</p>
      ) : !v ? (
        <div className="px-5 pb-5 md:px-[22px]">
          <div className="v-skeleton h-64 rounded-[16px]" />
        </div>
      ) : !all ? (
        <p className="px-5 pb-5 text-md text-muted md:px-[22px]">{t('journey.none')}</p>
      ) : (
        <>
          {most && most.stopped > 0 && (
            <p className="px-5 pb-3 text-md text-ink md:px-[22px]" data-testid="journey-most">
              {t('journey.most', { what: t(`journey.stopped.${most.step}`), n: n(most.stopped), all: n(all) })}
            </p>
          )}
          <ol className="px-5 pb-4 md:px-[22px]">
            {v.steps.map((s) => (
              <li key={s.step} className="py-2">
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 truncate text-md text-ink">{t(`journey.steps.${s.step}`)}</span>
                  <span className="tabular ms-auto shrink-0 text-sm text-muted">{formatNumber(s.reached / all, locale, { style: 'percent', maximumFractionDigits: 0 })}</span>
                  <span className="tabular w-11 shrink-0 text-end text-lg font-semibold text-ink">{n(s.reached)}</span>
                </span>
                <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-ink/[0.09]" aria-hidden>
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${s.reached ? Math.max(2, (s.reached / all) * 100) : 0}%` }} />
                </span>
                {s.stopped > 0 && (
                  <button type="button" onClick={() => setOpen(s.step)} className={`v-hit mt-1.5 flex min-h-9 items-center gap-1.5 text-start text-base hover:underline ${s === most ? 'font-semibold text-ink' : 'text-muted'}`}>
                    <span>
                      {t(`journey.stopped.${s.step}`)}: <span className="tabular">{n(s.stopped)}</span>
                    </span>
                    <Icon name="arrow" size={15} className="shrink-0 rtl:-scale-x-100" />
                  </button>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
      <Stopped step={open} range={range} count={v?.steps.find((s) => s.step === open)?.stopped ?? 0} onClose={() => setOpen(null)} />
    </section>
  );
}

/** Who stopped at a step, the newest first. */
function Stopped({ step, range, count, onClose }: { step: Step | null; range: Range; count: number; onClose: () => void }) {
  const { t } = useTranslation(['admin', 'common']);
  const { locale } = useLocale();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!step) return;
    let current = true;
    setPeople(null);
    setError('');
    authFetch<Person[]>(`/admin/usage/journey/stopped?step=${step}&range=${range}`)
      .then((x) => current && setPeople(x))
      .catch((e) => current && setError((e as Error).message));
    return () => {
      current = false;
    };
  }, [step, range]);

  return (
    <Sheet open={!!step} onClose={onClose} title={step ? t(`journey.stopped.${step}`) : ''} subtitle={step ? t(`journey.advice.${step}`) : ''} closeLabel={t('common:actions.close')}>
      {error ? (
        <p className="text-md text-muted">{error}</p>
      ) : !people ? (
        <div className="v-skeleton h-40 rounded-[16px]" />
      ) : (
        <>
          <ul className="divide-y divide-line" data-testid="journey-people">
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-3">
                <Avatar user={p} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-md font-medium text-ink">{p.name || p.email}</span>
                  <span className="block truncate text-sm text-muted">
                    {p.name && (
                      <>
                        <bdi>{p.email}</bdi> ·{' '}
                      </>
                    )}
                    {formatDate(p.createdAt, locale, { day: 'numeric', month: 'short' })}
                  </span>
                </span>
                <a href={`mailto:${p.email}`} aria-label={t('journey.write', { name: p.name || p.email })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-ink hover:bg-elevated">
                  <Icon name="mail" size={19} />
                </a>
              </li>
            ))}
          </ul>
          {count > people.length && <p className="pt-3 text-sm text-muted">{t('journey.newest', { n: formatNumber(people.length, locale) })}</p>}
        </>
      )}
    </Sheet>
  );
}

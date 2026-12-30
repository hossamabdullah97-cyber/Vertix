'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { gated } from '@/components/AccessGate';
import { useTodoWords } from '@/components/analytics/CompanyView';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { useOccasionRange } from '@/components/occasions/OccasionsSheet';
import { OrgMark } from '@/components/OrgMark';
import { authFetch, getToken } from '@/lib/client';
import { against, perPound, pounds, REPORT_PERIODS, reportPath, roughly, span, todosOf, type CompanyReport } from '@/lib/company-report';
import { formatDate, formatNumber } from '@/lib/format';

type Org = { name: string; branding: Record<string, unknown> | null };

/** A zone as people call it: "Cairo", "القاهرة". */
function zoneName(zone: string, locale: 'ar' | 'en') {
  if (zone === 'Africa/Cairo') return locale === 'ar' ? 'القاهرة' : 'Cairo';
  return zone.split('/').pop()!.replace(/_/g, ' ');
}

/**
 * The company report on one sheet, under the company's own logo: what a
 * manager takes to the monthly meeting. It prints, or saves as a PDF from the
 * browser's print dialog, in the reader's language.
 */
function CompanyReportPage() {
  const router = useRouter();
  const { t } = useTranslation('company');
  const { locale } = useLocale();
  const range = useOccasionRange();
  const [r, setR] = useState<CompanyReport | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [error, setError] = useState('');
  const words = useTodoWords(r);

  useEffect(() => {
    if (!getToken()) {
      router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    const asked = Number(new URLSearchParams(window.location.search).get('days'));
    const days = REPORT_PERIODS.find((d) => d === asked) ?? 30;
    Promise.all([authFetch<CompanyReport>(reportPath(days)), authFetch<Org>('/orgs/current')]).then(
      ([report, o]) => {
        setR(report);
        setOrg(o);
      },
      (e) => setError((e as Error).message),
    );
  }, [router]);

  const day = (key: string, year = true) => formatDate(`${key}T12:00:00Z`, locale, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
  // What the browser names the file.
  useEffect(() => {
    if (r && org) document.title = `${org.name} - ${t('title')} ${r.to}`;
  }, [r, org, t]);

  const n = (v: number) => formatNumber(v, locale);
  const money = (v: number) => pounds(v, locale);
  const accent = typeof org?.branding?.accent === 'string' && /^#[0-9a-f]{6}$/i.test(org.branding.accent) ? org.branding.accent : '#1f2a44';

  function summary(x: CompanyReport): string {
    const period = t(`before.${x.days}`);
    const deals = t('count.deals', { count: x.now.won });
    const leads = t('count.leads', { count: x.now.leads });
    const grew = against(x.now.value, x.before.value, x.before.won * 4);
    const came = against(x.now.leads, x.before.leads);
    const slow = x.lost.find((l) => l.reason === 'SLOW')?.count ?? 0;
    const join = locale === 'ar' ? '، ' : ', ';
    const won = !x.now.won ? t('doc.wonNone') : t(grew ? 'doc.wonAgainst' : 'doc.won', { deals, value: money(x.now.value), pct: grew, period });
    const arrived = !x.now.leads ? t('doc.leadsNone') : t(came ? 'doc.leadsAgainst' : 'doc.leads', { leads, pct: came, period });
    const reply = !x.now.timed ? '' : x.now.replyHours === null ? t('doc.replyNone') : t(x.before.replyHours !== null ? 'doc.replyAgainst' : 'doc.reply', { span: span(x.now.replyHours, locale), period, was: x.before.replyHours !== null ? span(x.before.replyHours, locale) : '' });
    const lost = x.now.lost ? [t('doc.lostLine', { deals: t('count.deals', { count: x.now.lost }) }), slow ? t('lost.slow', { count: slow }).replace(/\.$/, '') : ''].filter(Boolean).join(join) + '.' : '';
    return [won, arrived, reply, lost].filter(Boolean).join(' ');
  }

  return (
    <div className="min-h-screen bg-canvas px-4 py-6 print:min-h-0 print:bg-white print:p-0 sm:py-10">
      <style>{'@page { size: A4; margin: 12mm 14mm } @media print { html, body { background: #fff !important } }'}</style>
      <div className="mx-auto mb-4 flex max-w-[800px] items-center gap-2 print:hidden">
        <Link href="/analytics" className="v-btn v-btn-ghost">
          <Icon name="arrow" size={14} className="-scale-x-100 rtl:scale-x-100" /> {t('doc.back')}
        </Link>
        {r && (
          <button type="button" onClick={() => window.print()} className="v-btn v-btn-primary ms-auto">
            <Icon name="download" size={14} /> {t('doc.save')}
          </button>
        )}
      </div>

      {error ? (
        <p role="alert" className="mx-auto max-w-[800px] rounded-xl px-4 py-6 text-center text-md text-red-700 ring-1 ring-inset ring-line">
          {error}
        </p>
      ) : !r || !org ? (
        <div className="v-skeleton mx-auto h-[700px] max-w-[800px] rounded-xl" />
      ) : (
        <article
          aria-label={`${org.name}, ${t('title')}`}
          data-testid="report-doc"
          style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact', colorScheme: 'light' }}
          className="mx-auto max-w-[800px] rounded-xl bg-white p-6 text-md leading-relaxed text-neutral-900 shadow-sm ring-1 ring-black/5 print:max-w-none print:rounded-none print:p-0 print:text-sm print:leading-[1.55] print:shadow-none print:ring-0 sm:p-11"
        >
          <header className="flex items-center gap-3.5 border-b-[3px] pb-4" style={{ borderColor: accent }}>
            <OrgMark name={org.name} branding={org.branding} size={50} />
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold leading-snug">{org.name}</h1>
              <p className="text-neutral-600">{t('doc.heading', { from: day(r.from, r.from.slice(0, 4) !== r.to.slice(0, 4)), to: day(r.to) })}</p>
            </div>
          </header>

          <p className="my-5 text-xl font-medium leading-[1.75] print:my-3.5 print:text-md">{summary(r)}</p>

          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 print:grid-cols-4">
            {[
              [t('tiles.leads'), n(r.now.leads)],
              [t('tiles.won'), n(r.now.won)],
              [t('tiles.value'), money(r.now.value)],
              [t('tiles.reply'), !r.now.timed ? '—' : r.now.replyHours === null ? t('tiles.noReply') : span(r.now.replyHours, locale)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-neutral-100 px-4 py-3 print:py-2">
                <dt className="text-sm text-neutral-600">{k}</dt>
                <dd className="tabular text-2xl font-semibold leading-snug print:text-xl">{v}</dd>
              </div>
            ))}
          </dl>

          {r.sources.length > 0 && (
            <Part title={t('doc.sources')}>
              <table className="w-full">
                <thead>
                  <tr className="text-sm text-neutral-600">
                    <th className="pb-1 text-start font-normal">{t('doc.source')}</th>
                    <th className="pb-1 text-start font-normal">{t('doc.leadsCol')}</th>
                    <th className="pb-1 text-start font-normal">{t('doc.wonCol')}</th>
                    <th className="pb-1 text-end font-normal">{t('doc.valueCol')}</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {r.sources.map((s) => (
                    <tr key={s.source} className="border-t border-neutral-200">
                      <td className="py-1.5 print:py-[3px] font-medium">{t(`sources.${s.source}`)}</td>
                      <td className="py-1.5 print:py-[3px]">{n(s.leads)}</td>
                      <td className="py-1.5 print:py-[3px]">{n(s.won)}</td>
                      <td className="py-1.5 print:py-[3px] text-end font-medium">{money(s.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Part>
          )}

          {r.members.length > 0 && (
            <Part title={t('doc.members')}>
              <table className="w-full">
                <thead>
                  <tr className="text-sm text-neutral-600">
                    <th className="pb-1 text-start font-normal">{t('members.who')}</th>
                    <th className="pb-1 text-start font-normal">{t('doc.leadsCol')}</th>
                    <th className="pb-1 text-start font-normal">{t('members.reply')}</th>
                    <th className="pb-1 text-end font-normal">{t('members.waiting')}</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {r.members.map((m) => (
                    <tr key={m.person?.id ?? 'none'} className="border-t border-neutral-200 [break-inside:avoid]">
                      <td className="py-1.5 print:py-[3px] font-medium">{m.person ? m.person.name || m.person.email : t('members.nobody')}</td>
                      <td className="py-1.5 print:py-[3px]">{n(m.leads)}</td>
                      <td className="py-1.5 print:py-[3px]">{m.replyHours !== null ? span(m.replyHours, locale) : m.timed ? t('members.never') : m.leads ? t('members.young') : '—'}</td>
                      <td className="py-1.5 print:py-[3px] text-end">{n(m.waiting)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Part>
          )}

          {r.occasion && (
            <Part title={`${r.occasion.name}${locale === 'ar' ? '، ' : ', '}${range(r.occasion)}`}>
              <p>
                {perPound(r.occasion.won.value, r.occasion.cost) !== null
                  ? t('doc.occasion', { cost: money(r.occasion.cost!), leads: t('count.leads', { count: r.occasion.leads }), value: money(r.occasion.won.value), ratio: n(perPound(r.occasion.won.value, r.occasion.cost)!) })
                  : t('doc.occasionNoCost', { leads: t('count.leads', { count: r.occasion.leads }), value: money(r.occasion.won.value) })}
              </p>
            </Part>
          )}

          {r.lost.length > 0 && (
            <Part title={t('doc.lost')}>
              <p>{r.lost.map((x) => `${t(`lost.${x.reason ?? 'none'}`)} ${n(x.count)}`).join(locale === 'ar' ? '، ' : ', ')}.</p>
            </Part>
          )}

          {!!r.forecast.expected && (
            <Part title={t('doc.forecast')}>
              <p>{t('doc.forecastBody', { deals: t('count.deals', { count: r.forecast.open.count }), value: money(r.forecast.open.value), expected: money(roughly(r.forecast.expected)) })}</p>
            </Part>
          )}

          <Part title={t('doc.todo')}>
            {todosOf(r).length === 0 ? (
              <p>{t('doc.todoNone')}</p>
            ) : (
              <ol className="list-decimal space-y-0.5 ps-5">
                {todosOf(r).map((k) => {
                  const w = words(k);
                  // One and two are said in the words themselves.
                  const said = w.n === null || (locale === 'ar' && w.n <= 2) ? w.line : `${n(w.n)} ${w.line}`;
                  return (
                    <li key={k}>
                      {said}
                      {/[.؟?]$/.test(said) ? '' : '.'} <span className="text-neutral-600">{w.sub}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Part>

          <p className="mt-7 border-t border-neutral-200 pt-3 text-sm leading-relaxed text-neutral-600 print:mt-4 print:pt-2 print:text-2xs">{t('doc.note', { from: day(r.from, false), to: day(r.to), zone: zoneName(r.zone, locale) })}</p>
        </article>
      )}
    </div>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 [break-inside:avoid] print:mt-3">
      <h2 className="mb-1.5 print:mb-0.5 text-xl font-semibold leading-snug print:text-md">{title}</h2>
      {children}
    </section>
  );
}

// Only for the roles that include it (lib/permissions canOpen).
export default gated(CompanyReportPage, '/analytics/report', (t) => t('items.analytics'));

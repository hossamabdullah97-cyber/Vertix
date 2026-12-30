'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { FEW_DEALS, FEW_LEADS } from '@vertex/shared';
import { Avatar } from '@/components/Avatar';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { OccasionsSheet, useOccasionRange } from '@/components/occasions/OccasionsSheet';
import { authFetch, peek } from '@/lib/client';
import { against, isEmptyReport, pace, perPound, pounds, reportPath, roughly, span, todosOf, tooFew, type CompanyReport, type ReportDays, type ReportList, type Todo } from '@/lib/company-report';
import type { Occasion } from '@/lib/occasions';
import { formatList, formatNumber } from '@/lib/format';
import { CostSheet, PeopleSheet } from './CompanySheets';

const BOX = 'v-panel';
const HEAD = 'text-xl font-semibold leading-snug text-ink';
const SUB = 'mt-0.5 text-md leading-relaxed text-muted';
const BAD = 'text-[#a32a1a] dark:text-[#f2a598]';
const GOOD = 'text-[#12693a] dark:text-[#86d5a5]';
const TINT: Record<Todo, string> = {
  waiting: 'bg-[#fdeae7] text-[#a32a1a] dark:bg-[#3b1a15] dark:text-[#f2a598]',
  quiet: 'bg-[#fff1d6] text-[#7a4b00] dark:bg-[#37300f] dark:text-[#eed58a]',
  returned: 'bg-[#e3edff] text-[#1448bd] dark:bg-[#172a52] dark:text-[#a9c4ff]',
  cost: 'bg-elevated text-ink',
  unexplained: 'bg-elevated text-ink',
  unvalued: 'bg-elevated text-ink',
};
const MEMBERS = 6;
/** Keeps a name in the other script in its place. */
const iso = (v: string) => `\u2068${v}\u2069`;

/** What needs doing in words: the line and what is under it. */
export function useTodoWords(r: CompanyReport | null) {
  const { t } = useTranslation('company');
  const { locale } = useLocale();
  return (k: Todo): { n: number | null; line: string; sub: string } => {
    if (!r) return { n: null, line: '', sub: '' };
    if (k === 'cost') return { n: null, line: t('todo.cost', { name: iso(r.occasion?.name ?? '') }), sub: t('todo.costSub') };
    const n = r.todo[k].count;
    const line = t(`todo.${k}`, { count: n });
    if (k === 'waiting') {
      const { top, occasion } = r.todo.waiting;
      const parts = [
        top ? t(top.count === n ? 'todo.waitingAllWith' : 'todo.waitingWith', { n: formatNumber(top.count, locale), name: iso(top.person.name || top.person.email) }) : '',
        occasion ? t('todo.waitingFrom', { n: formatNumber(occasion.count, locale), occasion: iso(occasion.name) }) : '',
      ].filter(Boolean);
      return { n, line, sub: parts.length ? parts.join(' ') : t('todo.waitingSub') };
    }
    if (k === 'quiet') return { n, line, sub: r.todo.quiet.value > 0 ? t('todo.quietValue', { value: pounds(r.todo.quiet.value, locale) }) : t('todo.quietSub') };
    return { n, line, sub: t(`todo.${k}Sub`) };
  };
}

/**
 * The company report: what to do now, then what the period sold and why. For
 * whoever runs the team, and the first thing they see in Analytics.
 */
export function CompanyView({ days, onEmpty }: { days: ReportDays; onEmpty?: () => void }) {
  const { t } = useTranslation('company');
  const { locale } = useLocale();
  const path = reportPath(days);
  const [r, setR] = useState<CompanyReport | null>(() => peek<CompanyReport>(path) ?? null);
  const [error, setError] = useState('');
  const [list, setList] = useState<{ key: ReportList; member?: string; name?: string } | null>(null);
  const [cost, setCost] = useState(false);
  /** The workspace's occasions, while adding one. */
  const [occasions, setOccasions] = useState<Occasion[] | null>(null);
  const [everyone, setEveryone] = useState(false);
  const words = useTodoWords(r);

  const load = useCallback(
    () =>
      authFetch<CompanyReport>(path).then(
        (x) => {
          setR(x);
          setError('');
          return x;
        },
        (e) => {
          setError((e as Error).message);
          return null;
        },
      ),
    [path],
  );
  useEffect(() => {
    let alive = true;
    setR((had) => peek<CompanyReport>(path) ?? had);
    void load().then((x) => alive && x && isEmptyReport(x) && onEmpty?.());
    return () => {
      alive = false;
    };
    // Only the first answer decides where someone new lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, load]);

  const n = (v: number) => formatNumber(v, locale);
  const money = (v: number) => pounds(v, locale);

  if (!r)
    return error ? (
      <div role="alert" className="rounded-[16px] bg-red-500/[0.08] px-4 py-3 text-md text-red-700 dark:text-red-300">
        {error}{' '}
        <button type="button" onClick={() => void load()} className="v-hit ms-2 font-semibold underline underline-offset-4">
          {t('retry')}
        </button>
      </div>
    ) : (
      <div role="status" aria-label={t('common:states.loading')} className="space-y-4 md:space-y-5">
        <div className="v-skeleton h-[250px] w-full rounded-[24px]" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="v-skeleton h-28 rounded-[24px]" />
          ))}
        </div>
        <div className="v-skeleton h-72 rounded-[24px]" />
      </div>
    );

  if (isEmptyReport(r))
    return (
      <section className={BOX}>
        <h2 className={HEAD}>{t('empty.title')}</h2>
        <p className={`${SUB} max-w-lg`}>{t('empty.body')}</p>
        <Link href="/leads" className="v-btn mt-4">
          {t('empty.add')}
        </Link>
      </section>
    );

  const todos = todosOf(r);
  const act = (k: Todo) => (k === 'cost' ? setCost(true) : setList({ key: k }));
  const late = !r.now.timed ? null : pace(r.now.replyHours, r.before.replyHours);
  const period = t(`before.${days}`);
  const compared = (now: number, before: number, base?: number, show: (v: number) => string = n) => {
    const pct = against(now, before, base);
    if (pct) return <span>{t('tiles.against', { pct, period })}</span>;
    return before > 0 ? <span>{t('tiles.was', { period, value: show(before) })}</span> : null;
  };
  const few = tooFew(r);
  const bySale = r.sources.some((s) => s.value > 0);
  const widest = Math.max(1, ...r.sources.map((s) => (bySale ? s.value : s.leads)));
  const members = everyone ? r.members : r.members.slice(0, MEMBERS);
  const slow = r.lost.find((x) => x.reason === 'SLOW')?.count ?? 0;
  const mostLost = Math.max(1, ...r.lost.map((x) => x.count));

  return (
    <div className={`space-y-4 transition-opacity md:space-y-5 ${r.days === days ? '' : 'opacity-60'}`} data-testid="company-report">
      {error && (
        <p role="alert" className="text-md text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <section className={BOX} data-testid="report-todo">
        <h2 className={HEAD}>{t('todo.title', { count: todos.length })}</h2>
        {todos.length === 0 ? (
          <p className={SUB}>{t('todo.none')}</p>
        ) : (
          <ul className="mt-1 divide-y divide-line">
            {todos.map((k) => {
              const w = words(k);
              return (
                <li key={k} className="flex items-start gap-3.5 py-3.5 last:pb-0 sm:items-center">
                  <span className={`tabular flex h-[46px] min-w-[46px] shrink-0 items-center justify-center rounded-[15px] px-2 text-xl font-semibold ${TINT[k]}`}>{w.n === null ? (locale === 'ar' ? '؟' : '?') : n(w.n)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold leading-snug text-ink">{w.line}</span>
                    <span className="mt-0.5 block text-md leading-relaxed text-muted">{w.sub}</span>
                    <button type="button" onClick={() => act(k)} className="flex min-h-11 items-center text-md font-semibold text-accent sm:hidden">
                      {t(`todo.open.${k}`)}
                    </button>
                  </span>
                  <button type="button" onClick={() => act(k)} className="v-btn v-btn-ghost shrink-0 max-sm:hidden">
                    {t(`todo.open.${k}`)}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <dl className="grid grid-cols-2 gap-2.5 md:gap-3.5 xl:grid-cols-4" data-testid="report-tiles">
        <Tile label={t('tiles.leads')} value={n(r.now.leads)}>
          {compared(r.now.leads, r.before.leads)}
          {r.imported > 0 && <span className="block">{t('tiles.imported', { count: r.imported })}</span>}
        </Tile>
        <Tile label={t('tiles.won')} value={n(r.now.won)}>
          {t('tiles.ended', { count: r.now.won + r.now.lost })}
        </Tile>
        <Tile label={t('tiles.value')} value={money(r.now.value)}>
          {compared(r.now.value, r.before.value, r.before.won * 4, money)}
        </Tile>
        <Tile label={t('tiles.reply')} value={!r.now.timed ? '—' : r.now.replyHours === null ? t('tiles.noReply') : span(r.now.replyHours, locale)}>
          {!r.now.timed ? (
            t('tiles.noneYet')
          ) : r.now.replyHours === null ? (
            <span className={BAD}>{t('tiles.noReplySub')}</span>
          ) : r.before.replyHours !== null ? (
            <span className={late === 'slower' ? BAD : late === 'faster' ? GOOD : ''}>{t('tiles.was', { period, value: span(r.before.replyHours, locale) })}</span>
          ) : (
            t('tiles.half')
          )}
        </Tile>
      </dl>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <section className={BOX} data-testid="report-members">
          <h2 className={HEAD}>{t('members.title')}</h2>
          {r.members.length === 0 ? (
            <p className={SUB}>{t('members.empty')}</p>
          ) : (
            <>
              <p className={SUB}>{t('members.sub')}</p>
              <table className="mt-2 w-full">
                <thead>
                  <tr className="text-sm text-muted">
                    <th className="py-2 text-start font-normal">{t('members.who')}</th>
                    <th className="px-3 py-2 text-start font-normal">{t('members.reply')}</th>
                    <th className="py-2 text-start font-normal">{t('members.waiting')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {members.map((m) => {
                    const name = m.person ? m.person.name || m.person.email : t('members.nobody');
                    return (
                      <tr key={m.person?.id ?? 'none'}>
                        <td className="w-full max-w-0 py-2.5">
                          <span className="flex min-w-0 items-center gap-2.5">
                            {m.person ? <Avatar user={m.person} size={34} /> : <span aria-hidden className="h-[34px] w-[34px] shrink-0 rounded-full border border-dashed border-line-strong" />}
                            <span className="min-w-0">
                              <span className="block truncate text-md font-medium text-ink">{name}</span>
                              <span className="block truncate text-sm text-muted">{t('count.leads', { count: m.leads })}</span>
                            </span>
                          </span>
                        </td>
                        <td className={`px-3 py-2.5 text-md ${m.replyHours !== null ? 'whitespace-nowrap font-semibold text-ink' : `min-w-[92px] leading-snug ${m.timed ? BAD : 'text-muted'}`}`}>
                          {m.replyHours !== null ? span(m.replyHours, locale) : m.timed ? t('members.never') : m.leads ? t('members.young') : '—'}
                        </td>
                        <td className="whitespace-nowrap py-2.5">
                          {m.waiting > 0 ? (
                            <button type="button" onClick={() => setList({ key: 'waiting', member: m.person?.id ?? 'none', name })} aria-label={t('members.open', { name })} className={`v-hit tabular inline-flex min-w-9 items-center justify-center rounded-[9px] px-2.5 py-0.5 text-md font-semibold ${m.waiting > 2 ? TINT.waiting : TINT.quiet}`}>
                              {n(m.waiting)}
                            </button>
                          ) : (
                            <span className="text-md text-muted">{t('members.none')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {r.members.length > MEMBERS && (
                <button type="button" onClick={() => setEveryone((x) => !x)} aria-expanded={everyone} className="mt-1 flex min-h-11 items-center text-md font-semibold text-accent">
                  {t(everyone ? 'members.less' : 'members.all')}
                </button>
              )}
            </>
          )}
        </section>

        <section className={BOX} data-testid="report-sources">
          <h2 className={HEAD}>{t('sources.title')}</h2>
          {r.sources.length === 0 ? (
            <p className={SUB}>{t('sources.empty')}</p>
          ) : (
            <>
              <p className={SUB}>{t('sources.sub')}</p>
              <ul className="mt-2 space-y-4 pt-1">
                {r.sources.map((s) => (
                  <li key={s.source}>
                    <div className="flex items-baseline gap-x-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="me-2 text-md font-semibold text-ink">{t(`sources.${s.source}`)}</span>
                        <span className="inline-block text-sm text-muted">{[t('count.leads', { count: s.leads }), s.won ? t('count.deals', { count: s.won }) : ''].filter(Boolean).join(locale === 'ar' ? '، ' : ', ')}</span>
                      </span>
                      {s.value > 0 && <span className="tabular shrink-0 text-md font-semibold text-ink">{money(s.value)}</span>}
                    </div>
                    <Bar part={(bySale ? s.value : s.leads) / widest} />
                  </li>
                ))}
              </ul>
              {few.length > 0 && <p className="mt-4 text-sm leading-relaxed text-muted">{few === 'all' ? t('sources.fewAll') : t('sources.few', { names: formatList(few.map((s) => t(`sources.${s}`)), locale), n: n(FEW_LEADS) })}</p>}
            </>
          )}
        </section>

        <OccasionPanel r={r} onCost={() => setCost(true)} onAdd={() => void authFetch<Occasion[]>('/orgs/occasions').then(setOccasions, (e) => setError((e as Error).message))} />

        <section className={BOX} data-testid="report-lost">
          <h2 className={HEAD}>{t('lost.title')}</h2>
          <p className={SUB}>
            {t('lost.sub', { count: r.now.lost })} {slow > 0 && t('lost.slow', { count: slow })}
          </p>
          {r.lost.length === 0 ? (
            <p className="mt-2 text-md leading-relaxed text-muted">{t('lost.empty')}</p>
          ) : (
            <ul className="mt-2 space-y-4 pt-1">
              {r.lost.map((x) => (
                <li key={x.reason ?? 'none'}>
                  <div className="flex items-baseline gap-3">
                    <span className={`min-w-0 flex-1 text-md ${x.reason ? 'font-medium text-ink' : 'text-muted'}`}>
                      {t(`lost.${x.reason ?? 'none'}`)}
                      {!x.reason && r.todo.unexplained.count > 0 && (
                        <button type="button" onClick={() => setList({ key: 'unexplained' })} className="v-hit ms-3 font-semibold text-accent">
                          {t('ask.add')}
                        </button>
                      )}
                    </span>
                    <span className="tabular text-md font-semibold text-ink">{n(x.count)}</span>
                  </div>
                  <Bar part={x.count / mostLost} tone={x.reason === 'SLOW' ? 'bg-[#c2412d]' : x.reason ? 'bg-accent' : 'bg-ink/25'} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={`${BOX} gap-6 md:flex md:items-center`} data-testid="report-forecast">
        <div className="min-w-0 flex-1">
          <h2 className={HEAD}>{t('forecast.title')}</h2>
          <p className={SUB}>
            {r.forecast.open.value === 0
              ? t('forecast.none')
              : r.forecast.expected === null
                ? t('forecast.early', { n: n(FEW_DEALS), have: n(r.forecast.year.closed) })
                : t('forecast.sub', { deals: t('count.deals', { count: r.forecast.open.count }), value: money(r.forecast.open.value), won: n(r.forecast.year.won), closed: n(r.forecast.year.closed) })}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {r.forecast.expected !== null && t('forecast.note')}{' '}
            {r.forecast.open.unvalued > 0 && (
              <button type="button" onClick={() => setList({ key: 'unvalued' })} className="v-hit font-semibold text-accent">
                {t('forecast.unvalued', { count: r.forecast.open.unvalued })}
              </button>
            )}
          </p>
        </div>
        {r.forecast.expected !== null && r.forecast.expected > 0 && <p className="tabular mt-3 shrink-0 text-3xl font-semibold text-ink md:mt-0">{t('forecast.about', { value: money(roughly(r.forecast.expected)) })}</p>}
      </section>

      <PeopleSheet
        list={list}
        onClose={(changed) => {
          setList(null);
          if (changed) void load();
        }}
      />
      <OccasionsSheet
        open={!!occasions}
        onClose={() => setOccasions(null)}
        occasions={occasions ?? []}
        canManage
        onChanged={async () => {
          setOccasions(await authFetch<Occasion[]>('/orgs/occasions'));
          await load();
        }}
      />
      <CostSheet
        open={cost}
        occasion={r.occasion}
        onClose={() => setCost(false)}
        onSaved={() => {
          setCost(false);
          void load();
        }}
      />
    </div>
  );
}

function Tile({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="v-panel !px-4 !py-4 md:!px-5">
      <dt className="text-md leading-snug text-muted">{label}</dt>
      <dd>
        <span className="tabular mt-0.5 block text-2xl font-semibold leading-snug text-ink md:text-3xl">{value}</span>
        <span className="mt-0.5 block text-sm leading-relaxed text-muted">{children}</span>
      </dd>
    </div>
  );
}

function Bar({ part, tone = 'bg-accent' }: { part: number; tone?: string }) {
  return (
    <span aria-hidden className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-ink/[0.09]">
      <span className={`block h-full rounded-full ${tone}`} style={{ width: `${part > 0 ? Math.max(2, part * 100) : 0}%` }} />
    </span>
  );
}

/** The last occasion's money: what it cost, what it has brought, and what may still come. */
function OccasionPanel({ r, onCost, onAdd }: { r: CompanyReport; onCost: () => void; onAdd: () => void }) {
  const { t } = useTranslation('company');
  const { locale } = useLocale();
  const range = useOccasionRange();
  const o = r.occasion;
  const money = (v: number) => pounds(v, locale);
  if (!o)
    return (
      <section className={BOX} data-testid="report-occasion">
        <h2 className={HEAD}>{t('occasion.title')}</h2>
        <p className={SUB}>{t('occasion.empty')}</p>
        <button type="button" onClick={onAdd} className="v-btn v-btn-ghost mt-4">
          {t('occasion.addOccasion')}
        </button>
      </section>
    );
  const back = perPound(o.won.value, o.cost);
  const of = (x: { count: number; value: number }) => t('occasion.from', { value: money(x.value), deals: t('count.deals', { count: x.count }) });
  const rows: [string, React.ReactNode][] = [
    ...(o.cost !== null
      ? ([
          [
            t('occasion.cost'),
            <span key="c">
              {money(o.cost)}{' '}
              <button type="button" onClick={onCost} className="v-hit ms-2 font-medium text-accent">
                {t('occasion.edit')}
              </button>
            </span>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    [t('occasion.leads'), o.leads && o.cost ? t('occasion.per', { leads: t('count.leads', { count: o.leads }), cost: money(Math.round(o.cost / o.leads)) }) : t('count.leads', { count: o.leads })],
    [t('occasion.won'), o.won.count ? of(o.won) : t('occasion.nothing')],
    [t('occasion.open'), o.open.count ? of(o.open) : t('occasion.none')],
  ];
  return (
    <section className={BOX} data-testid="report-occasion">
      <h2 className={HEAD}>{t('occasion.title')}</h2>
      <p className={SUB}>
        {o.name}
        {locale === 'ar' ? '، ' : ', '}
        {range(o)}
      </p>
      {back !== null ? (
        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-2.5">
          <span className="tabular text-4xl font-semibold text-ink">{formatNumber(back, locale)}</span>
          <span className="text-md font-medium text-ink">{t('occasion.ratio')}</span>
        </p>
      ) : (
        o.cost === null && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <button type="button" onClick={onCost} className="v-btn">
              {t('occasion.add')}
            </button>
            <span className="text-md text-muted">{t('occasion.missing')}</span>
          </div>
        )
      )}
      <dl className="mt-3 divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[116px_minmax(0,1fr)] gap-2.5 py-2.5 text-md">
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium leading-relaxed text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {t('occasion.note')}{' '}
        <Link href={`/analytics/events/${o.id}`} className="v-hit font-semibold text-accent">
          {t('occasion.full')}
        </Link>
      </p>
    </section>
  );
}

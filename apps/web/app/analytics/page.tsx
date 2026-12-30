'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { authFetch, getToken, type Card, type Me, type Member } from '@/lib/client';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatDate, formatNumber } from '@/lib/format';
import { change, formatChange, numbersPath, rangeQuery, shareOf, startOf, type Did, type Measure, type Numbers } from '@/lib/analytics';
import { type Stage } from '@/lib/crm';
import { kindOf, shortName } from '@/lib/link-kinds';
import type { LeadSummary } from '@/lib/lead-lists';
import { paymentBrand } from '@/lib/paymentBrands';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { BrandTile } from '@/components/brand/BrandTile';
import { PaymentBrandLogo } from '@/components/brand/PaymentBrandLogo';
import AppShell from '@/components/AppShell';
import { DayBars } from '@/components/charts/DayBars';
import { markersFor, occasionOn, type Occasion } from '@/lib/occasions';
import { BarList, PANEL, PanelEmpty, PanelHeader } from '@/components/analytics/parts';
import { CardsView } from '@/components/analytics/CardsView';
import { ChipsView } from '@/components/analytics/ChipsView';
import { TeamView } from '@/components/analytics/TeamView';
import { CompanyView } from '@/components/analytics/CompanyView';
import { REPORT_PERIODS, type ReportDays } from '@/lib/company-report';
import { Icon } from '@/components/Icon';
import { LeadsView } from '@/components/analytics/LeadsView';
import { can } from '@/lib/permissions';
import { isVia } from '@/lib/visit-source';

type Period = 7 | 14 | 30 | 90;
type View = 'company' | 'overview' | 'cards' | 'chips' | 'team' | 'leads';
type Metric = Did;

const PERIODS: Period[] = [7, 14, 30, 90];
const VIEWS: View[] = ['company', 'overview', 'cards', 'chips', 'team', 'leads'];
const METRICS: Metric[] = ['VIEW', 'SAVE', 'LEFT', 'CLICK', 'NFC_SCAN'];

/** Taps on one kind of button, as /analytics/links counts them. */
interface Tapped {
  type: string;
  platform: string | null;
  url: string | null;
  /** Different people who pressed it. */
  people: number;
}
interface TopCard {
  cardId: string;
  /** null when the card has since been deleted. */
  slug: string | null;
  /** Different people who opened it. */
  people: number;
}
interface Referrer {
  referrer: string;
  /** Different people who came that way. */
  people: number;
}
interface PeriodData {
  n: Numbers;
  top: TopCard[];
  refs: Referrer[];
  taps: Tapped[];
  /** The leads that came in during the period. */
  came: LeadSummary | null;
}

/** "https://www.linkedin.com/feed" → "linkedin.com"; anything unparseable is shown as sent. */
function referrerHost(ref: string): string {
  try {
    return new URL(ref).hostname.replace(/^www\./, '');
  } catch {
    return ref;
  }
}

export default function AnalyticsPage() {
  const router = useRouter();
  const { t } = useTranslation('analytics');

  // null until chosen: whoever runs a team starts with the company's report, everyone else with the overview.
  const [view, setView] = useState<View | null>(null);
  /** Whether there is a company to report on, and this person sees it. null until known. */
  const [runs, setRuns] = useState<boolean | null>(null);
  const [span, setSpan] = useState<ReportDays>(30);
  const [period, setPeriod] = useState<Period>(14);
  const [metric, setMetric] = useState<Metric>('VIEW');
  const [data, setData] = useState<PeriodData | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  /** Every lead so far, by card. */
  const [leadsByCard, setLeadsByCard] = useState<Record<string, number> | null>(null);
  const [stages, setStages] = useState<(Stage & { isWon?: boolean })[]>([]);
  // null until known: the Team view only exists when several people share the workspace.
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [error, setError] = useState('');

  const from = useMemo(() => startOf(period), [period]);

  // The tab lives in the address so a view can be linked to and survives a reload.
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get('view') as View | null;
    if (v && VIEWS.includes(v)) setView(v);
  }, []);
  function chooseView(next: View) {
    setView(next);
    const url = new URL(window.location.href);
    if (next === (runs ? 'company' : 'overview')) url.searchParams.delete('view');
    else url.searchParams.set('view', next);
    window.history.replaceState(null, '', url);
  }

  // Things that do not depend on the period.
  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    authFetch<Card[]>('/cards').then(setCards).catch(() => setCards([]));
    authFetch<LeadSummary>('/leads/summary').then((x) => setLeadsByCard(x.byCard)).catch(() => setLeadsByCard({}));
    authFetch<(Stage & { isWon?: boolean })[]>('/leads/stages').then(setStages).catch(() => setStages([]));
    // How many people the numbers cover: only those whose role shows the team see it.
    authFetch<Me>('/auth/me')
      .then((me) => {
        setRuns(can(me, 'analytics') && me.workspaceKind === 'TEAM');
        return can(me, 'people') ? authFetch<Member[]>('/orgs/members').then((m) => setMemberCount(m.length)) : setMemberCount(0);
      })
      .catch(() => {
        setMemberCount(0);
        setRuns((r) => r ?? false);
      });
    authFetch<Occasion[]>('/orgs/occasions').then(setOccasions).catch(() => setOccasions([]));
  }, [router]);

  const teamAvailable = (memberCount ?? 0) > 1;
  // A link to a view this workspace has not got lands on the first it has.
  const wanted: View | null = view === 'company' && runs === false ? 'overview' : view === 'team' && memberCount !== null && !teamAvailable ? 'overview' : view;
  const shown: View | null = wanted ?? (runs === null ? null : runs ? 'company' : 'overview');
  const measured = shown !== null && shown !== 'company';

  // Everything measured over the chosen period, plus the period before it.
  useEffect(() => {
    if (!getToken() || !measured) return;
    const cur = rangeQuery(from, new Date());
    let alive = true;
    setData(null);
    Promise.all([
      // Every number and its days in one answer, counted together.
      authFetch<Numbers>(numbersPath(period)),
      authFetch<TopCard[]>('/analytics/top-cards' + cur).catch(() => []),
      authFetch<Referrer[]>('/analytics/referrers' + cur).catch(() => []),
      authFetch<Tapped[]>('/analytics/links' + cur).catch(() => []),
      authFetch<LeadSummary>(`/leads/summary?from=${encodeURIComponent(from.toISOString())}`).catch(() => null),
    ])
      .then(([n, top, refs, taps, came]) => {
        if (!alive) return;
        setData({ n, top, refs, taps, came });
        setError('');
      })
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
  }, [from, period, measured]);

  /** The period's numbers, day by day, as a spreadsheet. */
  function exportCsv() {
    if (!data) return;
    const { keys, daily } = data.n;
    const types: Did[] = ['VIEW', 'CLICK', 'SAVE', 'SHARE', 'NFC_SCAN', 'LEFT'];
    const header = [t('csv.day'), ...types.flatMap((type) => [t('csv.people', { what: t(`metrics.${type}`) }), t('csv.times', { what: t(`metrics.${type}`) })]), t('metrics.LEADS')];
    const rows = keys.map((day, i) => [day, ...types.flatMap((type) => [daily.people[type][i], daily.times[type][i]]), daily.leads[i]]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    // The byte-order mark makes spreadsheet apps read Arabic headers correctly.
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vertex-analytics-${keys[0]}-${keys[keys.length - 1]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const views: { id: View; label: string }[] = VIEWS.filter((v) => (v !== 'team' || teamAvailable) && (v !== 'company' || runs)).map((id) => ({ id, label: id === 'company' ? t('company:tab') : t(`views.${id}`) }));

  return (
    <AppShell
      title={t('title')}
      fluid
      action={
        <div className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto">
          <div role="radiogroup" aria-label={t('period.label')} className="flex gap-1.5">
            {shown === 'company'
              ? REPORT_PERIODS.map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={span === p} onClick={() => setSpan(p)} className="v-pick max-md:!px-3 md:bg-transparent">
                    {t(`company:days.${p}`)}
                  </button>
                ))
              : PERIODS.map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={period === p} onClick={() => setPeriod(p)} className="v-pick max-md:!px-3 md:bg-transparent">
                    {t(`period.d${p}`)}
                  </button>
                ))}
          </div>
          {shown === 'company' ? (
            <Link href={`/analytics/report?days=${span}`} className="v-btn v-btn-ghost shrink-0">
              <Icon name="download" size={17} /> {t('company:pdf')}
            </Link>
          ) : (
            <ActionMenu bordered label={t('more')} items={[{ key: 'csv', label: t('export'), icon: 'download', onSelect: exportCsv }]} />
          )}
        </div>
      }
    >
      <nav role="tablist" aria-label={t('views.label')} className="no-scrollbar -mx-5 flex gap-6 overflow-x-auto border-b border-line px-5 max-md:-mt-2 md:mx-0 md:px-0">
        {views.map((v) => {
          const active = shown === v.id;
          return (
            <button key={v.id} role="tab" aria-selected={active} onClick={() => chooseView(v.id)} className={`relative flex min-h-11 min-w-11 shrink-0 items-center justify-center text-md transition-colors ${active ? 'font-semibold text-ink' : 'text-muted hover:text-ink'}`}>
              {v.label}
              {active && <span className="absolute inset-x-0 -bottom-px h-[2.5px] rounded-full bg-ink" />}
            </button>
          );
        })}
      </nav>

      {error && measured && (
        <div role="alert" className="mt-4 rounded-[16px] bg-red-500/[0.08] px-4 py-3 text-md text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="mt-4 md:mt-5">
        {shown === null && <div className="v-skeleton h-64 w-full rounded-[24px]" />}
        {shown === 'company' && runs && <CompanyView days={span} onEmpty={() => view === null && setView('overview')} />}
        {shown === 'overview' && <OverviewView data={data} cards={cards} metric={metric} onMetric={setMetric} onView={chooseView} occasions={occasions} />}
        {shown === 'cards' && <CardsView cards={cards} leads={leadsByCard} />}
        {shown === 'chips' && <ChipsView from={from} people={data?.n.now.people.NFC_SCAN ?? null} />}
        {shown === 'team' && (memberCount === null ? <div className="v-skeleton h-64 w-full rounded-[24px]" /> : <TeamView from={from} />)}
        {shown === 'leads' && <LeadsView summary={data?.came ?? null} stages={stages} />}
      </div>
    </AppShell>
  );
}

/* ------------------------------------------------------------------------- */

function OverviewView({
  data,
  cards,
  metric,
  onMetric,
  onView,
  occasions,
}: {
  data: PeriodData | null;
  cards: Card[];
  metric: Metric;
  onMetric: (m: Metric) => void;
  onView: (v: View) => void;
  occasions: Occasion[];
}) {
  const { t } = useTranslation('analytics');
  const { locale } = useLocale();
  const fmt = (n: number) => formatNumber(n, locale);
  const day = (key: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => formatDate(`${key}T12:00:00Z`, locale, opts);

  if (!data) {
    return (
      <div role="status" aria-label={t('common:states.loading')} className="space-y-5">
        <div className="v-skeleton h-[330px] w-full rounded-[24px]" />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="v-skeleton h-72 rounded-[24px]" />
          <div className="v-skeleton h-72 rounded-[24px]" />
        </div>
      </div>
    );
  }

  const { keys, now, before, daily } = data.n;
  const value = now.people[metric];
  const times = now.times[metric];
  const pct = change(value, before.people[metric]);
  // Ninety days are read as weeks; fewer, as days.
  const weeks = data.n.weeks ?? null;
  const bars = weeks ? weeks.map((w) => w.people[metric]) : daily.people[metric];
  const weekOf = (i: number) => (weeks ? weeks.findIndex((w) => keys[i]! <= w.to) : i);
  const markers = markersFor(occasions, keys).map((m) => ({ ...m, from: weekOf(m.from), to: weekOf(m.to) }));
  const best = bars.indexOf(Math.max(...bars));
  const during = weeks ? undefined : occasionOn(occasions, keys[best]!)?.occasion.name;
  const high = weeks ? t('bestWeek', { day: day(weeks[best]!.from) }) : during ? t('bestDuring', { day: day(keys[best]!), occasion: during }) : t('best', { day: day(keys[best]!) });
  const did = (m: Metric, of: Measure) => t(`times.${m}`, { count: of.times[m], value: fmt(of.times[m]) });
  const under = [
    times > value ? did(metric, now) : '',
    pct === null ? '' : t('against', { pct: `\u2066${formatChange(pct)}\u2069` }),
    high,
  ].filter(Boolean);

  // Buttons of one kind together (three WhatsApp numbers are WhatsApp), by their own logos.
  const tapped = new Map<string, { label: string; mark: React.ReactNode; count: number }>();
  for (const x of data.taps) {
    const kind = x.type === 'PAYMENT' ? null : kindOf({ type: x.type, config: { url: x.url ?? '' } });
    const key = kind?.key ?? `pay-${x.platform}`;
    const had = tapped.get(key);
    if (had) had.count += x.people;
    else
      tapped.set(key, {
        label: kind ? shortName(kind, locale) : (paymentBrand(x.platform ?? '').label),
        mark: kind ? <BrandTile icon={kind.icon} color={kind.color} size={40} radius={11} /> : <PaymentBrandLogo platform={x.platform ?? ''} size={40} />,
        count: x.people,
      });
  }
  const taps = [...tapped].sort((a, b) => b[1].count - a[1].count).slice(0, 6);

  const cardById = new Map(cards.map((c) => [c.id, c]));
  const cardName = (c: Card) => ((c.vcardData?.fullName as string) || '').trim() || `/c/${c.slug}`;
  const refTotal = data.refs.reduce((s, r) => s + r.people, 0);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="v-panel" data-testid="stats-days">
        <h2 className="flex flex-wrap items-baseline gap-x-2.5 text-2xl font-semibold text-ink">
          <span className="tabular text-4xl">{fmt(value)}</span> {t(`did.${metric}`)}
        </h2>
        {value > 0 ? (
          <>
            <p className="mt-1 text-md text-muted">{under.join(locale === 'ar' ? '، ' : ' · ')}</p>
            <div className="mt-4">
              <DayBars
                values={bars}
                labels={weeks ? weeks.map((w) => day(w.from, { day: 'numeric', month: 'numeric' })) : keys.map((k) => fmt(Number(k.slice(8))))}
                names={weeks ? weeks.map((w) => t('week', { from: day(w.from), to: day(w.to) })) : keys.map((k) => day(k, { weekday: 'long', day: 'numeric', month: 'long' }))}
                label={t(`metrics.${metric}`)}
                height={250}
                markers={markers}
              />
            </div>
            {bars.reduce((a, b) => a + b, 0) > value && <p className="mt-3 text-sm text-muted">{t(weeks ? 'onceWeeks' : 'once')}</p>}
          </>
        ) : (
          <div className="py-8">
            <p className="max-w-md text-md leading-relaxed text-muted">{t('metrics.noActivity')}</p>
            <div className="mt-4 flex flex-wrap gap-2 max-md:[&_a]:bg-surface">
              <Link href="/meet" className="v-btn v-btn-ghost">
                {t('metrics.emptyShare')}
              </Link>
              <Link href="/tags" className="v-btn v-btn-ghost">
                {t('metrics.emptyChip')}
              </Link>
            </div>
          </div>
        )}
      </section>

      <section className={PANEL}>
          <PanelHeader title={t('did.title')} />
          <BarList rows={METRICS.map((m) => ({ key: m, label: <span className="inline-block first-letter:uppercase">{t(`did.${m}`)}</span>, value: now.people[m], aside: now.times[m] > now.people[m] ? did(m, now) : undefined, onPick: () => onMetric(m), picked: m === metric }))} />
        </section>
      </div>

      <div className={`grid items-start gap-5 lg:grid-cols-2 ${cards.length > 1 ? 'xl:grid-cols-3' : ''}`}>
        <section className={PANEL} data-testid="stats-tapped">
          <PanelHeader title={t('tapped.title')} />
          {taps.length === 0 ? <PanelEmpty>{t('tapped.empty')}</PanelEmpty> : <BarList rows={taps.map(([key, x]) => ({ key, label: x.label, mark: x.mark, value: x.count }))} />}
        </section>

        <section className={PANEL}>
          <PanelHeader title={t('sources.title')} />
          {data.refs.length === 0 ? (
            <PanelEmpty>{t('sources.empty')}</PanelEmpty>
          ) : (
            <BarList
              rows={data.refs.map((r) => ({
                key: r.referrer,
                label: r.referrer === 'direct' || isVia(r.referrer) ? t(`sources.${r.referrer}`) : <span dir="ltr">{referrerHost(r.referrer)}</span>,
                value: r.people,
                aside: `${fmt(Math.round(shareOf(r.people, refTotal)))}%`,
              }))}
            />
          )}
        </section>

        {cards.length > 1 && (
          <section className={PANEL}>
            <PanelHeader
              title={t('topCards.title')}
              action={
                <button type="button" onClick={() => onView('cards')} className="v-hit text-md font-medium text-accent">
                  {t('topCards.all')}
                </button>
              }
            />
            {data.top.length === 0 ? (
              <PanelEmpty>{t('topCards.empty')}</PanelEmpty>
            ) : (
              <BarList
                rows={data.top.slice(0, 5).map((row) => {
                  const card = cardById.get(row.cardId);
                  return {
                    key: row.cardId,
                    href: card ? `/cards/${card.id}` : undefined,
                    label: card ? cardName(card) : row.slug ? `/c/${row.slug}` : t('deletedCard'),
                    value: row.people,
                    aside: t('topCards.leads', { count: data.came?.byCard[row.cardId] ?? 0 }),
                  };
                })}
              />
            )}
          </section>
        )}
      </div>
    </div>
  );
}

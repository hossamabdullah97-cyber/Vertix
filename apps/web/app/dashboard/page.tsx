'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { authFetch, getToken, getActiveOrgId, type Card as CardType, type NfcTag, type Member, type Me } from '@/lib/client';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatDate, formatNumber, formatRelativeTime } from '@/lib/format';
import { Icon } from '@/components/Icon';
import { DayBars } from '@/components/charts/DayBars';
import { OccasionsSheet } from '@/components/occasions/OccasionsSheet';
import { markersFor, occasionOn, type Occasion } from '@/lib/occasions';
import AppShell from '@/components/AppShell';
import { ShareFirst } from '@/components/home/ShareFirst';
import { MyCard, NoCard } from '@/components/home/MyCard';
import { Onboarding } from '@/components/home/Onboarding';
import { GoalsPanel } from '@/components/goals/GoalsPanel';
import { LeadRow } from '@/components/crm/LeadRow';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { useOnboarding } from '@/lib/onboarding';
import { eventSeries, periodWindows, rangeQuery, type Overview, type Point } from '@/lib/analytics';
import { dueWhen, isOverdue, meetingWhen, type Lead, type Stage, type Task } from '@/lib/crm';
import { leadPagePath, type LeadPage, type LeadSummary } from '@/lib/lead-lists';
import { useShortcut } from '@/lib/shortcuts';
import { PushPrompt } from '@/components/notifications/PushPrompt';
import { can } from '@/lib/permissions';

interface ApprovalRequest {
  id: string;
  title: string;
  type: string;
  status: string;
  requester: { name: string; email: string };
  createdAt: string;
}

interface AuditLog {
  id: string;
  action: string;
  targetType: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor: { name: string | null; email: string } | null;
}

/** Home counts the last two weeks: enough to see a pattern, short enough to read each day. */
const DAYS = 14;
/** As many leads as are read at a glance. */
const ROWS = 5;

/** "org.branding_updated" → "Branding updated". */
function humanizeAction(action: string) {
  const last = action.split('.').pop() ?? action;
  const words = last.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What Home last showed, per workspace; a sign-out or a workspace switch reloads the page, which clears it. */
type HomeState = {
  me: Me | null;
  cards: CardType[];
  tags: NfcTag[];
  leads: Lead[];
  summary: LeadSummary | null;
  stages: Stage[];
  tasks: Task[];
  members: Member[];
  approvals: ApprovalRequest[];
  auditLogs: AuditLog[];
  ov: Overview | null;
  ts: Point[];
  occasions: Occasion[];
};
const EMPTY: HomeState = { me: null, cards: [], tags: [], leads: [], summary: null, stages: [], tasks: [], members: [], approvals: [], auditLogs: [], ov: null, ts: [], occasions: [] };
let homeCache: { orgId: string | null; state: HomeState } | null = null;

export default function HomePage() {
  const router = useRouter();
  const { t } = useTranslation('dashboard');
  useShortcut('n', t('nav:shortcuts.newCard'), () => router.push('/cards?new=1'));
  const { locale } = useLocale();
  // Coming back to Home in the same workspace starts from what it showed last time.
  const [known] = useState(() => (homeCache && homeCache.orgId === getActiveOrgId() ? homeCache.state : null));
  const [home, setHome] = useState<HomeState>(known ?? EMPTY);
  const [loading, setLoading] = useState(!known);
  const [measured, setMeasured] = useState(!!known?.ov);
  const [error, setError] = useState('');
  const [showOccasions, setShowOccasions] = useState(false);
  const fill = useCallback((patch: Partial<HomeState> | ((h: HomeState) => Partial<HomeState>)) => setHome((h) => ({ ...h, ...(typeof patch === 'function' ? patch(h) : patch) })), []);
  const { me, cards, tags, leads, summary, stages, tasks, members, approvals, auditLogs, ov, ts, occasions } = home;

  // The guide, worked out by the API; hiding it is kept on the account, for every device.
  const guide = useOnboarding();
  // Whole UTC days ending today.
  const days = useMemo(() => periodWindows(DAYS), []);

  const loadOccasions = useCallback(() => authFetch<Occasion[]>('/orgs/occasions').then((o) => fill({ occasions: o }), () => undefined), [fill]);
  const load = useCallback(async () => {
    const orgId = getActiveOrgId();
    const or = <T,>(path: string, empty: T) => authFetch<T>(path).catch(() => empty);
    try {
      // The account and its lists together: none of them waits for another.
      const who = authFetch<Me>('/auth/me');
      const range = rangeQuery(days.from, new Date());
      void Promise.all([or<Overview | null>('/analytics/overview' + range, null), or<Point[]>('/analytics/timeseries' + range, [])]).then(([o, s]) => {
        fill({ ov: o, ts: s });
        setMeasured(true);
      });
      const [m, c, s, w, st] = await Promise.all([who, or<CardType[]>('/cards', []), or<LeadSummary | null>('/leads/summary', null), or<LeadPage | null>(leadPagePath({ waiting: true }, ROWS), null), or<Stage[]>('/leads/stages', [])]);
      // Nobody waiting: the latest ones instead, wherever they stand.
      const latest = !w?.items.length && s?.total ? await or<LeadPage | null>(leadPagePath({}, ROWS), null) : null;
      fill({ me: m, cards: c, summary: s, stages: st, leads: w?.items.length ? w.items : (latest?.items ?? []) });
      setLoading(false);
      if (!orgId) return;
      void loadOccasions();
      // Each part of the workspace for those whose role shows it (lib/permissions):
      // a member sees their own work, a manager the team, an admin the log too.
      const orgOnly = <T,>(path: string, allowed: boolean) => (allowed ? or<T[]>(path, []) : Promise.resolve([] as T[]));
      const [tg, tk, mem, app, logs] = await Promise.all([
        or<NfcTag[]>('/nfc/tags', []),
        or<Task[]>('/tasks', []),
        orgOnly<Member>('/orgs/members', can(m, 'people')),
        orgOnly<ApprovalRequest>('/orgs/approvals', can(m, 'cards')),
        orgOnly<AuditLog>('/orgs/audit-logs', can(m, 'workspace', 'full') && m.workspaceKind !== 'PERSONAL'),
      ]);
      fill({ tags: tg, tasks: tk, members: mem, approvals: app, auditLogs: logs });
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }, [days, fill, loadOccasions]);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    void load();
  }, [router, load]);
  useEffect(() => {
    if (!loading && !error) homeCache = { orgId: getActiveOrgId(), state: home };
  }, [loading, error, home]);

  // Both answer at once and put things back if the API refuses.
  const resolveApproval = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    const before = approvals;
    fill({ approvals: approvals.map((a) => (a.id === id ? { ...a, status } : a)) });
    try {
      await authFetch(`/orgs/approvals/${id}/resolve`, { method: 'PATCH', body: JSON.stringify({ status, comment: `${status} from the home page` }) });
    } catch (e) {
      fill({ approvals: before });
      setError((e as Error).message);
    }
  };
  const doneTask = async (id: string) => {
    const set = (completed: boolean) => fill((h) => ({ tasks: h.tasks.map((x) => (x.id === id ? { ...x, completed } : x)) }));
    set(true);
    try {
      await authFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ completed: true }) });
    } catch (e) {
      set(false);
      setError((e as Error).message);
    }
  };

  const onboardingSteps = useMemo(
    () =>
      // Finished once, it stays out of the way.
      guide.view && !guide.view.completedAt
        ? guide.view.steps.map((step) => ({
            id: step.id,
            label: t(`onboarding.steps.${step.id}.label`),
            desc: t(`onboarding.steps.${step.id}.desc`),
            completed: step.done,
            link: step.href,
            linkText: t(`onboarding.steps.${step.id}.link`),
          }))
        : [],
    [guide.view, t],
  );
  const onboarding = <Onboarding steps={onboardingSteps} visible={!guide.view?.dismissed} onToggle={() => void guide.update({ dismissed: !guide.view?.dismissed })} t={t} />;

  const fmt = (n: number) => formatNumber(n, locale);
  const comma = locale === 'ar' ? '، ' : ', ';
  const menu = (
    <ActionMenu
      bordered
      label={t('home.more')}
      items={[
        { key: 'card', label: t('newCard'), icon: 'plus', href: '/cards?new=1' },
        { key: 'occasions', label: t('occasions.button'), icon: 'calendar', onSelect: () => setShowOccasions(true) },
      ]}
    />
  );
  const action = (
    <div className="flex gap-2">
      {menu}
      <Link href="/meet" className="v-btn">
        {t('meet')}
      </Link>
    </div>
  );

  if (loading) {
    return (
      <AppShell title={t('titles.command')} action={action} mobileTitle={false}>
        {/* Home's own outline: the card, who is waiting, the days. */}
        <div role="status" aria-label={t('common:states.loading')} className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <span className="v-skeleton block h-[236px] rounded-[24px] lg:order-last" />
          <div className="v-panel v-panel-bare space-y-6">
            <span className="v-skeleton block h-6 w-40 rounded-lg" />
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="flex items-center gap-4">
                <span className="flex-1 space-y-2.5">
                  <span className="v-skeleton block h-4 w-36 rounded" />
                  <span className="v-skeleton block h-3.5 w-56 max-w-full rounded" />
                </span>
                <span className="v-skeleton block h-11 w-11 rounded-[14px]" />
              </span>
            ))}
          </div>
        </div>
      </AppShell>
    );
  }

  const opened = ov?.totals.VIEW ?? 0;
  const saved = ov?.totals.SAVE ?? 0;
  const left = eventSeries(ts, days.keys, 'LEADS').reduce((a, b) => a + b, 0);
  const activity = Object.values(ov?.totals ?? {}).reduce((a, b) => a + b, 0);
  const total = summary?.total ?? 0;
  const waiting = summary?.waiting ?? 0;

  // A brand-new workspace has nothing to count yet: Home is the setup steps until a card goes out.
  const liveCards = cards.filter((c) => c.isPublished);
  const mine = (list: CardType[]) => list.find((c) => c.ownerId === me?.sub) ?? list[0];
  // Their own card first, a live one before a draft.
  const myCard = mine(liveCards) ?? mine(cards);
  const fresh = !liveCards.length && total === 0 && activity === 0;
  // Live, but nobody has answered yet (a view or two is often the owner's own):
  // the card and the ways to send it, rather than a page of zeros.
  const quiet = !!liveCards.length && total === 0;
  const early = quiet && measured && opened < 5 && !ov?.totals.NFC_SCAN && saved === 0;
  const numbers = !fresh && !early && (!quiet || measured);

  const perDay = eventSeries(ts, days.keys, 'VIEW');
  const best = perDay.indexOf(Math.max(...perDay));
  const bestDay = formatDate(`${days.keys[best]}T12:00:00Z`, locale, { day: 'numeric', month: 'long' });
  const bestOccasion = occasionOn(occasions, days.keys[best]!)?.occasion.name;
  const live = can(me, 'analytics') || me?.isSuperAdmin ? occasionOn(occasions, new Date().toISOString().slice(0, 10)) : null;

  const pendingApprovals = approvals.filter((a) => a.status === 'PENDING');
  const unlinked = tags.filter((tg) => !tg.cardId && tg.status !== 'DISABLED');
  const drafts = cards.filter((c) => !c.isPublished && c.id !== myCard?.id);
  const attention = pendingApprovals.length + unlinked.length + drafts.length > 0;

  // What has an hour to it: meetings asked for on the card, and tasks due this week or late.
  const week = Date.now() + 7 * 86_400_000;
  const soon = [
    ...(summary?.meetings ?? []).map((m) => ({ key: `m-${m.lead.id}-${m.at}`, at: m.at, meeting: m, task: null })),
    ...tasks.filter((x) => !x.completed && x.dueDate && new Date(x.dueDate).getTime() < week).map((x) => ({ key: x.id, at: x.dueDate!, meeting: null, task: x })),
  ]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, 5);
  const heading = 'text-xl font-semibold text-ink';
  const quietLink = 'v-hit text-md font-medium text-accent';

  return (
    <AppShell title={t('titles.command')} action={action} mobileTitle={false}>
      <h1 className="sr-only md:hidden">{t('titles.command')}</h1>
      <div className="space-y-5">
        {error && (
          <div role="alert" className="rounded-[16px] bg-red-500/[0.08] px-4 py-3 text-md text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {/* An occasion on today: its report, live. */}
        {live && (
          <Link href={`/analytics/events/${live.occasion.id}`} className="flex items-center gap-3 rounded-[18px] bg-[#e1f5e8] px-[18px] py-3.5 text-md text-[#0f4a2a] dark:bg-[#13301f] dark:text-[#bfe8cf]">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#1a8f4c]" />
            <span className="min-w-0 flex-1">
              <b className="font-semibold">{live.occasion.name}</b> {t('eventReport.liveBanner', { day: live.day, days: live.days })}
            </span>
            <span className="shrink-0 font-semibold">{t('eventReport.openLive')}</span>
          </Link>
        )}
        {early && myCard && <ShareFirst card={myCard} views={opened > 0 ? fmt(opened) : null} />}
        {/* A new workspace starts from the setup steps; one with numbers leads with them. */}
        {(fresh || early) && onboarding}
        {!fresh && <PushPrompt />}
        {!fresh && !early && !numbers && <div role="status" aria-label={t('common:states.loading')} className="v-skeleton h-[360px] w-full rounded-[24px]" />}
        {fresh && <div className="max-w-[420px]">{myCard ? <MyCard card={myCard} opened="0" saved="0" left="0" /> : <NoCard />}</div>}

        {numbers && (
          // One column on a phone, the card first; two beside each other on a computer.
          <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="max-lg:contents lg:space-y-5">
              <section className="v-panel v-panel-bare max-lg:order-3" data-testid="home-leads">
                <div className="mb-1.5 flex items-center gap-2.5">
                  <h2 className={heading}>{t(waiting ? 'home.waiting' : 'home.latest')}</h2>
                  {waiting > 0 && <span className="tabular rounded-[9px] bg-accent px-2 py-0.5 text-md font-semibold leading-snug text-white">{fmt(waiting)}</span>}
                  {total > 0 && (
                    <Link href="/leads" className={`ms-auto ${quietLink}`}>
                      {t('home.allLeads')}
                    </Link>
                  )}
                </div>
                {leads.length === 0 ? (
                  <p className="py-2 text-md leading-relaxed text-muted">{t('home.noLeads')}</p>
                ) : (
                  <ul>
                    {leads.map((l) => (
                      <LeadRow key={l.id} lead={l} stages={stages} showStage={!waiting} onOpen={(id) => router.push(`/leads?lead=${id}`)} />
                    ))}
                  </ul>
                )}
              </section>

              <section className="v-panel max-lg:order-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className={heading}>{t(cards.length > 1 ? 'home.openedAll' : 'home.opened', { count: opened, n: fmt(opened) })}</h2>
                    <p className="mt-0.5 text-md text-muted">{!opened ? t('home.quietDays') : bestOccasion ? t('home.bestDuring', { day: bestDay, occasion: bestOccasion }) : t('home.best', { day: bestDay })}</p>
                  </div>
                  <Link href="/analytics" className={`shrink-0 ${quietLink}`}>
                    {t('home.numbers')}
                  </Link>
                </div>
                {opened > 0 && (
                  <div className="mt-3">
                    <DayBars
                      values={perDay}
                      labels={days.keys.map((k) => fmt(Number(k.slice(8))))}
                      names={days.keys.map((k) => formatDate(`${k}T12:00:00Z`, locale, { weekday: 'long', day: 'numeric', month: 'long' }))}
                      label={t('metrics.views')}
                      height={176}
                      markers={markersFor(occasions, days.keys)}
                    />
                  </div>
                )}
              </section>

              <div className="empty:hidden max-lg:order-7">
                <GoalsPanel />
              </div>

              {/* The team's own news, once there is a team. */}
              {members.length > 1 && auditLogs.length > 0 && (
                <section className="v-panel max-lg:order-8">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className={heading}>{t('home.team')}</h2>
                    <Link href="/team" className={quietLink}>
                      {t('home.manageTeam')}
                    </Link>
                  </div>
                  <ul className="mt-2">
                    {auditLogs.slice(0, 5).map((log) => (
                      <li key={log.id} className="flex items-baseline gap-3 py-2 text-md">
                        <span className="min-w-0 flex-1 truncate text-ink">
                          <span className="font-medium">{log.actor ? log.actor.name || log.actor.email : t('teams:activity.system')}</span>{' '}
                          <span className="text-muted">{t(`teams:activity.actions.${log.action.replace('.', '_')}`, { defaultValue: humanizeAction(log.action) })}</span>
                          {typeof (log.metadata?.email ?? log.metadata?.name) === 'string' && (
                            <>
                              {' '}
                              <span dir="auto">{(log.metadata?.email ?? log.metadata?.name) as string}</span>
                            </>
                          )}
                        </span>
                        <span className="shrink-0 text-sm text-muted">{formatRelativeTime(log.createdAt, locale)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <div className="max-lg:contents lg:space-y-5">
              <div className="max-lg:order-1">{myCard ? <MyCard card={myCard} opened={measured ? fmt(opened) : null} saved={measured ? fmt(saved) : null} left={measured ? fmt(left) : null} /> : <NoCard />}</div>
              <div className="flex gap-2.5 max-lg:order-2 max-lg:-mt-2 md:hidden">
                <Link href="/meet" className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[17px] bg-elevated text-md font-medium text-ink">
                  <Icon name="user-plus" size={18} /> {t('meet')}
                </Link>
                <span className="[&_button]:!h-[52px] [&_button]:!w-[52px] [&_button]:!rounded-[17px]">{menu}</span>
              </div>

              {soon.length > 0 && (
                <section className="v-panel max-lg:order-4" data-testid="home-soon">
                  <h2 className={heading}>{t('home.soon')}</h2>
                  <ul className="mt-2">
                    {soon.map(({ key, meeting, task }) => {
                      const leadId = meeting?.lead.id ?? task?.leadId;
                      const when = meeting ? meetingWhen(meeting.at, locale, meeting.timezone) : dueWhen(task!.dueDate!, locale);
                      return (
                        <li key={key} className="flex items-center gap-3">
                          <Link href={leadId ? `/leads?lead=${leadId}` : '/leads?view=tasks'} className="min-w-0 flex-1 py-2">
                            <span className="block truncate text-lg font-semibold leading-snug text-ink">{meeting ? meeting.lead.name || meeting.lead.email || meeting.lead.phone : task!.title}</span>
                            <span className={`block truncate text-md ${task && isOverdue(task) ? 'text-red-700 dark:text-red-300' : 'text-muted'}`}>{meeting && !meeting.accepted ? t('home.unanswered', { when }) : when}</span>
                          </Link>
                          {task && <input type="checkbox" aria-label={task.title} checked={false} onChange={() => void doneTask(task.id)} className="h-5 w-5 shrink-0 accent-[hsl(var(--v-accent))]" />}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {attention && (
                <section className="v-panel max-lg:order-5">
                  <h2 className={heading}>{t('home.attention')}</h2>
                  <ul className="mt-1 divide-y divide-line">
                    {pendingApprovals.map((req) => (
                      <li key={req.id} className="py-3">
                        <p className="text-md font-medium text-ink">{req.title}</p>
                        <p className="text-sm text-muted">{t('attention.requestedBy', { name: req.requester.name || req.requester.email })}</p>
                        <span className="mt-2.5 flex gap-2">
                          <button type="button" onClick={() => void resolveApproval(req.id, 'APPROVED')} className="v-btn flex-1">
                            {t('attention.approve')}
                          </button>
                          <button type="button" onClick={() => void resolveApproval(req.id, 'REJECTED')} className="v-btn v-btn-ghost flex-1 max-md:bg-surface">
                            {t('attention.reject')}
                          </button>
                        </span>
                      </li>
                    ))}
                    {unlinked.length > 0 && <Todo title={t('attention.unlinked', { count: unlinked.length })} href="/tags" action={t('attention.link')} />}
                    {drafts.length > 0 && (
                      <Todo
                        title={t('attention.drafts', { count: drafts.length })}
                        note={drafts.slice(0, 2).map((c) => ((c.vcardData?.fullName as string) || c.slug).trim()).join(comma) + (drafts.length > 2 ? `${comma}…` : '')}
                        href={drafts.length === 1 ? `/cards/${drafts[0]!.id}` : '/cards'}
                        action={t('attention.review')}
                      />
                    )}
                  </ul>
                </section>
              )}
              <div className="empty:hidden max-lg:order-9">{onboarding}</div>
            </div>
          </div>
        )}
      </div>
      <OccasionsSheet open={showOccasions} onClose={() => setShowOccasions(false)} occasions={occasions} canManage={!!me?.isSuperAdmin || can(me, 'analytics')} onChanged={loadOccasions} />
    </AppShell>
  );
}

function Todo({ title, note, href, action }: { title: string; note?: string; href: string; action: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-md font-medium text-ink">{title}</span>
          {note && <span className="block truncate text-sm text-muted">{note}</span>}
        </span>
        <span className="shrink-0 text-md font-medium text-accent">{action}</span>
      </Link>
    </li>
  );
}

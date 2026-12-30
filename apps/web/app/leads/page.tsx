'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import nextDynamic from 'next/dynamic';
import type { CreateTaskInput } from '@vertex/shared';
import { authFetch, getToken, peek } from '@/lib/client';
import { Icon } from '@/components/Icon';
import AppShell, { OPEN_LEAD_EVENT } from '@/components/AppShell';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatNumber } from '@/lib/format';
import { LeadBoard } from '@/components/crm/LeadBoard';
import { LeadRow } from '@/components/crm/LeadRow';
import { LeadPanel } from '@/components/crm/LeadPanel';
import { MergeDuplicates, useDuplicates } from '@/components/crm/MergeDuplicates';
import { AddLead } from '@/components/crm/AddLead';
import { ImportLeads } from '@/components/crm/ImportLeads';
import { FieldsManager } from '@/components/crm/FieldsManager';
import { SmartFilters } from '@/components/crm/SmartFilters';
import { LIST_PAGE, useLeadLists } from '@/components/crm/useLeadLists';
import { useCustomFields } from '@/lib/custom-fields';
import { downloadText, leadsCsv } from '@/lib/export-leads';
import { type Lead, type LeadDetail, type Stage, type Temp, type Task, type TaskPriority, isLostStage, sourceMeta, stageKey } from '@/lib/crm';
import { pounds } from '@/lib/company-report';
import type { LostReason } from '@vertex/shared';
import { LostReasonSheet } from '@/components/crm/LostReason';
import type { LeadQuery, LeadSummary } from '@/lib/lead-lists';
import { useMediaQuery, useIsPhone } from '@/lib/useIsPhone';
import { useShortcut } from '@/lib/shortcuts';

// Only the active view mounts — the secondary views load on demand so opening
// /leads doesn't ship all of them up front.
const ViewFallback = () => <div className="v-skeleton h-64 w-full rounded-[24px]" />;
const ContactsView = nextDynamic(() => import('@/components/crm/ContactsView').then((m) => m.ContactsView), { loading: ViewFallback });
const CompaniesView = nextDynamic(() => import('@/components/crm/CompaniesView').then((m) => m.CompaniesView), { loading: ViewFallback });
const ActivitiesTimeline = nextDynamic(() => import('@/components/crm/ActivitiesTimeline').then((m) => m.ActivitiesTimeline), { loading: ViewFallback });
const TasksView = nextDynamic(() => import('@/components/crm/TasksView').then((m) => m.TasksView), { loading: ViewFallback });
const NotesView = nextDynamic(() => import('@/components/crm/NotesView').then((m) => m.NotesView), { loading: ViewFallback });
const ReportsView = nextDynamic(() => import('@/components/crm/ReportsView').then((m) => m.ReportsView), { loading: ViewFallback });

type View = 'pipeline' | 'contacts' | 'companies' | 'tasks' | 'timeline' | 'notes' | 'reports';
const VIEWS: View[] = ['pipeline', 'tasks', 'contacts', 'companies', 'timeline', 'notes', 'reports'];
type Layout = 'list' | 'board';
/** Fewer leads than this are read at a glance: no search or filters above them. */
const SEARCH_FROM = 6;

/** The two views used every day are tabs; the rest wait under More. */
const MAIN_VIEWS: View[] = ['pipeline', 'tasks'];
const VIEW_ICONS: Partial<Record<View, string>> = { contacts: 'user', companies: 'briefcase', timeline: 'clock', notes: 'file-text', reports: 'chart-bar' };
/** Views worked out from every lead at once; the list itself reads a page at a time. */
const WHOLE_VIEWS: View[] = ['contacts', 'companies', 'timeline', 'tasks', 'reports'];

export default function LeadsPage() {
  const router = useRouter();
  const { t } = useTranslation('crm');
  const { locale } = useLocale();
  const store = useLeadLists();
  const [stages, setStages] = useState<Stage[]>(() => peek<Stage[]>('/leads/stages') ?? []);
  const [summary, setSummary] = useState<LeadSummary | null>(() => peek<LeadSummary>('/leads/summary') ?? null);
  const [tasks, setTasks] = useState<Task[]>(() => peek<Task[]>('/tasks') ?? []);
  // Every lead at once, only once a view that needs them all is opened.
  const [all, setAll] = useState<Lead[] | null>(null);
  const [error, setError] = useState('');

  const [view, setView] = useState<View>('pipeline');
  const [layout, setLayout] = useState<Layout>('list');
  const [stage, setStage] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [temperature, setTemperature] = useState<Temp | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [minValue, setMinValue] = useState(0);

  const [selected, setSelected] = useState<string | null>(null);
  const [patchBusy, setPatchBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [managingFields, setManagingFields] = useState(false);
  const customFields = useCustomFields();
  const [reviewing, setReviewing] = useState<{ focus: string | null } | null>(null);
  useShortcut('n', t('nav:shortcuts.newLead'), () => setAdding(true));
  const isPhone = useIsPhone();
  // Room for a lead's page beside the list; narrower, it opens over it.
  const wide = useMediaQuery('(min-width: 1180px)');
  const beside = wide && view === 'pipeline' && layout === 'list';

  const fail = useCallback((e: unknown) => setError((e as Error).message), []);
  const loadSummary = useCallback(() => authFetch<LeadSummary>('/leads/summary').then(setSummary), []);
  // After a change the totals are read again, once however many came together.
  const summarySoon = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshSummary = useCallback(() => {
    if (summarySoon.current) clearTimeout(summarySoon.current);
    summarySoon.current = setTimeout(() => void loadSummary().catch(() => undefined), 500);
  }, [loadSummary]);
  const loadAll = useCallback(() => authFetch<Lead[]>('/leads').then((l) => (setAll(l), l)), []);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    // Remember the last layout; open a lead named in the URL (the command menu links here).
    try {
      if (localStorage.getItem('vertex_leads_layout') === 'board') setLayout('board');
    } catch {}
    const params = new URLSearchParams(window.location.search);
    const linked = params.get('lead');
    if (linked) setSelected(linked);
    // A view named in the URL (the app's "Tasks" opens /leads?view=tasks).
    const asked = params.get('view') as View | null;
    if (asked && VIEWS.includes(asked)) setView(asked);
    authFetch<Stage[]>('/leads/stages').then(setStages, fail);
    authFetch<Task[]>('/tasks').then(setTasks, fail);
    loadSummary().catch(fail);
    const onOpenLead = (e: Event) => setSelected((e as CustomEvent<string>).detail);
    window.addEventListener(OPEN_LEAD_EVENT, onOpenLead);
    return () => window.removeEventListener(OPEN_LEAD_EVENT, onOpenLead);
  }, [router, fail, loadSummary]);

  // Searched once the typing pauses.
  useEffect(() => {
    const id = setTimeout(() => setSearch(typed.trim()), typed ? 250 : 0);
    return () => clearTimeout(id);
  }, [typed]);

  const narrow = useMemo<LeadQuery>(() => ({ q: search || undefined, temperature: temperature ?? undefined, source: source ?? undefined, minValue: minValue || undefined }), [search, temperature, source, minValue]);
  const query = useMemo<LeadQuery>(() => ({ ...narrow, stage: stage ?? undefined }), [narrow, stage]);
  const { open } = store;
  useEffect(() => {
    if (view === 'pipeline' && layout === 'list') void open(query).catch(fail);
  }, [view, layout, query, open, fail]);
  useEffect(() => {
    if (WHOLE_VIEWS.includes(view) && !all) loadAll().catch(fail);
  }, [view, all, loadAll, fail]);

  // A lead opened by its link may be far down the list: it is read on its own.
  const { byId, keep } = store;
  const inHand = !selected || !!byId[selected] || !!all?.some((l) => l.id === selected);
  useEffect(() => {
    if (inHand || !selected) return;
    authFetch<LeadDetail>(`/leads/${selected}`)
      .then(({ activities: _, ...lead }) => keep([lead]))
      .catch(() => setSelected(null));
  }, [inHand, selected, keep]);

  function chooseLayout(next: Layout) {
    setLayout(next);
    try {
      localStorage.setItem('vertex_leads_layout', next);
    } catch {}
  }

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 1800);
  }

  async function createTask(input: CreateTaskInput & { priority?: TaskPriority }) {
    const created = await authFetch<Task>('/tasks', { method: 'POST', body: JSON.stringify(input) });
    setTasks((ts) => [created, ...ts]);
    flash(t('toasts.taskAdded'));
  }

  async function toggleTask(id: string, completed: boolean) {
    const prev = tasks;
    setTasks((ts) => ts.map((tk) => (tk.id === id ? { ...tk, completed } : tk)));
    try {
      await authFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ completed }) });
    } catch (e) {
      setTasks(prev);
      fail(e);
    }
  }

  const change = (id: string, fn: (l: Lead) => Lead) => {
    store.patch(id, fn);
    setAll((ls) => ls && ls.map((l) => (l.id === id ? fn(l) : l)));
  };
  const firstStage = useMemo(() => [...stages].sort((a, b) => a.order - b.order)[0]?.id, [stages]);

  /** The lead just lost, to ask why. */
  const [askLost, setAskLost] = useState<string | null>(null);
  const lostLead = askLost ? (byId[askLost] ?? all?.find((l) => l.id === askLost) ?? null) : null;

  async function patchLead(
    id: string,
    patch: {
      stageId?: string | null;
      temperature?: Temp;
      value?: number;
      name?: string | null;
      email?: string | null;
      phone?: string | null;
      company?: string | null;
      lostReason?: LostReason | null;
      customFields?: Record<string, string | number | boolean | null>;
    },
    label: string,
  ) {
    const before = byId[id] ?? all?.find((l) => l.id === id);
    if (!before) return;
    // Moved on from being lost, why it was lost goes too, as the server does.
    const to = patch.stageId === undefined ? undefined : stages.find((s) => s.id === patch.stageId);
    if (patch.stageId !== undefined && !(to && isLostStage(to)) && before.lostReason) patch = { ...patch, lostReason: null };
    // A field's value lays over the lead's others; an empty one takes it off.
    const merged = (l: Lead) => {
      if (!patch.customFields) return { ...l, ...patch, customFields: l.customFields };
      const next = { ...(l.customFields ?? {}) };
      for (const [k, v] of Object.entries(patch.customFields)) {
        if (v === null) delete next[k];
        else next[k] = v;
      }
      return { ...l, ...patch, customFields: next };
    };
    change(id, merged);
    if (patch.stageId !== undefined) store.move(id, before.stageId, patch.stageId, firstStage);
    setPatchBusy(true);
    try {
      const saved = await authFetch<{ customFields?: Lead['customFields'] }>(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      if (patch.customFields) change(id, (l) => ({ ...l, customFields: saved.customFields ?? null }));
      if (patch.stageId !== undefined || patch.value !== undefined) refreshSummary();
      // The question says it moved; a message over it would cover the answers.
      if (to && isLostStage(to) && !before.lostReason) setAskLost(id);
      else flash(label);
    } catch (e) {
      change(id, () => before);
      if (patch.stageId !== undefined) store.move(id, patch.stageId, before.stageId, firstStage);
      fail(e);
    } finally {
      setPatchBusy(false);
    }
  }
  const contacted = (id: string, times?: { firstContactedAt: string | null; lastContactedAt: string | null }) => {
    const at = new Date().toISOString();
    change(id, (l) => ({ ...l, firstContactedAt: l.firstContactedAt ?? at, lastContactedAt: at, ...times }));
    refreshSummary();
  };
  const reloadAll = () => {
    void Promise.all([store.reload(), loadSummary(), dupes.reload(), ...(all ? [loadAll()] : [])]).catch(fail);
  };

  const filtersActive = !!(search || temperature || source || minValue);
  const clearFilters = () => {
    setTyped('');
    setSearch('');
    setTemperature(null);
    setSource(null);
    setMinValue(0);
  };
  const passes = (l: Lead) => {
    if (temperature && l.temperature !== temperature) return false;
    if (source && l.source !== source) return false;
    if (minValue > 0 && l.value < minValue) return false;
    return !search || `${l.name ?? ''} ${l.company ?? ''} ${l.email ?? ''} ${l.phone ?? ''}`.toLowerCase().includes(search.toLowerCase());
  };
  const whole = all?.filter(passes) ?? [];

  const dupes = useDuplicates();
  const dupeCount = dupes.groups.reduce((n, g) => n + g.leads.length, 0);

  const total = summary?.total ?? null;
  const list = store.listOf(query);
  const rows = (list?.ids ?? []).flatMap((id) => (byId[id] ? [byId[id]!] : []));
  // Beside the list there is always a lead open: the one picked, else the one on top.
  const openId = selected ?? (beside ? (rows[0]?.id ?? null) : null);
  const openLead = openId ? (byId[openId] ?? all?.find((l) => l.id === openId) ?? null) : null;

  const openTasks = tasks.filter((tk) => !tk.completed).length;
  const tabs: { id: View; label: string; count?: number }[] = [
    { id: 'pipeline', label: t('tabs.leads'), count: total ?? undefined },
    { id: 'tasks', label: t('tabs.tasks'), count: openTasks || undefined },
    { id: 'contacts', label: t('tabs.contacts') },
    { id: 'companies', label: t('tabs.companies') },
    { id: 'timeline', label: t('tabs.timeline') },
    { id: 'notes', label: t('tabs.notes') },
    { id: 'reports', label: t('tabs.reports') },
  ];
  const chooseView = (next: View) => {
    setView(next);
    if (next !== 'pipeline') setSelected(null);
  };

  // The stages someone is in, as filters; while something narrows the list their numbers would not be its own.
  const stageCount = (id: string) => summary?.byStage[id]?.count ?? 0;
  const inUse = stages.filter((s) => stageCount(s.id) > 0 || s.id === stage);

  // Every lead (or what the filters leave of them) as a CSV for Excel.
  async function exportLeads() {
    const every = await loadAll().catch(fail);
    if (!every) return;
    const rows = filtersActive ? every.filter(passes) : every;
    const csv = leadsCsv(rows, stages, {
      headers: {
        name: t('export.headers.name'),
        company: t('export.headers.company'),
        email: t('export.headers.email'),
        phone: t('export.headers.phone'),
        stage: t('export.headers.stage'),
        temperature: t('export.headers.temperature'),
        value: t('export.headers.value'),
        source: t('export.headers.source'),
        card: t('export.headers.card'),
        added: t('export.headers.added'),
      },
      stage: (st) => t(stageKey(st.name), st.name),
      temperature: (tp) => t(`temperature.${tp.toLowerCase()}`),
      source: (src) => t(`sources.${src}`, sourceMeta(src).label),
      fields: customFields ?? [],
      yesNo: [t('fields.yes'), t('fields.no')],
    });
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    downloadText(csv, `${t('export.file')}-${stamp}.csv`);
  }

  const filterable = view !== 'tasks' && view !== 'notes' && view !== 'reports';
  const toolbar = filterable && ((total ?? 0) >= SEARCH_FROM || filtersActive || !!typed) && (
    <div className="flex items-center gap-2">
      <label className="relative min-w-0 flex-1">
        <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-muted">
          <Icon name="search" size={17} />
        </span>
        <span className="sr-only">{t('toolbar.search')}</span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t('toolbar.search')} type="search" enterKeyHint="search" className="v-field !ps-11" />
      </label>
      <SmartFilters
        sources={(summary?.sources ?? []).map((s) => s.source)}
        tempFilter={temperature}
        setTempFilter={setTemperature}
        sourceFilter={source}
        setSourceFilter={setSource}
        minDealValue={minValue}
        setMinDealValue={setMinValue}
        onClear={clearFilters}
      />
      {view === 'pipeline' && (
        <button
          type="button"
          onClick={() => chooseLayout(layout === 'list' ? 'board' : 'list')}
          aria-label={t(layout === 'list' ? 'view.board' : 'view.list')}
          title={t(layout === 'list' ? 'view.board' : 'view.list')}
          className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-[15px] bg-elevated text-muted hover:bg-line hover:text-ink md:flex"
        >
          <Icon name={layout === 'list' ? 'columns' : 'list'} size={17} />
        </button>
      )}
    </div>
  );
  const stageChips = (inUse.length > 1 || stage) && (
    <div role="radiogroup" aria-label={t('list.stages')} className="no-scrollbar flex gap-2 overflow-x-auto max-md:-mx-5 max-md:px-5 md:flex-wrap">
      {[{ id: null as string | null, label: t('list.allStages'), count: total ?? 0 }, ...inUse.map((s) => ({ id: s.id as string | null, label: t(stageKey(s.name), s.name), count: stageCount(s.id) }))].map((c) => (
        <button key={c.id ?? 'all'} type="button" role="radio" aria-checked={stage === c.id} onClick={() => setStage(c.id)} className="v-pick shrink-0">
          {c.label}
          {!filtersActive && <span className="tabular opacity-70">{formatNumber(c.count, locale)}</span>}
        </button>
      ))}
    </div>
  );

  const nothingYet = total === 0 && !filtersActive && list?.state === 'ready' && rows.length === 0;

  return (
    <AppShell
      title={t('title')}
      fluid
      action={
        <div className="flex gap-2">
          {/* One main action in sight; moving leads in and out waits under More. */}
          <ActionMenu
            bordered
            label={t('tabs.actions')}
            items={[
              { key: 'meet', label: t('meet.title'), icon: 'users', href: '/meet' },
              { key: 'import', label: t('import.button'), icon: 'upload', onSelect: () => setImporting(true) },
              ...(total ? [{ key: 'export', label: filtersActive && list ? t('export.filtered', { count: list.total }) : t('export.button'), icon: 'download', onSelect: () => void exportLeads() }] : []),
            ]}
          />
          <button type="button" onClick={() => setAdding(true)} aria-keyshortcuts="n" title={`${t('add.button')} (N)`} className="v-btn">
            <Icon name="plus" size={17} /> {t('add.button')}
          </button>
        </div>
      }
    >
      {dupes.groups.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[16px] bg-[#fff3cc] px-4 py-3 text-md text-[#4d3700] dark:bg-[#37300f] dark:text-[#eed58a]">
          <span>{t('duplicates.banner', { count: dupeCount })}</span>
          <button type="button" onClick={() => setReviewing({ focus: null })} className="v-hit font-semibold underline underline-offset-4">
            {t('duplicates.review')}
          </button>
        </div>
      )}

      <nav className="flex items-center gap-6 border-b border-line max-md:-mt-2">
        <div role="tablist" className="flex min-w-0 gap-6">
          {tabs
            .filter((tab) => MAIN_VIEWS.includes(tab.id) || tab.id === view)
            .map((tab) => {
              const active = view === tab.id;
              return (
                <button key={tab.id} role="tab" aria-selected={active} onClick={() => chooseView(tab.id)} className={`relative flex min-h-11 min-w-11 shrink-0 items-center gap-1.5 text-md transition-colors ${active ? 'font-semibold text-ink' : 'text-muted hover:text-ink'}`}>
                  {tab.label}
                  {tab.count !== undefined && <span className="tabular text-sm font-normal text-muted">{formatNumber(tab.count, locale)}</span>}
                  {active && <span className="absolute inset-x-0 -bottom-px h-[2.5px] rounded-full bg-ink" />}
                </button>
              );
            })}
        </div>
        <span className="ms-auto">
          <ActionMenu text label={t('tabs.more')} items={tabs.filter((tab) => !MAIN_VIEWS.includes(tab.id) && tab.id !== view).map((tab) => ({ key: tab.id, label: tab.label, icon: VIEW_ICONS[tab.id] ?? 'list', onSelect: () => chooseView(tab.id) }))} />
        </span>
      </nav>

      {error && (
        <div role="alert" className="mt-4 rounded-[16px] bg-red-500/[0.08] px-4 py-3 text-md text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="mt-4 min-h-[400px] md:mt-5">
        {view === 'pipeline' && nothingYet ? (
          <EmptyState onAdd={() => setAdding(true)} />
        ) : view === 'pipeline' && layout === 'list' ? (
          <div className={beside ? 'grid grid-cols-[minmax(0,1fr)_390px] items-start gap-5' : ''}>
            <section aria-label={t('tabs.leads')} className="v-panel v-panel-bare space-y-3">
              {toolbar}
              {stageChips}
              {!list || (list.state === 'loading' && rows.length === 0) ? (
                <RowsSkeleton />
              ) : rows.length === 0 ? (
                <div className="py-14 text-center text-md text-muted">
                  <p>{t('table.noMatch')}</p>
                  {(filtersActive || stage) && (
                    <button type="button" onClick={() => (clearFilters(), setStage(null))} className="v-hit mt-2 font-medium text-accent">
                      {t('toolbar.clear')}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <ul data-testid="leads-list" className={`transition-opacity ${list.state === 'loading' ? 'opacity-60' : ''}`}>
                    {rows.map((l) => (
                      <LeadRow key={l.id} lead={l} stages={stages} selected={beside && l.id === openId} onOpen={setSelected} onContacted={(id) => contacted(id)} />
                    ))}
                  </ul>
                  <MoreRows shown={rows.length} total={list.total} busy={list.state === 'more'} more={list.next ? () => void store.more(query).catch(fail) : null} />
                </>
              )}
            </section>
            {beside && (
              <div className="sticky top-[72px]">
                {openLead ? (
                  <LeadPanel key="beside" inline lead={openLead} stages={stages} {...panel(openLead)} />
                ) : (
                  <div className="v-panel h-[420px]">{list?.state !== 'ready' && <span className="v-skeleton block h-8 w-40 rounded-lg" />}</div>
                )}
              </div>
            )}
          </div>
        ) : view === 'pipeline' ? (
          <div className="space-y-4">
            <div className="max-w-xl md:[&_.v-field]:bg-surface md:[&_button]:bg-surface">{toolbar}</div>
            <LeadBoard store={store} stages={stages} narrow={narrow} summary={filtersActive ? null : summary} selected={selected} onOpen={setSelected} onDrop={(id, st) => void patchLead(id, { stageId: st.id }, t('toasts.movedTo', { stage: t(stageKey(st.name), st.name) }))} onError={fail} />
          </div>
        ) : WHOLE_VIEWS.includes(view) && !all ? (
          <ViewFallback />
        ) : (
          <div className="space-y-4">
            {toolbar && <div className="max-w-xl md:[&_.v-field]:bg-surface md:[&_button]:bg-surface">{toolbar}</div>}
            {view === 'contacts' && <ContactsView leads={whole} onOpen={setSelected} />}
            {view === 'companies' && (
              <CompaniesView
                leads={whole}
                stages={stages}
                onOpenCompany={(name) => {
                  setTyped(name === 'No company' ? '' : name);
                  setStage(null);
                  chooseView('pipeline');
                  chooseLayout('list');
                }}
              />
            )}
            {view === 'timeline' && <ActivitiesTimeline leads={whole} filtered={filtersActive} stages={stages} onOpenLead={setSelected} />}
            {view === 'tasks' && <TasksView leads={all ?? []} tasks={tasks} onAddTask={(input) => createTask(input)} onToggleTask={toggleTask} onOpenLead={setSelected} />}
            {view === 'notes' && <NotesView onOpenLead={(id) => setSelected(id)} />}
            {view === 'reports' && <ReportsView leads={all ?? []} stages={stages} />}
          </div>
        )}
      </div>

      <ImportLeads open={importing} stages={stages} onClose={() => setImporting(false)} onImported={reloadAll} />
      <AddLead
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={(lead) => {
          store.add(lead, firstStage);
          setAll((ls) => ls && [lead, ...ls]);
          setView('pipeline');
          setSelected(lead.id);
          refreshSummary();
          void dupes.reload();
        }}
      />
      {!beside && <LeadPanel lead={selected ? openLead : null} stages={stages} onClose={() => setSelected(null)} {...panel(openLead)} />}
      {/* After the lead's panel, so it opens over it. */}
      <FieldsManager open={managingFields} onClose={() => setManagingFields(false)} />

      <LostReasonSheet
        open={!!lostLead}
        who={lostLead ? [lostLead.name || lostLead.company || lostLead.email || lostLead.phone, lostLead.value > 0 ? pounds(lostLead.value, locale) : ''].filter(Boolean).join(locale === 'ar' ? '، ' : ', ') : ''}
        value={lostLead?.lostReason}
        onClose={() => setAskLost(null)}
        onPick={(lostReason) => {
          if (lostLead) void patchLead(lostLead.id, { lostReason }, t('toasts.leadUpdated'));
          setAskLost(null);
        }}
      />
      <MergeDuplicates
        open={!!reviewing}
        focus={reviewing?.focus}
        onClose={() => setReviewing(null)}
        groups={dupes.groups}
        stages={stages}
        onDismiss={dupes.dismiss}
        onMerged={(keepId, mergedIds) => {
          if (selected && mergedIds.includes(selected)) setSelected(keepId);
          flash(t('duplicates.done', { count: mergedIds.length + 1 }));
          reloadAll();
        }}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            role="status"
            className="fixed inset-x-0 bottom-[calc(1.5rem+var(--v-dock,0px))] z-[60] mx-auto flex w-fit items-center gap-2 rounded-[14px] bg-[#17171a] px-4 py-3 text-md font-medium text-white shadow-lg ring-1 ring-white/10"
          >
            <Icon name="check" size={15} /> {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );

  /** What the lead's panel can do, wherever it opens. */
  function panel(lead: Lead | null) {
    return {
      tasks: lead ? tasks.filter((tk) => tk.leadId === lead.id) : [],
      busy: patchBusy,
      onPatch: (patch: Parameters<typeof patchLead>[1]) => void (lead && patchLead(lead.id, patch, t('toasts.leadUpdated'))),
      onAddTask: (input: CreateTaskInput) => createTask(input),
      onToggleTask: toggleTask,
      onContacted: contacted,
      duplicates: lead ? dupes.of(lead.id) : [],
      onReviewDuplicates: () => lead && setReviewing({ focus: lead.id }),
      onAskLost: () => lead && setAskLost(lead.id),
      onManageFields: () => setManagingFields(true),
    };
  }
}

/** The next page comes as the end of the list nears; the button is there for whoever does not scroll. */
function MoreRows({ shown, total, busy, more }: { shown: number; total: number; busy: boolean; more: (() => void) | null }) {
  const { t } = useTranslation('crm');
  const { locale } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const act = useRef(more);
  act.current = more;
  const waiting = !!more && !busy;
  useEffect(() => {
    const el = ref.current;
    if (!el || !waiting || typeof IntersectionObserver !== 'function') return;
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && act.current?.(), { rootMargin: '500px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [waiting, shown]);
  if (total <= LIST_PAGE && !more) return null;
  const fmt = (n: number) => formatNumber(n, locale);
  return (
    <div ref={ref} className="flex flex-col items-center gap-1.5 py-3">
      {more && (
        <button type="button" onClick={more} disabled={busy} className="v-btn v-btn-ghost">
          {busy && <Icon name="loader" size={14} className="animate-spin" />}
          {t('showMore.button', { count: Math.min(total - shown, LIST_PAGE), n: fmt(Math.min(total - shown, LIST_PAGE)) })}
        </button>
      )}
      <span className="tabular text-sm text-muted">{t('showMore.of', { shown: fmt(shown), total: fmt(Math.max(total, shown)) })}</span>
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div aria-hidden className="space-y-5 py-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-4">
          <span className="flex-1 space-y-2.5">
            <span className="v-skeleton block h-4 w-36 rounded" />
            <span className="v-skeleton block h-3.5 w-56 max-w-full rounded" />
          </span>
          <span className="v-skeleton block h-11 w-11 rounded-[14px]" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation('crm');
  return (
    <div className="v-panel flex flex-col items-center gap-5 !py-16 text-center">
      <div>
        <p className="text-2xl font-semibold text-ink">{t('emptyStateTitle')}</p>
        <p className="mx-auto mt-2 max-w-sm text-md leading-relaxed text-muted">{t('emptyStateDesc')}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/meet" className="v-btn">
          {t('emptyShare')}
        </Link>
        <button type="button" onClick={onAdd} className="v-btn bg-surface text-ink hover:bg-line">
          {t('add.button')}
        </button>
      </div>
    </div>
  );
}

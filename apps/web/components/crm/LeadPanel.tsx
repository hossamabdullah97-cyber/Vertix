'use client';

import { can } from '@/lib/permissions';
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import type { LostReason } from '@vertex/shared';
import { authFetch, type Me } from '@/lib/client';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatDate, formatNumber, formatRelativeTime } from '@/lib/format';
import { useDialogFocus } from '@/lib/useDialogFocus';
import type { CreateTaskInput } from '@vertex/shared';
import {
  type Lead,
  type Stage,
  type Temp,
  type Task,
  type ActivityType,
  type LeadActivity,
  ACTIVITY_META,
  LOGGABLE,
  stageKey,
  sourceMeta,
  whatsappHref,
  isOverdue,
  dueWhen,
  formatMoney,
  waitingHours,
  waitingSpan,
  currencyLabel,
  returnedAt,
  isLostStage,
} from '@/lib/crm';
import { Heat } from './LeadCard';
import { MeetingRequest, meetingRequestOf } from './MeetingRequest';
import { ComposeMessage, type Channel, type ContactResult } from './ComposeMessage';
import { MentionInput, NoteText } from './MentionInput';
import { keptMentions, type Mention } from '@/lib/mentions';
import { CustomFieldsPanel } from './CustomFieldsPanel';
import { useCustomFields } from '@/lib/custom-fields';
import { TIMELINE_FILTERS, activitiesOf, entries, matches, type CreatedItem, type TimelineFilter, type TimelineResponse, type TimelineSummary, type VisitItem } from '@/lib/timeline';
import { TaskRow, TimelineLine, TimelineSummaryStrip, VisitRow } from './TimelineParts';
import { StageTag } from './LeadRow';
import { Field, Fold } from '@/components/studio/parts';

const TEMPS: Temp[] = ['COLD', 'WARM', 'HOT'];

type LeadPatch = {
  stageId?: string | null;
  temperature?: Temp;
  value?: number;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  lostReason?: LostReason | null;
  customFields?: Record<string, string | number | boolean | null>;
};

/** What the page keeps, and the panel changes through it. */
type PanelProps = {
  stages: Stage[];
  tasks: Task[];
  busy?: boolean;
  onPatch: (patch: LeadPatch) => void;
  onAddTask: (input: CreateTaskInput) => Promise<void> | void;
  onToggleTask: (id: string, completed: boolean) => void;
  /** Someone reached out from the panel; the list updates its "waiting" flag. */
  onContacted?: (id: string, times: { firstContactedAt: string | null; lastContactedAt: string | null }) => void;
  /** Other leads that look like the same person. */
  duplicates?: Lead[];
  onReviewDuplicates?: () => void;
  /** Asks why the deal was lost. */
  onAskLost?: () => void;
  /** Opens the workspace's field list, for those who may change it. */
  onManageFields?: () => void;
};

/**
 * One lead: how to reach them, what they asked for, where they stand and what
 * happened, with the rest of their details folded at the end. It stands beside
 * the list where there is room (`inline`), and opens over the page elsewhere.
 */
export function LeadPanel({ lead, inline = false, onClose, ...rest }: PanelProps & { lead: Lead | null; inline?: boolean; onClose?: () => void }) {
  const { t } = useTranslation('crm');
  const { dir } = useLocale();
  // Slides in from the edge it sits on, which is the left in Arabic.
  const dx = dir === 'rtl' ? -24 : 24;
  const panelRef = useRef<HTMLElement>(null);
  const over = !!lead && !inline;
  useDialogFocus(over, panelRef);
  const close = useRef(onClose);
  close.current = onClose;

  // Escape closes the panel, as it does every other overlay.
  useEffect(() => {
    if (!over) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [over]);

  if (inline)
    return lead ? (
      <section aria-label={t('drawer.ariaLabel')} data-testid="lead-panel" className="relative flex max-h-[calc(100dvh-96px)] flex-col overflow-hidden rounded-[24px] bg-surface">
        <PanelBody key={lead.id} lead={lead} {...rest} />
      </section>
    ) : null;

  return (
    <AnimatePresence>
      {lead && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="v-scrim fixed inset-0 z-40 bg-canvas/60" />
          <motion.aside
            ref={panelRef}
            tabIndex={-1}
            initial={{ opacity: 0, x: dx }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dx }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
            role="dialog"
            aria-modal="true"
            aria-label={t('drawer.ariaLabel')}
            data-testid="lead-panel"
            className="fixed inset-y-0 end-0 z-50 flex w-full flex-col overflow-hidden bg-surface outline-none sm:inset-y-3 sm:end-3 sm:max-w-[440px] sm:rounded-[24px]"
          >
            <PanelBody key={lead.id} lead={lead} onClose={onClose} {...rest} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

/** How many of the latest events show before the whole story is asked for. */
const LATEST = 4;

function PanelBody({ lead, stages, tasks, busy, onClose, onPatch, onAddTask, onToggleTask, onContacted, duplicates = [], onReviewDuplicates, onAskLost, onManageFields }: PanelProps & { lead: Lead; onClose?: () => void }) {
  const { t } = useTranslation('crm');
  const { locale } = useLocale();
  const src = sourceMeta(lead.source);
  const sourceLabel = t(`sources.${lead.source}`, src.label);
  const chat = lead.phone ? whatsappHref(lead.phone) : null;
  const first = [...stages].sort((a, b) => a.order - b.order)[0];
  const stage = stages.find((st) => st.id === lead.stageId) ?? first;

  const stageName = (id?: string | null) => {
    const s = stages.find((st) => st.id === id);
    return s ? t(stageKey(s.name), s.name) : t('drawer.unassigned');
  };

  const [whole, setWhole] = useState(false);
  const [writing, setWriting] = useState(false);
  const story = useRef<HTMLElement>(null);

  // Inline edits commit on blur or Enter.
  const [editName, setEditName] = useState(lead.name || '');
  const [editEmail, setEditEmail] = useState(lead.email || '');
  const [editPhone, setEditPhone] = useState(lead.phone || '');
  const [editCompany, setEditCompany] = useState(lead.company || '');
  const [valueInput, setValueInput] = useState(lead.value ? String(lead.value) : '');

  useEffect(() => {
    setEditName(lead.name || '');
    setEditEmail(lead.email || '');
    setEditPhone(lead.phone || '');
    setEditCompany(lead.company || '');
    setValueInput(lead.value ? String(lead.value) : '');
  }, [lead.name, lead.email, lead.phone, lead.company, lead.value]);

  function commitValue() {
    const n = Math.max(0, Math.round(Number(valueInput) || 0));
    if (n !== lead.value) onPatch({ value: n });
  }

  function commitProfileField(field: 'name' | 'email' | 'phone' | 'company', currentVal: string) {
    const next = currentVal.trim() || null;
    if (next !== lead[field]) onPatch({ [field]: next });
  }

  // The lead's whole story from GET /leads/:id/timeline: its activity is kept
  // here as it changes, its visits and creation as they were loaded, and its
  // tasks come from the page.
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [fixed, setFixed] = useState<(VisitItem | CreatedItem)[]>([]);
  const [summary, setSummary] = useState<TimelineSummary | null>(null);
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [loadingLog, setLoadingLog] = useState(true);
  const [logType, setLogType] = useState<ActivityType>('NOTE');
  const [logText, setLogText] = useState('');
  const [logging, setLogging] = useState(false);
  const [picked, setPicked] = useState<Mention[]>([]);
  // Who is reading: their own notes can be changed, and an admin can delete any.
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    authFetch<Me>('/auth/me').then(setMe, () => undefined);
  }, []);
  const [editing, setEditing] = useState<{ id: string; text: string; picked: Mention[] } | null>(null);
  const fields = useCustomFields();
  const canManageFields = can(me, 'leads', 'full');

  useEffect(() => {
    let alive = true;
    setLoadingLog(true);
    authFetch<TimelineResponse>(`/leads/${lead.id}/timeline`)
      .then((r) => {
        if (!alive) return;
        setActivities(activitiesOf(r));
        setFixed(r.items.filter((i): i is VisitItem | CreatedItem => i.kind === 'visit' || i.kind === 'created'));
        setSummary(r.summary);
      })
      .catch(() => {
        if (alive) {
          setActivities([]);
          setFixed([]);
          setSummary(null);
        }
      })
      .finally(() => {
        if (alive) setLoadingLog(false);
      });
    return () => {
      alive = false;
    };
  }, [lead.id]);

  async function logActivity() {
    const note = logText.trim();
    if (!note || logging) return;
    setLogging(true);
    try {
      const mentions = logType === 'NOTE' ? keptMentions(note, picked).map((m) => m.id) : [];
      const created = await authFetch<LeadActivity>(`/leads/${lead.id}/activities`, {
        method: 'POST',
        body: JSON.stringify({ type: logType, note, ...(mentions.length ? { mentions } : {}) }),
      });
      setActivities((a) => [created, ...a]);
      setLogText('');
      setPicked([]);
      setWriting(false);
    } catch {
      /* surfaced via the page-level error path on failure */
    } finally {
      setLogging(false);
    }
  }

  async function saveEdit() {
    if (!editing || !editing.text.trim()) return;
    const mentions = keptMentions(editing.text, editing.picked).map((m) => m.id);
    try {
      const updated = await authFetch<LeadActivity>(`/leads/${lead.id}/notes/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ note: editing.text.trim(), mentions }),
      });
      setActivities((list) => list.map((a) => (a.id === updated.id ? updated : a)));
      setEditing(null);
    } catch {
      /* the note stays as it was */
    }
  }

  async function deleteNote(a: LeadActivity) {
    if (!window.confirm(t('notes.confirmDelete'))) return;
    try {
      await authFetch(`/leads/${lead.id}/notes/${a.id}`, { method: 'DELETE' });
      setActivities((list) => list.filter((x) => x.id !== a.id));
    } catch {
      /* still there */
    }
  }

  const mentionsOf = (a: LeadActivity): Mention[] => {
    const m = (a.metadata ?? {}) as Record<string, unknown>;
    return Array.isArray(m.mentions) ? (m.mentions as Mention[]) : [];
  };

  function activityText(a: LeadActivity): string {
    const meta = (a.metadata ?? {}) as Record<string, unknown>;
    if (a.type === 'STAGE_CHANGE') return `${stageName(meta.from as string)} → ${stageName(meta.to as string)}`;
    if (a.type === 'MERGE') {
      const merged = (meta.merged as { name?: string | null; email?: string | null; phone?: string | null }[] | undefined) ?? [];
      const differing = (meta.differing as Record<string, string[]> | undefined) ?? {};
      const kept = Object.values(differing).flat();
      return [
        t('duplicates.mergedWith', { count: merged.length, names: merged.map((m) => m.name || m.email || m.phone).filter(Boolean).join(', ') }),
        kept.length ? t('duplicates.alsoKnown', { values: kept.join(', ') }) : '',
      ].filter(Boolean).join('\n');
    }
    return (meta.note as string) || '';
  }

  // A reminder is a task with an hour to it: it reaches the phone when it comes.
  const [taskOpen, setTaskOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskBusy, setTaskBusy] = useState(false);
  const who = lead.name || lead.phone || lead.email || t('table.unknownLead');

  async function addTask(title: string, due: Date | null) {
    if (!title.trim() || taskBusy) return;
    setTaskBusy(true);
    try {
      await onAddTask({ title: title.trim(), leadId: lead.id, dueDate: due?.toISOString() });
      setTaskOpen(false);
      setTaskTitle('');
      setTaskDue('');
    } finally {
      setTaskBusy(false);
    }
  }
  const later = (days: number, hour: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const reminders: { key: string; at: () => Date }[] = [
    { key: 'hour', at: () => new Date(Date.now() + 3_600_000) },
    { key: 'tomorrow', at: () => later(1, 10) },
    { key: 'week', at: () => later(7, 10) },
  ];

  const openTasks = tasks.filter((tk) => !tk.completed);
  const meetingRequest = meetingRequestOf(activities);

  // Writing to the lead opens the composer; a call is logged as it is placed.
  const [compose, setCompose] = useState<Channel | null>(null);
  const contacted = (r: ContactResult) => {
    setActivities((a) => [r.activity, ...a]);
    onContacted?.(lead.id, { firstContactedAt: r.firstContactedAt, lastContactedAt: r.lastContactedAt });
  };
  function logCall() {
    authFetch<ContactResult>(`/leads/${lead.id}/contact`, { method: 'POST', body: JSON.stringify({ channel: 'CALL' }) })
      .then(contacted)
      .catch(() => undefined);
  }
  const waiting = waitingHours(lead);
  // Seen again since the details were left: the latest visit the timeline knows, or the list's.
  const back = returnedAt({ createdAt: lead.createdAt, lastVisitAt: summary?.lastVisitAt ?? lead.lastVisitAt });
  // Their own words when they left their details; a meeting request shows them with its time.
  const wrote = lead.request?.note ?? activities.map(writtenByLead).find(Boolean) ?? null;
  const asked = meetingRequest || lead.request?.meetingAt ? null : (wrote ?? (lead.request?.intent === 'QUOTE' ? t('request.quote') : null));
  // What they wrote is already said above, so what happened does not say it again.
  const events = entries(fixed, asked ? activities.filter((a) => a.type !== 'NOTE' || !writtenByLead(a)) : activities, tasks);
  const shown = whole ? events.filter((e) => matches(e, filter)) : events.slice(0, LATEST);

  function renderActivity(a: LeadActivity) {
    const body = activityText(a);
    const m = (a.metadata ?? {}) as Record<string, unknown>;
    const mine = !!me && m.by === me.sub;
    const isNote = a.type === 'NOTE' && m.manual === true;
    const canDelete = isNote && (mine || me?.role === 'OWNER' || me?.role === 'ADMIN');
    const by = a.author ? (mine ? t('notes.you') : a.author.name) : null;
    return (
      <TimelineLine key={a.id} at={a.createdAt} testId="activity" title={[t(`activity.types.${a.type}`, ACTIVITY_META[a.type].label), by].filter(Boolean).join(' · ')}>
        {editing?.id === a.id ? (
          <div className="mt-1.5 rounded-[14px] bg-elevated">
            <MentionInput
              leadId={lead.id}
              value={editing.text}
              onChange={(text) => setEditing((e) => e && { ...e, text })}
              picked={editing.picked}
              onPick={(p) => setEditing((e) => e && { ...e, picked: p })}
              onSubmit={saveEdit}
              placeholder={t('notes.placeholder')}
              autoFocus
              className="block w-full resize-none bg-transparent px-3.5 py-3 text-md leading-relaxed text-ink outline-none"
            />
            <div className="flex justify-end gap-2 px-2 pb-2">
              <button type="button" onClick={() => setEditing(null)} className="v-btn v-btn-ghost">
                {t('notes.cancel')}
              </button>
              <button type="button" onClick={saveEdit} disabled={!editing.text.trim()} className="v-btn">
                {t('notes.save')}
              </button>
            </div>
          </div>
        ) : (
          body && (
            <p className="mt-0.5 whitespace-pre-wrap break-words text-md leading-relaxed text-muted" dir="auto">
              <NoteText text={body} mentions={mentionsOf(a)} me={me?.sub} />
            </p>
          )
        )}
        {editing?.id !== a.id && (typeof m.editedAt === 'string' || mine || canDelete) && isNote && (
          <div className="mt-1 flex gap-4 text-sm text-muted">
            {typeof m.editedAt === 'string' && <span>{t('notes.edited')}</span>}
            {mine && (
              <button type="button" onClick={() => setEditing({ id: a.id, text: body, picked: mentionsOf(a) })} className="v-hit hover:text-ink">
                {t('notes.edit')}
              </button>
            )}
            {canDelete && (
              <button type="button" onClick={() => deleteNote(a)} className="v-hit hover:text-red-600">
                {t('notes.delete')}
              </button>
            )}
          </div>
        )}
      </TimelineLine>
    );
  }

  const heading = 'text-xl font-semibold text-ink';

  return (
    <>
      {onClose && (
        <div className="flex h-14 shrink-0 items-center px-2.5 sm:absolute sm:end-2 sm:top-2 sm:z-10 sm:h-11 sm:px-0">
          <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-[14px] text-ink hover:bg-elevated" aria-label={t('drawer.close')}>
            <Icon name="arrow-left" size={22} className="rtl:rotate-180 sm:hidden" />
            <Icon name="x" size={18} className="hidden sm:block" />
          </button>
        </div>
      )}

      <div className={`no-scrollbar flex-1 space-y-7 overflow-y-auto px-5 pb-8 md:px-[22px] md:pt-5 ${onClose ? 'pt-0' : 'pt-5'}`}>
        <div>
          {lead.photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={lead.photoUrl} alt="" className="mb-3 h-[72px] w-[72px] rounded-full object-cover ring-1 ring-line" />
          )}
          <input
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={() => commitProfileField('name', editName)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            aria-label={t('add.fields.name')}
            placeholder={t('table.unknownLead')}
            className={`v-title-input -mx-2 w-[calc(100%+1rem)] truncate rounded-[10px] bg-transparent px-2 !text-3xl font-semibold leading-snug text-ink outline-none placeholder:text-faint hover:bg-elevated focus:bg-elevated ${onClose ? 'sm:w-[calc(100%-2rem)]' : ''}`}
          />
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-md text-muted">
            <span className="min-w-0 truncate">{[lead.company, sourceLabel].filter(Boolean).join(' · ')}</span>
            <StageTag stage={stage} stages={stages} />
          </p>

          {(lead.phone || lead.email) && (
            <div className="mt-4 flex gap-2.5">
              {chat && (
                <a
                  href={chat}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => (e.preventDefault(), setCompose('WHATSAPP'))}
                  className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[17px] bg-[#14833b] text-md font-semibold text-white transition-colors hover:bg-[#106d31]"
                >
                  <Icon name="whatsapp" size={20} /> {t('drawer.actions.whatsapp')}
                </a>
              )}
              {lead.phone && (
                <a href={`tel:${lead.phone}`} onClick={logCall} className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[17px] bg-elevated text-md font-medium text-ink transition-colors hover:bg-line">
                  <Icon name="phone" size={18} /> {t('drawer.actions.call')}
                </a>
              )}
              {lead.email && (
                <a
                  href={`mailto:${lead.email}`}
                  onClick={(e) => (e.preventDefault(), setCompose('EMAIL'))}
                  title={t('drawer.actions.email')}
                  className={`flex h-[52px] items-center justify-center gap-2 rounded-[17px] bg-elevated text-md font-medium text-ink transition-colors hover:bg-line ${lead.phone ? 'w-[52px] shrink-0' : 'flex-1'}`}
                >
                  <Icon name="mail" size={18} /> <span className={lead.phone ? 'sr-only' : ''}>{t('drawer.actions.email')}</span>
                </a>
              )}
            </div>
          )}

          {waiting !== null ? (
            <p className="mt-3 text-sm text-[#8d420b] dark:text-[#f3b388]">{t('waiting.banner', { span: waitingSpan(waiting, t) })}</p>
          ) : lead.lastContactedAt ? (
            <p className="mt-3 text-sm text-muted">{t('waiting.lastContact', { when: formatRelativeTime(lead.lastContactedAt, locale) })}</p>
          ) : null}

          {duplicates.length > 0 && (
            <p className="mt-3 rounded-[16px] bg-[#fff3cc] px-4 py-3 text-sm leading-relaxed text-[#4d3700] dark:bg-[#37300f] dark:text-[#eed58a]">
              {t('duplicates.hint', { names: duplicates.map((d) => d.name || d.email || d.phone).join(locale === 'ar' ? '، ' : ', ') })}{' '}
              {onReviewDuplicates && (
                <button type="button" onClick={onReviewDuplicates} className="v-hit font-semibold underline underline-offset-4">
                  {t('duplicates.review')}
                </button>
              )}
            </p>
          )}

          {back && (
            <button
              type="button"
              onClick={() => {
                setWhole(true);
                setFilter('visits');
                story.current?.scrollIntoView({ block: 'start' });
              }}
              data-testid="lead-back-on-card"
              className="mt-3 flex w-full items-center gap-2.5 rounded-[16px] bg-[#e9efff] px-4 py-3 text-start text-md text-ink dark:bg-[#172a52]"
            >
              <Icon name="eye" size={17} className="shrink-0" />
              {t('timeline.backOnCard', { when: formatRelativeTime(back, locale) })}
            </button>
          )}

          {asked && (
            <blockquote className="mt-3.5 rounded-[20px] bg-[#e9efff] px-[18px] py-4 text-ink dark:bg-[#172a52]" data-testid="lead-request">
              <p className="whitespace-pre-wrap break-words text-lg leading-relaxed" dir="auto">
                {asked}
              </p>
              <footer className="mt-1.5 text-sm text-muted">{t('request.left', { when: formatRelativeTime(lead.createdAt, locale) })}</footer>
            </blockquote>
          )}

          {!loadingLog && meetingRequest && (
            <MeetingRequest lead={lead} request={meetingRequest} onChange={(updated) => setActivities((list) => list.map((a) => (a.id === updated.id ? updated : a)))} />
          )}
        </div>

        <section>
          <h3 className={heading}>{t('drawer.stageLabel')}</h3>
          <div role="radiogroup" aria-label={t('drawer.stageLabel')} className="mt-3 flex flex-wrap gap-2">
            {stages.map((st) => (
              <button key={st.id} type="button" role="radio" aria-checked={stage?.id === st.id} disabled={busy} onClick={() => lead.stageId !== st.id && onPatch({ stageId: st.id })} className="v-pick">
                {t(stageKey(st.name), st.name)}
              </button>
            ))}
          </div>
          {stage && isLostStage(stage) && onAskLost && (
            <p className="mt-2.5 flex items-center gap-3 text-md text-muted" data-testid="lead-lost-reason">
              {lead.lostReason && <span>{t(`company:lost.${lead.lostReason}`)}</span>}
              <button type="button" onClick={onAskLost} className="v-hit font-medium text-accent">
                {t(lead.lostReason ? 'company:ask.change' : 'company:ask.add')}
              </button>
            </p>
          )}
        </section>

        <section ref={story} className="scroll-mt-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className={heading}>{t('drawer.story')}</h3>
            <button type="button" onClick={() => setWriting((w) => !w)} aria-expanded={writing} className="v-hit text-md font-medium text-accent">
              {t(writing ? 'notes.cancel' : 'drawer.write')}
            </button>
          </div>
          {writing && (
            <div className="mt-3 rounded-[18px] bg-elevated p-1.5">
              <div className="flex gap-1">
                {LOGGABLE.map((tp) => (
                  <button key={tp} type="button" onClick={() => setLogType(tp)} aria-pressed={logType === tp} className={`min-h-10 flex-1 rounded-[13px] text-sm transition-colors ${logType === tp ? 'bg-surface font-semibold text-ink' : 'text-muted hover:text-ink'}`}>
                    {t(`activity.types.${tp}`, ACTIVITY_META[tp].label)}
                  </button>
                ))}
              </div>
              {logType === 'NOTE' ? (
                <MentionInput
                  leadId={lead.id}
                  value={logText}
                  onChange={setLogText}
                  picked={picked}
                  onPick={setPicked}
                  onSubmit={logActivity}
                  placeholder={t('notes.placeholder')}
                  autoFocus
                  className="block w-full resize-none bg-transparent px-3 py-3 text-md text-ink outline-none placeholder:text-muted"
                />
              ) : (
                <textarea
                  value={logText}
                  onChange={(e) => setLogText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') logActivity();
                  }}
                  placeholder={t('drawer.whatHappened')}
                  aria-label={t('drawer.whatHappened')}
                  autoFocus
                  rows={3}
                  className="block w-full resize-none bg-transparent px-3 py-3 text-md text-ink outline-none placeholder:text-muted"
                />
              )}
              <div className="flex justify-end">
                <button type="button" onClick={logActivity} disabled={!logText.trim() || logging} className="v-btn">
                  {logging ? t('drawer.saving') : t('drawer.log')}
                </button>
              </div>
            </div>
          )}

          {loadingLog ? (
            <div className="mt-4 space-y-3" aria-hidden>
              {[0, 1, 2].map((i) => (
                <div key={i} className="v-skeleton h-5 w-full rounded" />
              ))}
            </div>
          ) : (
            <>
              {whole && (
                <>
                  {summary && <TimelineSummaryStrip summary={summary} activities={activities} tasks={tasks} locale={locale} />}
                  <div role="group" aria-label={t('timeline.filter')} className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5">
                    {TIMELINE_FILTERS.map((f) => (
                      <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f} className="v-pick shrink-0">
                        {t(`timeline.filters.${f}`)}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {shown.length === 0 ? (
                <p className="mt-3 text-md text-muted">{t('timeline.empty')}</p>
              ) : (
                <ol className="mt-3.5 space-y-3.5">
                  {shown.map((e) =>
                    e.kind === 'activity' ? (
                      renderActivity(e.activity)
                    ) : e.kind === 'visit' ? (
                      <VisitRow key={e.id} visit={e} />
                    ) : e.kind === 'task' ? (
                      <TaskRow key={e.id} event={e.event} task={e.task} at={e.at} locale={locale} />
                    ) : (
                      <TimelineLine key={e.id} at={e.at} title={t(BY_THEMSELVES.has(lead.source) ? 'drawer.leftDetails' : 'drawer.leadCreated')} testId="timeline-created">
                        <p className="text-sm text-muted">{[sourceLabel, e.card ? t('timeline.onCard', { card: e.card.name }) : ''].filter(Boolean).join(' · ')}</p>
                      </TimelineLine>
                    ),
                  )}
                </ol>
              )}
              {!whole && events.length > LATEST && (
                <button type="button" onClick={() => setWhole(true)} className="v-hit mt-4 text-md font-medium text-accent">
                  {t('drawer.wholeStory', { n: formatNumber(events.length, locale) })}
                </button>
              )}
            </>
          )}
        </section>

        <section>
          <h3 className={heading}>{t('remind.title')}</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {reminders.map((r) => (
              <button key={r.key} type="button" disabled={taskBusy} onClick={() => void addTask(t('remind.task', { name: who }), r.at())} className="v-pick">
                {t(`remind.${r.key}`)}
              </button>
            ))}
            <button type="button" aria-expanded={taskOpen} onClick={() => setTaskOpen((o) => !o)} className="v-pick">
              {t('remind.other')}
            </button>
          </div>
          {taskOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void addTask(taskTitle, taskDue ? new Date(taskDue) : null);
              }}
              className="mt-3 space-y-2"
            >
              <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder={t('drawer.addTaskPlaceholder')} aria-label={t('drawer.addTaskPlaceholder')} maxLength={200} autoFocus className="v-field" />
              <div className="flex gap-2">
                <input type="datetime-local" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} aria-label={t('tasks.dueDate')} className="v-field min-w-0 flex-1" />
                <button type="submit" disabled={!taskTitle.trim() || taskBusy} className="v-btn !h-auto shrink-0">
                  {t('drawer.addTask')}
                </button>
              </div>
            </form>
          )}
          {tasks.length > 0 && (
            <ul className="mt-3">
              {[...openTasks, ...tasks.filter((tk) => tk.completed).slice(0, 3)].map((tk) => (
                <li key={tk.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1">
                    <input type="checkbox" checked={tk.completed} onChange={() => onToggleTask(tk.id, !tk.completed)} className="h-5 w-5 shrink-0 accent-[hsl(var(--v-accent))]" />
                    <span className={`min-w-0 flex-1 truncate text-md ${tk.completed ? 'text-muted line-through' : 'text-ink'}`}>{tk.title}</span>
                    {tk.dueDate && !tk.completed && <span className={`shrink-0 text-sm ${isOverdue(tk) ? 'text-red-700 dark:text-red-300' : 'text-muted'}`}>{dueWhen(tk.dueDate, locale)}</span>}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Fold title={t('drawer.tabs.info')} hint={[lead.phone, lead.email, lead.value > 0 ? formatMoney(lead.value, locale) : ''].filter(Boolean).join(' · ')} testId="lead-details">
          <div className="space-y-4">
            <Field label={t('drawer.phone')}>
              <Commit value={editPhone} onChange={setEditPhone} onCommit={() => commitProfileField('phone', editPhone)} placeholder={t('drawer.phonePlaceholder')} type="tel" />
            </Field>
            <Field label={t('drawer.email')}>
              <Commit value={editEmail} onChange={setEditEmail} onCommit={() => commitProfileField('email', editEmail)} placeholder={t('drawer.emailPlaceholder')} type="email" />
            </Field>
            <Field label={t('drawer.company')}>
              <Commit value={editCompany} onChange={setEditCompany} onCommit={() => commitProfileField('company', editCompany)} placeholder={t('drawer.companyPlaceholder')} />
            </Field>
            <Field label={t('drawer.dealValue')} hint={currencyLabel(locale)}>
              <Commit value={valueInput} onChange={setValueInput} onCommit={commitValue} placeholder="0" type="number" disabled={busy} />
            </Field>
            <div>
              <p className="mb-1.5 text-sm text-muted">{t('drawer.tempLabel')}</p>
              <div role="radiogroup" aria-label={t('drawer.tempLabel')} className="flex gap-2">
                {TEMPS.map((tp) => (
                  <button key={tp} type="button" role="radio" disabled={busy} aria-checked={lead.temperature === tp} onClick={() => lead.temperature !== tp && onPatch({ temperature: tp })} className="v-pick">
                    <Heat temp={tp} />
                    {t(`temperature.${tp.toLowerCase()}`)}
                  </button>
                ))}
              </div>
            </div>
            <dl className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-md">
              <dt className="text-muted">{t('drawer.sourceLink')}</dt>
              <dd className="text-ink">{sourceLabel}</dd>
              {lead.metAt && (
                <>
                  <dt className="text-muted">{t('drawer.metAt')}</dt>
                  <dd className="text-ink">{lead.metAt}</dd>
                </>
              )}
              {lead.card?.slug && (
                <>
                  <dt className="text-muted">{t('drawer.card')}</dt>
                  <dd dir="ltr" className="truncate text-ink rtl:text-right">
                    /c/{lead.card.slug}
                  </dd>
                </>
              )}
              <dt className="text-muted">{t('table.added')}</dt>
              <dd className="text-ink">{formatDate(lead.createdAt, locale)}</dd>
              <dt className="text-muted">{t('drawer.leadScore')}</dt>
              <dd className="tabular text-ink">{formatNumber(lead.score, locale)}</dd>
            </dl>
            {fields && (
              <CustomFieldsPanel
                fields={fields}
                values={lead.customFields}
                busy={!!busy}
                onChange={(id, value) => onPatch({ customFields: { [id]: value } })}
                onManage={canManageFields && onManageFields ? onManageFields : undefined}
              />
            )}
          </div>
        </Fold>
      </div>
      <AnimatePresence>{compose && <ComposeMessage key={compose} lead={lead} initial={compose} onClose={() => setCompose(null)} onSent={contacted} />}</AnimatePresence>
    </>
  );
}

/** The ways in where someone leaves their own details, on a card. */
const BY_THEMSELVES = new Set(['card_form', 'nfc_scan', 'meeting', 'quote', 'share', 'view']);

/** What the lead wrote themselves when they left their details, if this is that. */
function writtenByLead(a: LeadActivity): string | null {
  const m = (a.metadata ?? {}) as Record<string, unknown>;
  if (m.manual || m.by || (a.type !== 'NOTE' && a.type !== 'MEETING')) return null;
  return typeof m.note === 'string' && m.note.trim() ? m.note.trim() : null;
}

/** A field that is saved on leaving it, or on Enter. */
function Commit({ value, onChange, onCommit, placeholder, type = 'text', disabled }: { value: string; onChange: (v: string) => void; onCommit: () => void; placeholder?: string; type?: 'text' | 'tel' | 'email' | 'number'; disabled?: boolean }) {
  return (
    <input
      type={type}
      min={type === 'number' ? 0 : undefined}
      inputMode={type === 'number' ? 'numeric' : undefined}
      dir={type === 'text' ? undefined : 'ltr'}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onCommit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      placeholder={placeholder}
      className={`v-field ${type === 'text' ? '' : 'rtl:text-right'}`}
    />
  );
}

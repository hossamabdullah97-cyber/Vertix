'use client';

import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import type { Locale } from '@/lib/i18n/config';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { dueWhen, leadClock, type LeadActivity, type Task } from '@/lib/crm';
import { isVia } from '@/lib/visit-source';
import { visitActionKey, visitMinutes, type TimelineSummary, type VisitItem } from '@/lib/timeline';

const CONTACTS = new Set(['CALL', 'EMAIL', 'WHATSAPP', 'MEETING']);

/**
 * The lead at a glance: how often they came to the card (and came back), how
 * often someone reached out, and what is still to do. Visits are as loaded;
 * the rest follows what is logged in the drawer.
 */
export function TimelineSummaryStrip({ summary, activities, tasks, locale }: { summary: TimelineSummary; activities: LeadActivity[]; tasks: Task[]; locale: Locale }) {
  const { t } = useTranslation('crm');
  const contacts = activities.filter((a) => CONTACTS.has(a.type)).length;
  const open = tasks.filter((x) => !x.completed);
  const overdue = open.filter((x) => x.dueDate && new Date(x.dueDate).getTime() < Date.now()).length;
  const stats = [
    {
      key: 'visits',
      icon: 'eye',
      value: summary.visits,
      label: t('timeline.summary.visits', { count: summary.visits }),
      note: summary.lastVisitAt ? t('timeline.summary.lastSeen', { when: formatRelativeTime(summary.lastVisitAt, locale, 'narrow') }) : t('timeline.summary.noVisits'),
      strong: summary.returns > 0 ? t('timeline.summary.returns', { count: summary.returns }) : '',
    },
    { key: 'contacts', icon: 'message', value: contacts, label: t('timeline.summary.contacts', { count: contacts }), note: '', strong: '' },
    {
      key: 'tasks',
      icon: 'check',
      value: open.length,
      label: t('timeline.summary.openTasks', { count: open.length }),
      note: '',
      strong: overdue ? t('timeline.summary.overdue', { count: overdue }) : '',
    },
  ];
  return (
    <div className="mt-5 grid grid-cols-3 gap-2" data-testid="timeline-summary">
      {stats.map((s) => (
        <div key={s.key} className="min-w-0 rounded-[16px] bg-elevated px-3 py-2.5" data-testid={`timeline-stat-${s.key}`}>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <Icon name={s.icon} size={11} />
            <span className="truncate">{s.label}</span>
          </p>
          <p className="tabular mt-0.5 text-lg font-semibold text-ink">{s.value}</p>
          {s.strong && <p className="truncate text-xs font-medium text-accent">{s.strong}</p>}
          {s.note && <p className="truncate text-xs text-muted">{s.note}</p>}
        </div>
      ))}
    </div>
  );
}

/** One thing that happened: when, and what. */
export function TimelineLine({ at, title, testId, children }: { at: string; title: string; testId?: string; children?: React.ReactNode }) {
  const { locale } = useLocale();
  return (
    <li className="flex items-start gap-3.5" data-testid={testId}>
      <time dateTime={at} title={formatDateTime(at, locale)} className="tabular w-[78px] shrink-0 text-md font-medium text-ink">
        {leadClock(at, locale)}
      </time>
      <div className="min-w-0 flex-1">
        <p className="break-words text-md text-ink">{title}</p>
        {children}
      </div>
    </li>
  );
}

/** A visit to the card: when, how they opened it, and what they did there. */
export function VisitRow({ visit }: { visit: VisitItem }) {
  const { t } = useTranslation('crm');
  const minutes = visitMinutes(visit);
  const card = visit.card?.name;
  const title = visit.returning
    ? card ? t('timeline.cameBack', { card }) : t('timeline.cameBackYours')
    : card ? t('timeline.viewed', { card }) : t('timeline.viewedYours');
  // The same thing done twice in one visit reads once, with how many times.
  const did = new Map<string, number>();
  for (const a of visit.actions) {
    const label = t(visitActionKey(a), { platform: a.platform ?? '' });
    did.set(label, (did.get(label) ?? 0) + 1);
  }
  return (
    <TimelineLine at={visit.at} title={title} testId="timeline-visit">
      <p className="text-sm text-muted">{[visit.tapped ? t('timeline.byTap') : isVia(visit.via) ? t(`timeline.by.${visit.via}`) : t('timeline.byLink'), minutes >= 1 ? t('timeline.minutes', { count: minutes }) : ''].filter(Boolean).join(' · ')}</p>
      {did.size > 0 && <p className="text-sm text-muted">{[...did].map(([label, n]) => (n > 1 ? `${label} ×${n}` : label)).join(' · ')}</p>}
    </TimelineLine>
  );
}

/** A task given for this lead, or done. */
export function TaskRow({ event, task, at, locale }: { event: 'created' | 'completed'; task: Task; at: string; locale: Locale }) {
  const { t } = useTranslation('crm');
  const done = event === 'completed';
  return (
    <TimelineLine at={at} title={done ? t('timeline.taskDone') : t('timeline.taskAdded')} testId="timeline-task">
      <p className={`text-sm text-muted ${done ? 'line-through' : ''}`} dir="auto">
        {task.title}
        {!done && task.dueDate && ` · ${t('timeline.due', { date: dueWhen(task.dueDate, locale) })}`}
      </p>
    </TimelineLine>
  );
}

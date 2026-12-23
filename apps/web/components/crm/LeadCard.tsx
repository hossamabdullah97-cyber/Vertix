'use client';

import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { type Lead, type Temp, formatMoney, awaitsReply, leadClock, requestLine, waitingHours, waitingSpan } from '@/lib/crm';
import { useLocale } from '@/components/i18n/LanguageProvider';

const HEAT_LEVEL: Record<Temp, number> = { COLD: 1, WARM: 2, HOT: 3 };
const HEAT_COLOR: Record<Temp, string> = { COLD: 'hsl(var(--v-faint))', WARM: '#d98a1e', HOT: '#e0533f' };

/** Temperature as three bars: one for cold, two for warm, three for hot. */
export function Heat({ temp, label }: { temp: Temp; label?: string }) {
  const level = HEAT_LEVEL[temp];
  return (
    <span className="inline-flex items-end gap-[2px]" role="img" aria-label={label ?? temp.toLowerCase()} title={label}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className="w-[3px] rounded-[1px]"
          style={{ height: 6 + i * 2, background: i <= level ? HEAT_COLOR[temp] : 'hsl(var(--v-border-strong))' }}
        />
      ))}
    </span>
  );
}

/** "Waiting · 2 days": a lead nobody has reached out to yet. */
export function WaitingBadge({ hours, className = '' }: { hours: number; className?: string }) {
  const { t } = useTranslation('crm');
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-2xs font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-200 ${className}`}>
      <Icon name="clock" size={11} />
      {t('waiting.badge', { span: waitingSpan(hours, t) })}
    </span>
  );
}

/** A lead on the board: who, what they asked for, what it is worth and when. Dragged across to move it. */
export function LeadCard({ lead, onOpen, onDragStart, onDragEnd, dragging, selected }: { lead: Lead; onOpen: () => void; onDragStart: () => void; onDragEnd: () => void; dragging?: boolean; selected?: boolean }) {
  const { t } = useTranslation('crm');
  const { locale } = useLocale();
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onOpen();
      }}
      role="button"
      tabIndex={0}
      className={`shrink-0 cursor-pointer rounded-[15px] bg-elevated px-3.5 py-3 outline-none transition-colors hover:bg-line focus-visible:ring-2 focus-visible:ring-accent active:cursor-grabbing max-md:bg-surface ${selected ? 'ring-2 ring-accent' : ''}`}
      // Cards below a column's fold are not laid out or painted until scrolled to.
      style={{ opacity: dragging ? 0.45 : 1, contentVisibility: 'auto', containIntrinsicSize: 'auto 92px' }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-md font-semibold text-ink">{lead.name || lead.email || lead.phone || t('table.unknownLead')}</p>
        {/* Cold is how everyone starts, so only warm and hot are said. */}
        {lead.temperature !== 'COLD' && <Heat temp={lead.temperature} label={t(`temperature.${lead.temperature.toLowerCase()}`)} />}
      </div>
      <p dir="auto" className="truncate text-sm text-muted rtl:text-right ltr:text-left">
        {requestLine(lead, t, locale)}
      </p>
      <div className="mt-2 flex items-center justify-between gap-2 text-sm text-muted">
        <span className={awaitsReply(lead) ? 'text-[#8d420b] dark:text-[#f3b388]' : ''} title={awaitsReply(lead) ? t('waiting.badge', { span: waitingSpan(waitingHours(lead)!, t) }) : undefined}>
          {leadClock(lead.createdAt, locale)}
        </span>
        {lead.value > 0 && <span className="tabular font-medium text-ink">{formatMoney(lead.value, locale)}</span>}
      </div>
    </div>
  );
}

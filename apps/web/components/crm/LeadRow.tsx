'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { authFetch } from '@/lib/client';
import { awaitsReply, leadClock, requestLine, stageTone, stageKey, whatsappHref, waitingHours, waitingSpan, type Lead, type Stage } from '@/lib/crm';

const TONES = {
  new: 'bg-[#fdebdd] text-[#8d420b] dark:bg-[#3a2413] dark:text-[#f3b388]',
  talking: 'bg-[#e3edff] text-[#1448bd] dark:bg-[#172a52] dark:text-[#a9c4ff]',
  offer: 'bg-[#fff3cc] text-[#6c4d00] dark:bg-[#37300f] dark:text-[#eed58a]',
  won: 'bg-[#e1f5e8] text-[#12693a] dark:bg-[#13301f] dark:text-[#86d5a5]',
  lost: 'bg-elevated text-muted',
} as const;

/** Where a lead stands, in its stage's own words. */
export function StageTag({ stage, stages }: { stage: Stage | undefined; stages: Stage[] }) {
  const { t } = useTranslation('crm');
  if (!stage) return null;
  return <span className={`shrink-0 whitespace-nowrap rounded-[9px] px-2.5 py-0.5 text-sm font-medium ${TONES[stageTone(stage, stages)]}`}>{t(stageKey(stage.name), stage.name)}</span>;
}

/**
 * One lead as a line: who, what they asked for, where they stand and when,
 * with a WhatsApp chat one tap away. Opening the chat is written down on the
 * lead, so it stops waiting for an answer.
 */
export function LeadRow({ lead, stages, onOpen, onContacted, selected = false, showStage = true }: { lead: Lead; stages: Stage[]; onOpen: (id: string) => void; onContacted?: (id: string) => void; selected?: boolean; showStage?: boolean }) {
  const { t } = useTranslation('crm');
  const { locale } = useLocale();
  const [answered, setAnswered] = useState(false);
  const chat = lead.phone ? whatsappHref(lead.phone) : null;
  const call = !chat && lead.phone ? `tel:${lead.phone}` : null;
  const name = lead.name || lead.email || lead.phone || t('table.unknownLead');
  const first = [...stages].sort((a, b) => a.order - b.order)[0];
  const stage = stages.find((s) => s.id === lead.stageId) ?? first;
  const said = !!(lead.request?.note || lead.request?.meetingAt || lead.request?.intent === 'QUOTE');
  const beside = (said && lead.company) || lead.phone || lead.email;
  const late = !answered && awaitsReply(lead);

  const reached = (channel: 'WHATSAPP' | 'CALL') => {
    setAnswered(true);
    void authFetch(`/leads/${lead.id}/contact`, { method: 'POST', body: JSON.stringify({ channel }), keepalive: true })
      .then(() => onContacted?.(lead.id))
      .catch(() => undefined);
  };
  const under = (
    <>
      {showStage && <StageTag stage={stage} stages={stages} />}
      <span className={`whitespace-nowrap text-sm ${late ? 'text-[#8d420b] dark:text-[#f3b388]' : 'text-muted'}`} title={late ? t('waiting.badge', { span: waitingSpan(waitingHours(lead)!, t) }) : undefined}>
        {leadClock(lead.createdAt, locale)}
      </span>
    </>
  );

  return (
    <li className={`flex items-center gap-3.5 rounded-[16px] transition-colors md:-mx-3 md:px-3 ${selected ? 'md:bg-elevated' : 'md:hover:bg-elevated/60'}`}>
      <button type="button" onClick={() => onOpen(lead.id)} aria-current={selected || undefined} className="flex min-w-0 flex-1 items-center gap-3 py-2 text-start">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold leading-snug text-ink">{name}</span>
          <span dir="auto" className="block truncate text-md text-muted rtl:text-right ltr:text-left">
            {requestLine(lead, t, locale)}
          </span>
          <span className="mt-1.5 flex items-center gap-2.5 md:hidden">{under}</span>
        </span>
        {/* The room a wide screen has: where they work, or the number they left. */}
        {beside && (
          <span dir="auto" className="hidden w-[30%] shrink-0 truncate text-md text-muted lg:block rtl:text-right ltr:text-left">
            {beside}
          </span>
        )}
        <span className="hidden shrink-0 items-center gap-3.5 md:flex [&>*:last-child]:w-[76px]">{under}</span>
      </button>
      {chat || call ? (
        <a
          href={(chat ?? call)!}
          target={chat ? '_blank' : undefined}
          rel="noreferrer"
          onClick={() => reached(chat ? 'WHATSAPP' : 'CALL')}
          aria-label={`${t(chat ? 'drawer.actions.whatsapp' : 'drawer.actions.call')} ${name}`}
          title={t(chat ? 'drawer.actions.whatsapp' : 'drawer.actions.call')}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] transition-colors ${chat ? 'bg-[#e7f7ed] text-[#14833b] hover:bg-[#d5f0df] dark:bg-[#13301f] dark:text-[#86d5a5]' : 'bg-elevated text-ink hover:bg-line'}`}
        >
          <Icon name={answered ? 'check' : chat ? 'whatsapp' : 'phone'} size={21} />
        </a>
      ) : (
        <span className="w-11 shrink-0" aria-hidden />
      )}
    </li>
  );
}

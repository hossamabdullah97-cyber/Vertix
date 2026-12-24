'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatNumber } from '@/lib/format';
import { formatMoney, stageKey, type Stage } from '@/lib/crm';
import type { LeadQuery, LeadSummary } from '@/lib/lead-lists';
import { LeadCard } from './LeadCard';
import type { useLeadLists } from './useLeadLists';

/** A column shows a handful without scrolling; twenty is plenty to start. */
const COLUMN_PAGE = 20;

/** The same leads as columns, one for each stage: dragged across to move them. Each column reads its own leads, a page at a time. */
export function LeadBoard({
  store,
  stages,
  narrow,
  summary,
  selected,
  onOpen,
  onDrop,
  onError,
}: {
  store: ReturnType<typeof useLeadLists>;
  stages: Stage[];
  narrow: LeadQuery;
  /** The totals, when nothing narrows the board. */
  summary: LeadSummary | null;
  selected: string | null;
  onOpen: (id: string) => void;
  onDrop: (id: string, stage: Stage) => void;
  onError: (e: unknown) => void;
}) {
  const { t } = useTranslation('crm');
  const { locale } = useLocale();
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const { open } = store;
  useEffect(() => {
    for (const s of stages) void open({ ...narrow, stage: s.id }, COLUMN_PAGE).catch(onError);
  }, [stages, narrow, open, onError]);

  return (
    <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 pb-4 md:-mx-7 md:px-7">
      {stages.map((stage) => {
        const query = { ...narrow, stage: stage.id };
        const list = store.listOf(query);
        const items = (list?.ids ?? []).flatMap((id) => (store.byId[id] ? [store.byId[id]!] : []));
        const value = summary?.byStage[stage.id]?.value ?? 0;
        const isOver = over === stage.id;
        return (
          <section
            key={stage.id}
            aria-label={t(stageKey(stage.name), stage.name)}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(stage.id);
            }}
            onDragLeave={() => setOver((s) => (s === stage.id ? null : s))}
            onDrop={(e) => {
              e.preventDefault();
              if (dragId) onDrop(dragId, stage);
              setDragId(null);
              setOver(null);
            }}
            className={`flex max-h-[calc(100vh-240px)] min-h-[320px] w-[272px] shrink-0 flex-col rounded-[20px] p-2.5 transition-colors ${isOver ? 'bg-accent/[0.08] ring-2 ring-inset ring-accent/40' : 'bg-surface max-md:bg-elevated'}`}
          >
            <header className="flex items-center gap-2 px-1.5 pb-2.5 pt-1">
              <h3 className="truncate text-md font-semibold text-ink">{t(stageKey(stage.name), stage.name)}</h3>
              {list && <span className="tabular text-sm text-muted">{formatNumber(list.total, locale)}</span>}
              {value > 0 && <span className="tabular ms-auto text-sm text-muted">{formatMoney(value, locale)}</span>}
            </header>
            <div className="no-scrollbar flex min-h-[80px] flex-1 flex-col gap-2 overflow-y-auto p-0.5">
              {!list || (list.state === 'loading' && !items.length)
                ? [0, 1].map((i) => <div key={i} className="v-skeleton h-[84px] w-full shrink-0 rounded-[14px]" />)
                : items.map((lead) => (
                    <LeadCard key={lead.id} lead={lead} selected={selected === lead.id} dragging={dragId === lead.id} onOpen={() => onOpen(lead.id)} onDragStart={() => setDragId(lead.id)} onDragEnd={() => setDragId(null)} />
                  ))}
              {list?.next && (
                <button type="button" disabled={list.state !== 'ready'} onClick={() => void store.more(query, COLUMN_PAGE).catch(onError)} className="v-btn v-btn-ghost shrink-0 !text-sm">
                  {t('showMore.button', { count: Math.min(list.total - items.length, COLUMN_PAGE), n: formatNumber(Math.min(list.total - items.length, COLUMN_PAGE), locale) })}
                </button>
              )}
              {list?.state === 'ready' && items.length === 0 && (
                <div className="flex items-center justify-center rounded-[14px] border border-dashed border-line-strong py-6 text-sm text-muted">{isOver ? t('board.releaseToDrop') : t('board.noLeads')}</div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

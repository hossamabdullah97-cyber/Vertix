'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { WorkSection } from '@/components/profile/WorkSections';
import type { Section } from '@/lib/client';
import { profileStyle, type ProfileData } from '@/lib/profile';
import { profileStrings } from '@/lib/profileI18n';
import { amountOf, ANY_TRADE, textOf, TRADES, TRADE_WORK, workName, workOrder, type Lang, type Trade, type WorkKind } from '@/lib/work';
import { Switch, Swipe, Word } from './lookParts';
import { ListRow, Rows } from './steps';
import { WorkForm } from './WorkForm';

export const WORK_ICONS: Record<WorkKind, string> = {
  PORTFOLIO: 'image',
  PROJECTS: 'briefcase',
  VIDEO: 'play',
  MENU: 'menu-list',
  FILE: 'file-text',
  OFFERS: 'tag',
  HOURS: 'clock',
  BRANCHES: 'map-pin',
  BOOKING: 'calendar',
  REVIEWS: 'message',
  BEFORE_AFTER: 'compare',
  TEAM: 'users',
  CLIENTS: 'building',
  CREDENTIALS: 'award',
  FAQ: 'help',
  SOCIAL: 'list',
};
/** Those it makes sense to have twice: two galleries, two price lists, two pieces of text. */
const REPEATS: WorkKind[] = ['PORTFOLIO', 'SOCIAL', 'MENU'];

export type WorkDraft = { id: string | null; type: WorkKind; content: Record<string, unknown> };
/** What the open section can be asked by the page around it. */
export interface WorkHandle {
  /** Something is written that the card does not have yet. */
  dirty: () => boolean;
  /** Sent to the card; false when it was refused, with what was written still there. */
  save: () => Promise<boolean>;
  /** What is written is let go. */
  drop: () => void;
}

/** What a section says of itself in a row: how much it holds, or what it is for. */
export function useSectionSays() {
  const { t } = useTranslation('cardEditor');
  return (kind: WorkKind, section?: Section) => {
    const amount = section ? amountOf(kind, section.content) : 0;
    if (!section || !amount) return t(`work.about.${kind}`);
    if (!section.isVisible) return t('steps.hidden');
    return kind === 'HOURS' ? t('work.days', { count: amount }) : kind === 'SOCIAL' ? textOf(section.content.title) || t('work.shown') : t('work.count', { count: amount });
  };
}

/**
 * What the owner does, and the sections that show it: the ones their trade
 * needs come first, under the names it uses. Each opens on a page of its own.
 */
export function WorkList({
  sections,
  trade,
  onTrade,
  onOpen,
  main,
  onMain,
}: {
  sections: Section[];
  trade: Trade | null;
  onTrade: (trade: Trade | null) => void;
  onOpen: (row: string, kind: WorkKind) => void;
  /** The card's first button as it now stands, and the way to change it. */
  main: string;
  onMain: () => void;
}) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const says = useSectionSays();
  const [all, setAll] = useState(false);
  const uiLang = locale === 'ar' ? 'ar' : 'en';

  const first = trade ? TRADE_WORK[trade].kinds : ANY_TRADE;
  const rows = workOrder(trade).flatMap((kind) => {
    const have = sections.filter((s) => s.type === kind);
    if (have.length) return have.map((section, i) => ({ key: i ? section.id : kind, kind, section: section as Section | undefined }));
    return all || first.includes(kind) ? [{ key: kind as string, kind, section: undefined }] : [];
  });

  return (
    <div data-testid="work">
      <p className="mb-1 text-sm text-muted">{t('work.trade')}</p>
      <Swipe label={t('work.trade')}>
        {TRADES.map((x) => (
          <Word key={x} on={trade === x} onPick={() => onTrade(trade === x ? null : x)} testId={`trade-${x}`}>
            {TRADE_WORK[x].label[uiLang]}
          </Word>
        ))}
      </Swipe>
      <div className="mt-4">
        <Rows testId="work-rows">
          {rows.map((r) => {
            const own = textOf(r.section?.content.title);
            const done = !!r.section && r.section.isVisible && amountOf(r.kind, r.section.content) > 0;
            return (
              <ListRow
                key={r.key}
                testId={`work-${r.key}`}
                onOpen={() => onOpen(r.key, r.kind)}
                lead={
                  <span className={`flex h-9 w-9 items-center justify-center rounded-[12px] ${done ? 'bg-[#0b7a53] text-white dark:bg-[#4cc38a] dark:text-[#0b0d10]' : 'bg-elevated text-ink'}`}>
                    <Icon name={done ? 'check' : WORK_ICONS[r.kind]} size={18} />
                  </span>
                }
                title={own && r.kind !== 'SOCIAL' ? own : workName(r.kind, trade, uiLang)}
                now={says(r.kind, r.section)}
                word={<span className={`text-sm ${done ? 'font-medium text-muted' : 'font-semibold text-accent'}`}>{t(done ? 'steps.edit' : 'steps.add')}</span>}
              />
            );
          })}
        </Rows>
      </div>
      {!all && (
        <button type="button" onClick={() => setAll(true)} className="v-btn v-btn-ghost mt-3 !h-[52px] w-full text-md" data-testid="work-all">
          {t('work.all')}
        </button>
      )}
      <div className="mt-3 flex items-center gap-3 rounded-[20px] border border-line py-2.5 pe-2.5 ps-4" data-testid="work-main">
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted">{t('work.firstButton')}</span>
          <span className="block truncate text-md font-semibold text-ink">{main}</span>
        </span>
        <button type="button" onClick={onMain} className="v-btn v-btn-ghost !h-11">
          {t('work.change')}
        </button>
      </div>
    </div>
  );
}

/**
 * One section, written on a page of its own. The card shows it as it is
 * written; it is kept once "Save" is pressed, or if the page is closed.
 */
export function WorkPage({
  kind,
  section,
  trade,
  lang,
  profile,
  handle,
  onSave,
  onLeave,
  onDraft,
  onShow,
  onRemove,
  onAnother,
  wide,
}: {
  kind: WorkKind;
  /** The section as the card has it; none until it is first saved. */
  section?: Section;
  trade: Trade | null;
  /** The card's own language, which its sections are named in. */
  lang: Lang;
  profile: ProfileData;
  handle: React.MutableRefObject<WorkHandle | null>;
  /** Saves a section, or makes it; gives back its id. */
  onSave: (id: string | null, type: WorkKind, content: Record<string, unknown>) => Promise<string>;
  /** The page is being left with a change not saved yet: sent without waiting for an answer. */
  onLeave: (draft: WorkDraft) => void;
  /** What it holds as it is typed, for the card; null once it is closed. */
  onDraft: (draft: WorkDraft | null) => void;
  onShow: (s: Section, visible: boolean) => void;
  onRemove: (s: Section) => void;
  /** A second one of the kind was made: its id. */
  onAnother: (id: string) => void;
  /** Beside the form on a wide screen the card itself shows it; on a phone it is drawn under what is typed. */
  wide: boolean;
}) {
  const { t } = useTranslation('cardEditor');
  const [content, setContent] = useState<Record<string, unknown>>(section?.content ?? {});
  const [another, setAnother] = useState(false);
  const latest = useRef(content);
  const stored = JSON.stringify(section?.content ?? {});
  /** What the card has of it, by the last answer; written here at once on saving. */
  const kept = useRef(stored);
  const written = useRef(false);
  /** A price list typed and not added yet: it goes with the rest. */
  const pending = useRef<(() => void) | null>(null);
  const act = useRef({ onSave, onLeave, onDraft, id: section?.id ?? null });
  act.current = { onSave, onLeave, onDraft, id: section?.id ?? null };

  // The card read again (an undo, another tab) shows here too, unless it is being written.
  useEffect(() => {
    if (written.current) return;
    kept.current = stored;
    latest.current = JSON.parse(stored) as Record<string, unknown>;
    setContent(latest.current);
  }, [stored]);

  const change = (to: Record<string, unknown> | ((held: Record<string, unknown>) => Record<string, unknown>)) => {
    const next = typeof to === 'function' ? to(latest.current) : to;
    latest.current = next;
    written.current = JSON.stringify(next) !== kept.current;
    setContent(next);
    onDraft({ id: act.current.id, type: kind, content: next });
  };

  useEffect(() => {
    // A new one with nothing in it is not a section yet.
    const worth = () => written.current && (!!act.current.id || amountOf(kind, latest.current) > 0);
    handle.current = {
      dirty: () => !!pending.current || worth(),
      save: async () => {
        pending.current?.();
        pending.current = null;
        if (!worth()) return true;
        const sent = latest.current;
        // On its way, or waiting on this device for a connection: not to be sent again if the page is left.
        written.current = false;
        try {
          await act.current.onSave(act.current.id, kind, sent);
        } catch {
          // The page's banner says why; what was written stays to try again.
          written.current = true;
          return false;
        }
        kept.current = JSON.stringify(sent);
        written.current = JSON.stringify(latest.current) !== kept.current;
        return true;
      },
      drop: () => {
        pending.current = null;
        written.current = false;
      },
    };
    // The card beside the form turns to it.
    if (act.current.id) act.current.onDraft({ id: act.current.id, type: kind, content: latest.current });
    const leave = () => {
      pending.current?.();
      pending.current = null;
      if (worth()) act.current.onLeave({ id: act.current.id, type: kind, content: latest.current });
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
      handle.current = null;
      act.current.onDraft(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const amount = amountOf(kind, content);
  return (
    <div data-testid="work-page">
      <WorkForm kind={kind} content={content} onChange={change} trade={trade} lang={lang} pending={pending} />
      {kind !== 'SOCIAL' && amount > 0 && (
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm text-muted">{t('work.title')}</span>
          <input className="v-field" value={typeof content.title === 'string' ? content.title : ''} onChange={(e) => change({ ...content, title: e.target.value })} placeholder={workName(kind, trade, lang)} />
        </label>
      )}
      {!wide && amount > 0 && (
        <div className="mt-5" data-testid="work-preview">
          <p className="mb-2 text-sm text-muted">{t('work.preview')}</p>
          <div dir={lang === 'ar' ? 'rtl' : 'ltr'} data-card-dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} style={profileStyle(profile)} className="overflow-hidden rounded-[20px] bg-[var(--p-surface)] px-[18px] pb-[18px] text-[var(--p-fg)] ring-1 ring-line [&>section]:mt-[18px]">
            <WorkSection profile={profile} section={{ id: 'preview', type: kind, content }} t={profileStrings(lang)} onOpen={(e) => e.preventDefault()} onImage={() => undefined} />
          </div>
        </div>
      )}
      {section && (
        <div className="mt-4 border-t border-line pt-2">
          <Switch on={section.isVisible} onChange={() => onShow(section, !section.isVisible)} title={t('work.show')} testId="work-show" />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {REPEATS.includes(kind) && amountOf(kind, section.content) > 0 && (
              <button
                type="button"
                disabled={another}
                onClick={async () => {
                  setAnother(true);
                  // What is written here is kept first; then a new one, made empty so it has a page of its own.
                  if (await handle.current?.save()) await onSave(null, kind, {}).then(onAnother, () => undefined);
                  setAnother(false);
                }}
                className="v-btn v-btn-ghost !h-11"
              >
                <Icon name={another ? 'loader' : 'plus'} size={15} className={another ? 'animate-spin' : undefined} /> {t('contentPart.another')}
              </button>
            )}
            <button type="button" onClick={() => (handle.current?.drop(), onRemove(section))} className="v-btn v-btn-ghost !h-11 !text-red-700 dark:!text-red-400">
              <Icon name="trash" size={15} /> {t('sections.deleteBlock')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { WorkSection } from '@/components/profile/WorkSections';
import type { Section } from '@/lib/client';
import { profileStyle, type ProfileData } from '@/lib/profile';
import { profileStrings } from '@/lib/profileI18n';
import { amountOf, ANY_TRADE, isWorkKind, textOf, TRADES, TRADE_WORK, workName, workOrder, type Lang, type Trade, type WorkKind } from '@/lib/work';
import { Switch, Swipe, Word } from './lookParts';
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
type Save = (id: string | null, type: WorkKind, content: Record<string, unknown>) => Promise<string>;

export interface WorkPaneProps {
  sections: Section[];
  trade: Trade | null;
  onTrade: (trade: Trade | null) => void;
  /** The card's own language, which its sections are named in. */
  lang: Lang;
  profile: ProfileData;
  /** Saves a section, or makes it; gives back its id. */
  onSave: Save;
  /** The page is being left with a change not saved yet: sent without waiting for an answer. */
  onLeave: (draft: WorkDraft) => void;
  /** What the open section holds as it is typed, for the card; null once it is closed. */
  onDraft: (draft: WorkDraft | null) => void;
  onShow: (s: Section, visible: boolean) => void;
  onRemove: (s: Section) => void;
  /** The section asked for from elsewhere (tapped on the card). */
  asked: string | null;
  onAsked: () => void;
  /** Beside the form on a wide screen the card itself shows it; on a phone it is drawn under what is typed. */
  wide: boolean;
  /** The card's first button as it now stands, and the way to change it. */
  main: string;
  onMain: () => void;
  /** Payments and meeting times, which are kept apart from these. */
  children?: React.ReactNode;
}

/**
 * What the owner does, and the sections that show it: the ones their trade
 * needs come first, under the names it uses. One is open at a time, in its
 * own place, and it shows on the card once there is something in it.
 */
export function WorkPane(props: WorkPaneProps) {
  const { sections, trade, onTrade, lang, asked, onAsked, main, onMain, children } = props;
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const first = trade ? TRADE_WORK[trade].kinds : ANY_TRADE;
  const rows = workOrder(trade).flatMap((kind) => {
    const have = sections.filter((s) => s.type === kind);
    // The first of a kind keeps its row as it is made, so writing in it is not interrupted.
    if (have.length) return have.map((section, i) => ({ key: i ? section.id : kind, kind, section: section as Section | undefined }));
    return all || first.includes(kind) || open === kind ? [{ key: kind as string, kind, section: undefined }] : [];
  });
  useEffect(() => {
    if (!asked) return;
    const row = rows.find((r) => r.section?.id === asked);
    if (row) setOpen(row.key);
    onAsked();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  return (
    <div data-testid="work">
      <Swipe label={t('work.trade')}>
        {TRADES.map((x) => (
          <Word key={x} on={trade === x} onPick={() => (setOpen(null), onTrade(trade === x ? null : x))} testId={`trade-${x}`}>
            {TRADE_WORK[x].label[locale === 'ar' ? 'ar' : 'en']}
          </Word>
        ))}
      </Swipe>
      <div className="mt-2" data-testid="work-rows">
        {rows.map((r) => (
          <WorkRow key={r.key} {...props} row={r.key} kind={r.kind} section={r.section} lang={lang} open={open === r.key} onOpen={(o) => setOpen(o ? r.key : null)} onAnother={(key) => setOpen(key)} />
        ))}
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
      {children && <div className="mt-3 space-y-2.5">{children}</div>}
    </div>
  );
}

function WorkRow({
  row,
  kind,
  section,
  open,
  onOpen,
  onAnother,
  trade,
  lang,
  profile,
  onSave,
  onLeave,
  onDraft,
  onShow,
  onRemove,
  wide,
}: WorkPaneProps & { row: string; kind: WorkKind; section?: Section; open: boolean; onOpen: (open: boolean) => void; onAnother: (key: string) => void }) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [content, setContent] = useState<Record<string, unknown>>(section?.content ?? {});
  const [another, setAnother] = useState(false);
  const saver = useSaver({ id: section?.id ?? null, type: kind, onSave, onLeave, onSaved: (id) => open && onDraft({ id, type: kind, content: latest.current }) });
  const latest = useRef(content);
  latest.current = content;

  // The card read again (an undo, another tab) shows here too, unless it is being written.
  const stored = JSON.stringify(section?.content ?? {});
  useEffect(() => {
    if (!saver.waiting()) setContent(JSON.parse(stored) as Record<string, unknown>);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);

  const change = (to: Record<string, unknown> | ((held: Record<string, unknown>) => Record<string, unknown>)) => {
    const next = typeof to === 'function' ? to(latest.current) : to;
    latest.current = next;
    setContent(next);
    onDraft({ id: saver.id(), type: kind, content: next });
    saver.change(next);
  };

  // Opened, its heading comes to its place if it is low on the screen or was pushed off it; closed, what it held is saved.
  const was = useRef(open);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    if (!open) {
      saver.flush();
      onDraft(null);
      return;
    }
    // The card beside the form turns to it.
    if (section) onDraft({ id: section.id, type: kind, content: latest.current });
    const el = ref.current;
    const top = el?.getBoundingClientRect().top ?? 0;
    if (el && (top > window.innerHeight * 0.45 || top < parseFloat(getComputedStyle(el).scrollMarginTop))) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const amount = amountOf(kind, content);
  const hidden = section && !section.isVisible;
  const name = workName(kind, trade, locale === 'ar' ? 'ar' : 'en');
  const own = textOf(content.title);
  const now = !amount ? t(`work.about.${kind}`) : hidden ? t('work.hidden') : kind === 'HOURS' ? t('work.days', { count: amount }) : kind === 'SOCIAL' ? own || t('work.shown') : t('work.count', { count: amount });
  return (
    <>
      <div ref={ref} className="scroll-mt-[180px] border-b border-line lg:scroll-mt-[124px]" data-testid={`work-${row}`}>
        <button type="button" onClick={() => onOpen(!open)} aria-expanded={open} className="flex min-h-[70px] w-full items-center gap-3.5 text-start">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-elevated text-ink">
            <Icon name={WORK_ICONS[kind]} size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-md font-medium text-ink">{own && kind !== 'SOCIAL' ? own : name}</span>
            <span className="block truncate text-sm text-muted">{now}</span>
          </span>
          <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${amount && !hidden ? 'bg-[#1a7f45] text-white' : 'bg-elevated text-ink'}`}>
            <Icon name={open ? 'minus' : amount ? (hidden ? 'eye-off' : 'check') : 'plus'} size={15} />
          </span>
        </button>
        {open && (
          <div className="pb-6 pt-1" onBlur={() => saver.flush()}>
            <WorkForm kind={kind} content={content} onChange={change} trade={trade} lang={lang} />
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
              <div className="mt-3">
                <Switch on={section.isVisible} onChange={() => onShow(section, !section.isVisible)} title={t('work.show')} testId="work-show" />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {REPEATS.includes(kind) && amount > 0 && !another && (
                    <button type="button" onClick={() => setAnother(true)} className="v-btn v-btn-ghost !h-11">
                      <Icon name="plus" size={15} /> {t('contentPart.another')}
                    </button>
                  )}
                  <button type="button" onClick={() => (saver.drop(), onDraft(null), onOpen(false), onRemove(section))} className="v-btn v-btn-ghost !h-11 !text-red-700 dark:!text-red-400">
                    <Icon name="trash" size={15} /> {t('sections.deleteBlock')}
                  </button>
                </div>
              </div>
            )}
            <button type="button" onClick={() => onOpen(false)} className="v-btn mt-4 !h-12 w-full text-md" data-testid="work-done">
              {t('phoneBar.done')}
            </button>
          </div>
        )}
      </div>
      {another && (
        <Another
          kind={kind}
          onSave={onSave}
          onMade={(id) => {
            setAnother(false);
            onAnother(id);
          }}
        />
      )}
    </>
  );
}

/** A second one of a kind, made empty so it has a row of its own to be written in. */
function Another({ kind, onSave, onMade }: { kind: WorkKind; onSave: Save; onMade: (id: string) => void }) {
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    void onSave(null, kind, {}).then(onMade, () => onMade(''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="flex h-[70px] items-center justify-center border-b border-line text-muted">
      <Icon name="loader" size={18} className="animate-spin" />
    </div>
  );
}

/**
 * Saves what is written a moment after it stops, one save at a time: what
 * changes while one is on its way goes after it, so nothing written is lost
 * and an early answer never lands on a later one. The first makes the section.
 */
function useSaver({ id, type, onSave, onLeave, onSaved }: { id: string | null; type: WorkKind; onSave: Save; onLeave: (d: WorkDraft) => void; onSaved: (id: string) => void }) {
  const s = useRef({ id, next: null as Record<string, unknown> | null, busy: false, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  if (id) s.current.id = id;
  else if (!s.current.busy && !s.current.next) s.current.id = null;
  const act = useRef({ onSave, onLeave, onSaved });
  act.current = { onSave, onLeave, onSaved };

  const send = useRef(async () => {
    const m = s.current;
    clearTimeout(m.timer);
    if (m.busy || !m.next) return;
    const content = m.next;
    m.next = null;
    m.busy = true;
    try {
      m.id = await act.current.onSave(m.id, type, content);
      act.current.onSaved(m.id);
    } catch {
      // The page's banner says why; what was written is tried again with the next change.
      m.next ??= content;
      m.busy = false;
      return;
    }
    m.busy = false;
    if (m.next) void send.current();
  });
  useEffect(() => {
    const m = s.current;
    const leave = () => m.next && act.current.onLeave({ id: m.id, type, content: m.next });
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      clearTimeout(m.timer);
      leave();
    };
  }, [type]);
  return {
    id: () => s.current.id,
    waiting: () => s.current.busy || !!s.current.next,
    change: (content: Record<string, unknown>) => {
      s.current.next = content;
      clearTimeout(s.current.timer);
      s.current.timer = setTimeout(() => void send.current(), 700);
    },
    flush: () => void send.current(),
    drop: () => {
      clearTimeout(s.current.timer);
      s.current.next = null;
    },
  };
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Keyboard, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { CardSection } from '@/lib/card-editor';
import { useStudio, type WorkDraft } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { withLook } from '@/web/profile';
import { amountOf, ANY_TRADE, bookLabel, isWorkKind, menuLabel, projectsLabel, textOf, TRADES, TRADE_WORK, workName, workOrder, type WorkKind } from '@/web/work';
import type { MainAction } from '@/web/look';
import { SitePart } from '../SitePart';
import { Button, Field, Icon, Row, Text } from '../ui';
import { Fold, Opens, SwitchRow, Swipe, Word } from './parts';
import { WorkForm } from './WorkForm';

export const WORK_ICONS: Record<WorkKind, string> = {
  PORTFOLIO: 'image', PROJECTS: 'briefcase', VIDEO: 'play', MENU: 'menu-list', FILE: 'file-text', OFFERS: 'tag', HOURS: 'clock', BRANCHES: 'map-pin', BOOKING: 'calendar',
  REVIEWS: 'message', BEFORE_AFTER: 'compare', TEAM: 'users', CLIENTS: 'building', CREDENTIALS: 'award', FAQ: 'help', SOCIAL: 'list',
};
/** Those it makes sense to have twice: two galleries, two price lists, two pieces of text. */
const REPEATS: WorkKind[] = ['PORTFOLIO', 'SOCIAL', 'MENU'];

/** What the card's first button says, whichever it is. */
export function useMainName() {
  const { t } = useTranslation('cardEditor');
  const { look, uiLang } = useStudio();
  return (m: MainAction) => (m === 'menu' ? menuLabel(look.trade, uiLang) : m === 'projects' ? projectsLabel(look.trade, uiLang) : m === 'booking' ? bookLabel(look.trade, uiLang) : t(`look.main.${m}`));
}

/** The section open in the pane: its row, and what kind of section it is. */
export type WorkOpen = { row: string; kind: WorkKind };

/**
 * What the owner does, and the sections that show it: the ones their trade
 * needs come first, under the names it uses. One is opened at a time, alone
 * on the page, and shows on the card once there is something in it
 * (apps/web/components/studio/WorkPane.tsx).
 */
export function WorkPane({ open, away, onOpen, onMain }: { open: WorkOpen | null; /** Being left: what is written is saved now. */ away: boolean; onOpen: (open: WorkOpen | null) => void; onMain: () => void }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { sections, look, onLook, main, uiLang } = useStudio();
  const mainName = useMainName();
  const trade = look.trade;
  const [all, setAll] = useState(false);

  const first = trade ? TRADE_WORK[trade].kinds : ANY_TRADE;
  const rows = workOrder(trade).flatMap((kind) => {
    const have = sections.filter((s) => s.type === kind);
    // The first of a kind keeps its row as it is made, so writing in it is not interrupted.
    if (have.length) return have.map((section, i) => ({ key: i ? section.id : kind, kind, section: section as CardSection | undefined }));
    return all || first.includes(kind) || open?.row === kind ? [{ key: kind as string, kind, section: undefined }] : [];
  });
  return (
    <View>
      {!open && <Swipe label={t('work.trade')} at={trade ? TRADES.indexOf(trade) : undefined}>
        {TRADES.map((x) => (
          // Another trade starts from its own first button, not the one picked for the last.
          <Word key={x} on={trade === x} testID={`trade-${x}`} onPick={() => (onLook({ trade: trade === x ? null : x, cta: null }))}>
            {TRADE_WORK[x].label[uiLang]}
          </Word>
        ))}
      </Swipe>}
      <View style={{ marginTop: open ? 0 : 8 }}>
        {rows.filter((r) => !open || r.key === open.row).map((r) => (
          <WorkRow key={r.key} row={r.key} kind={r.kind} section={r.section} open={open?.row === r.key} away={away} onOpen={(o) => onOpen(o ? { row: r.key, kind: r.kind } : null)} onAnother={(row) => onOpen({ row, kind: r.kind })} />
        ))}
      </View>
      {!open && !all && <Button small label={t('work.all')} kind="ghost" onPress={() => setAll(true)} style={{ marginTop: 4, alignSelf: 'flex-start', paddingHorizontal: 0 }} testID="work-all" />}
      {!open && <Row gap={12} style={{ marginTop: 12, borderRadius: 20, backgroundColor: c.canvas, paddingVertical: 10, paddingStart: 16, paddingEnd: 10 }}>
        <View style={{ flex: 1 }}>
          <Text size="sm" tone="muted">
            {t('work.firstButton')}
          </Text>
          <Text weight="medium" numberOfLines={1}>
            {mainName(main)}
          </Text>
        </View>
        <Button small kind="ghost" label={t('work.change')} onPress={onMain} testID="work-main" />
      </Row>}
    </View>
  );
}

function WorkRow({ row, kind, section, open, away, onOpen, onAnother }: { row: string; kind: WorkKind; section?: CardSection; open: boolean; away: boolean; onOpen: (open: boolean) => void; onAnother: (key: string) => void }) {
  const { t } = useTranslation('cardEditor');
  const { t: app } = useTranslation();
  const c = useColors();
  const { look, lang, uiLang, setWorkDraft, saveWork, showWork, removeWork } = useStudio();
  const trade = look.trade;
  const [content, setContent] = useState<Record<string, unknown>>(section?.content ?? {});
  const latest = useRef(content);
  latest.current = content;
  const [making, setMaking] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const here = open && !away;
  const isOpen = useRef(here);
  isOpen.current = here;
  const saver = useSaver(section?.id ?? null, kind, (id) => isOpen.current && setWorkDraft({ id, type: kind, content: latest.current }));

  // The card read again (an undo) shows here too, unless it is being written.
  const stored = JSON.stringify(section?.content ?? {});
  useEffect(() => {
    if (!saver.waiting()) setContent(JSON.parse(stored) as Record<string, unknown>);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);

  const change = (to: Record<string, unknown> | ((held: Record<string, unknown>) => Record<string, unknown>)) => {
    const next = typeof to === 'function' ? to(latest.current) : to;
    latest.current = next;
    setContent(next);
    setWorkDraft({ id: saver.id(), type: kind, content: next });
    saver.change(next);
  };

  // Opened, the card shows it as it is written; closed, what it held is saved.
  const was = useRef(false);
  useEffect(() => {
    if (was.current === here) return;
    was.current = here;
    if (!here) {
      // A price list typed and not added yet goes with it.
      pending.current?.();
      pending.current = null;
      saver.flush();
      setWorkDraft(null);
      return;
    }
    if (section) setWorkDraft({ id: section.id, type: kind, content: latest.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here]);
  const drafted = useRef(setWorkDraft);
  drafted.current = setWorkDraft;
  useEffect(() => () => void (isOpen.current && drafted.current(null)), []);

  const amount = amountOf(kind, content);
  const hidden = section && !section.isVisible;
  const own = textOf(content.title);
  const now = !amount ? t(`work.about.${kind}`) : hidden ? t('work.hidden') : kind === 'HOURS' ? t('work.days', { count: amount }) : kind === 'SOCIAL' ? own || t('work.shown') : t('work.count', { count: amount });
  const live = amount > 0 && !hidden;
  if (!open)
    return (
      <Opens
        testID={`work-${row}`}
        icon={WORK_ICONS[kind]}
        title={own && kind !== 'SOCIAL' ? own : workName(kind, trade, uiLang)}
        now={now}
        open={false}
        onOpen={onOpen}
        mark={
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: live ? '#1A7F45' : c.canvas, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={amount ? (hidden ? 'eye-off' : 'check') : 'plus'} size={15} color={live ? '#FFFFFF' : c.ink} />
          </View>
        }
      />
    );
  return (
    <View style={{ gap: 24 }} testID={`work-${row}`}>
      <WorkForm kind={kind} content={content} onChange={change} trade={trade} lang={lang} pending={pending} />
      {section || amount > 0 ? (
        <Fold title={t('infoPart.more')} hint={app('editor.steps.moreWork')} testID="work-more">
          {kind !== 'SOCIAL' && amount > 0 && <Field label={t('work.title')} value={typeof content.title === 'string' ? content.title : ''} onChangeText={(title) => change({ ...content, title })} placeholder={workName(kind, trade, lang)} />}
          {section && (
            <View>
              <SwitchRow on={section.isVisible} onChange={() => showWork(section, !section.isVisible)} title={t('work.show')} testID="work-show" />
              <Row gap={8} style={{ flexWrap: 'wrap', marginTop: 8 }}>
                {REPEATS.includes(kind) && amount > 0 && (
                  <Button
                    small
                    kind="secondary"
                    icon="plus"
                    busy={making}
                    label={t('contentPart.another')}
                    onPress={() => {
                      setMaking(true);
                      // Made empty so it has a row of its own to be written in.
                      saveWork(null, kind, {}).then(onAnother, () => undefined).finally(() => setMaking(false));
                    }}
                  />
                )}
                <Button small kind="danger" icon="trash" label={t('sections.deleteBlock')} testID="work-delete" onPress={() => (saver.drop(), setWorkDraft(null), onOpen(false), void removeWork(section))} />
              </Row>
            </View>
          )}
        </Fold>
      ) : null}
    </View>
  );
}

/**
 * Saves what is written a moment after it stops, one save at a time: what
 * changes while one is on its way goes after it, so nothing written is lost
 * and an early answer never lands on a later one. The first makes the section.
 */
function useSaver(id: string | null, type: WorkKind, onSaved: (id: string) => void) {
  const { saveWork, leaveWork } = useStudio();
  const s = useRef({ id, next: null as Record<string, unknown> | null, busy: false, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  if (id) s.current.id = id;
  else if (!s.current.busy && !s.current.next) s.current.id = null;
  const act = useRef({ saveWork, leaveWork, onSaved });
  act.current = { saveWork, leaveWork, onSaved };

  const send = useRef(async () => {
    const m = s.current;
    clearTimeout(m.timer);
    if (m.busy || !m.next) return;
    const content = m.next;
    m.next = null;
    m.busy = true;
    try {
      m.id = await act.current.saveWork(m.id, type, content);
      act.current.onSaved(m.id);
    } catch {
      // The banner says why; what was written is tried again with the next change.
      m.next ??= content;
      m.busy = false;
      return;
    }
    m.busy = false;
    if (m.next) void send.current();
  });
  useEffect(() => {
    const m = s.current;
    const sub = AppState.addEventListener('change', (state) => state !== 'active' && void send.current());
    return () => {
      sub.remove();
      clearTimeout(m.timer);
      if (m.next) act.current.leaveWork({ id: m.id, type, content: m.next } satisfies WorkDraft);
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


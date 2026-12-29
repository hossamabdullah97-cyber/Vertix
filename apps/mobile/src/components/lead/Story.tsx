import { useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { date, relative, time } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { write } from '@/lib/outbox';
import { sure } from '@/lib/say';
import { useSession } from '@/lib/session';
import { fonts, radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { LOGGABLE, stageKey, type ActivityType, type LeadActivity, type Stage, type Task } from '@/web/crm';
import { activeMention, insertMention, keptMentions, matchMembers, splitMentions, type Mention } from '@/web/mentions';
import { paymentBrand } from '@/web/paymentBrands';
import type { Mentionable } from '@/web/shared';
import { isVia } from '@/web/visit-source';
import { entries, matches, TIMELINE_FILTERS, visitActionKey, visitMinutes, type CreatedItem, type Entry, type TimelineFilter, type VisitItem } from '@/web/timeline';
import { Button, Card, Icon, Notice, Row, SectionTitle, Segmented, Text, useFill } from '../ui';
import { Quiet } from '../studio/parts';

const ICON: Record<string, string> = { CALL: 'phone', WHATSAPP: 'whatsapp', EMAIL: 'mail', MEETING: 'calendar', NOTE: 'file-text', STAGE_CHANGE: 'chart-bar', MERGE: 'users', SCAN: 'scan' };
/** How many of the latest show before all of it is asked for. */
const LATEST = 5;

/**
 * What happened with a lead, newest first: their visits, what was said and
 * written, and its tasks; and writing down something new, with colleagues
 * named by @ (apps/web/components/crm/LeadPanel.tsx).
 */
export function Story({ leadId, fixed, activities, setActivities, tasks, stages, onKept }: { leadId: string; fixed: (VisitItem | CreatedItem)[]; activities: LeadActivity[]; setActivities: (change: (list: LeadActivity[]) => LeadActivity[]) => void; tasks: Task[]; stages: Stage[]; /** Kept on the phone until there is a connection. */ onKept: () => void }) {
  const { t } = useTranslation('crm');
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [whole, setWhole] = useState(false);
  const [type, setType] = useState<ActivityType>('NOTE');
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Mention[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const all = useMemo(() => entries(fixed, activities, tasks), [fixed, activities, tasks]);
  const shown = whole ? all.filter((e) => matches(e, filter)) : all.slice(0, LATEST);

  async function log() {
    const note = text.trim();
    if (!note) return;
    setBusy(true);
    setError(null);
    try {
      const mentions = type === 'NOTE' ? keptMentions(note, picked).map((m) => m.id) : [];
      const r = await write<LeadActivity>(`/leads/${leadId}/activities`, { method: 'POST', json: { type, note, ...(mentions.length ? { mentions } : {}) } });
      setText('');
      setPicked([]);
      if (r.queued) onKept();
      else setActivities((list) => [r.data, ...list]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>{t('drawer.story')}</SectionTitle>
      <Card style={{ gap: 10 }}>
        <Segmented<ActivityType> value={type} onChange={setType} options={LOGGABLE.map((v) => ({ value: v, label: t(`activity.types.${v}`) }))} />
        <NoteBox leadId={leadId} value={text} onChange={setText} picked={picked} onPick={setPicked} mentions={type === 'NOTE'} placeholder={t(type === 'NOTE' ? 'notes.placeholder' : 'drawer.whatHappened')} testID="lead-note" />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label={t('drawer.log')} small onPress={() => void log()} busy={busy} disabled={!text.trim()} style={{ alignSelf: 'flex-end', minWidth: 110 }} testID="lead-add-note" />
      </Card>
      {whole && <Segmented<TimelineFilter> value={filter} onChange={setFilter} options={TIMELINE_FILTERS.map((v) => ({ value: v, label: t(`timeline.filters.${v}`) }))} />}
      <Card style={{ paddingVertical: 10 }}>
        {shown.length ? (
          shown.map((e, i) => <Line key={e.id} entry={e} first={i === 0} last={i === shown.length - 1} leadId={leadId} stages={stages} setActivities={setActivities} />)
        ) : (
          <Text tone="muted" style={{ paddingVertical: 8 }}>
            {t('timeline.empty')}
          </Text>
        )}
      </Card>
      {!whole && all.length > LATEST && <Button label={t('drawer.wholeStory', { n: all.length })} kind="secondary" onPress={() => setWhole(true)} testID="lead-whole-story" />}
    </View>
  );
}

/** Where a note is written; typing @ offers the colleagues who can see the lead. */
function NoteBox({ leadId, value, onChange, picked, onPick, mentions, placeholder, testID }: { leadId: string; value: string; onChange: (v: string) => void; picked: Mention[]; onPick: (m: Mention[]) => void; mentions: boolean; placeholder: string; testID?: string }) {
  const c = useColors();
  const fill = useFill();
  const caret = useRef(0);
  const [typing, setTyping] = useState<{ start: number; query: string } | null>(null);
  const members = useApi<Mentionable[]>(mentions && typing ? `/leads/${leadId}/mentionable` : null);
  const offered = typing ? matchMembers(members.data ?? [], typing.query, 4) : [];
  const look = (text: string, at: number) => setTyping(mentions ? activeMention(text, at) : null);
  return (
    <View style={{ gap: 8 }}>
      <TextInput
        value={value}
        onChangeText={(v) => {
          // The caret is told after the text: what was added moves it.
          caret.current = Math.max(0, caret.current + v.length - value.length);
          onChange(v);
          look(v, caret.current);
        }}
        onSelectionChange={(e) => {
          caret.current = e.nativeEvent.selection.start;
          look(value, caret.current);
        }}
        placeholder={placeholder}
        placeholderTextColor={c.faint}
        accessibilityLabel={placeholder}
        multiline
        style={{ minHeight: 84, borderRadius: radius.md, backgroundColor: fill, paddingHorizontal: 15, paddingTop: 13, paddingBottom: 13, color: c.ink, fontFamily: fonts.regular, fontSize: 16, textAlignVertical: 'top', textAlign: 'auto' }}
        testID={testID}
      />
      {offered.map((m) => (
        <Pressable
          key={m.id}
          accessibilityRole="button"
          onPress={() => {
            const next = insertMention(value, typing!.start, caret.current, m.name);
            caret.current = next.caret;
            onChange(next.text);
            onPick([...picked.filter((p) => p.id !== m.id), { id: m.id, name: m.name }]);
            setTyping(null);
          }}
          style={{ minHeight: 46, borderRadius: 14, backgroundColor: c.accentSoft, paddingHorizontal: 14, justifyContent: 'center' }}
        >
          <Text weight="medium" tone="accent">
            @{m.name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** One thing that happened, on the line that joins it to the ones around it. */
function Line({ entry: e, first, last, leadId, stages, setActivities }: { entry: Entry; first: boolean; last: boolean; leadId: string; stages: Stage[]; setActivities: (change: (list: LeadActivity[]) => LeadActivity[]) => void }) {
  const { t } = useTranslation('crm');
  const c = useColors();
  const { me, workspace } = useSession();
  const [editing, setEditing] = useState<{ text: string; picked: Mention[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const stageName = (id: unknown) => {
    const s = stages.find((x) => x.id === id);
    return s ? t(stageKey(s.name), s.name) : t('drawer.unassigned');
  };
  const comma = currentLang() === 'ar' ? '، ' : ', ';

  let icon = 'sparkle';
  let title = '';
  let body = '';
  let named: Mention[] = [];
  let mine = false;
  let mayDelete = false;
  let edited = false;
  const theirs = e.kind === 'visit' || e.kind === 'created';
  if (e.kind === 'visit') {
    icon = 'eye';
    title = t(e.returning ? 'timeline.cameBackYours' : 'timeline.viewedYours');
    const minutes = visitMinutes(e);
    body = [t(e.tapped ? 'timeline.byTap' : isVia(e.via) ? `timeline.by.${e.via}` : 'timeline.byLink'), ...e.actions.map((a) => t(visitActionKey(a), { platform: a.platform ? paymentBrand(a.platform).label : '' })), minutes ? t('timeline.minutes', { count: minutes }) : ''].filter(Boolean).join(comma);
  } else if (e.kind === 'created') {
    icon = 'user-plus';
    title = t('drawer.leadCreated');
    body = [e.source ? t(`sources.${e.source}`, { defaultValue: e.source }) : '', e.card?.name].filter(Boolean).join(' · ');
  } else if (e.kind === 'task') {
    icon = e.event === 'completed' ? 'check' : 'clock';
    title = t(e.event === 'completed' ? 'timeline.taskDone' : 'timeline.taskAdded');
    body = e.task.title;
  } else {
    const a = e.activity;
    const m = a.metadata ?? {};
    icon = ICON[a.type] ?? 'sparkle';
    mine = !!me && m.by === me.id;
    const note = a.type === 'NOTE' && m.manual === true;
    mayDelete = note && (mine || workspace?.role === 'OWNER' || workspace?.role === 'ADMIN');
    edited = typeof m.editedAt === 'string';
    title = [t(`activity.types.${a.type}`, { defaultValue: t('activity.fallback') }), a.author ? (mine ? t('notes.you') : a.author.name) : ''].filter(Boolean).join(' · ');
    named = Array.isArray(m.mentions) ? (m.mentions as Mention[]) : [];
    if (a.type === 'STAGE_CHANGE') body = `${stageName(m.from)} ${currentLang() === 'ar' ? '←' : '→'} ${stageName(m.to)}`;
    else if (a.type === 'MERGE') {
      const merged = Array.isArray(m.merged) ? (m.merged as { name?: string | null; email?: string | null; phone?: string | null }[]) : [];
      const kept = Object.values((m.differing as Record<string, string[]> | undefined) ?? {}).flat();
      body = [t('duplicates.mergedWith', { count: merged.length, names: merged.map((x) => x.name || x.email || x.phone).filter(Boolean).join(comma) }), kept.length ? t('duplicates.alsoKnown', { values: kept.join(comma) }) : ''].filter(Boolean).join('\n');
    } else body = typeof m.note === 'string' ? m.note : '';
    if (!note) mine = false;
  }

  const id = e.kind === 'activity' ? e.activity.id : '';
  async function save() {
    if (!editing?.text.trim()) return;
    setBusy(true);
    try {
      const next = await api<LeadActivity>(`/leads/${leadId}/notes/${id}`, { method: 'PATCH', json: { note: editing.text.trim(), mentions: keptMentions(editing.text, editing.picked).map((m) => m.id) } });
      setActivities((list) => list.map((a) => (a.id === next.id ? next : a)));
      setEditing(null);
    } catch {
      // Kept open, as it was written.
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!(await sure(t('notes.confirmDelete'), t('notes.delete')))) return;
    await api(`/leads/${leadId}/notes/${id}`, { method: 'DELETE' }).then(() => setActivities((list) => list.filter((a) => a.id !== id)), () => undefined);
  }

  const today = Date.now() - new Date(e.at).getTime() < 86_400_000;
  return (
    <Row gap={13} align="flex-start" style={{ paddingVertical: 10 }}>
      {!(first && last) && <View style={{ position: 'absolute', start: 16, width: 2, top: first ? 24 : 0, bottom: last ? undefined : 0, height: last ? 24 : undefined, backgroundColor: c.line }} />}
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: theirs ? c.accentSoft : c.elevated, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={17} color={theirs ? c.accentText : c.muted} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text weight="medium">{title}</Text>
        {editing ? (
          <View style={{ gap: 8, marginTop: 4 }}>
            <NoteBox leadId={leadId} value={editing.text} onChange={(text) => setEditing((x) => x && { ...x, text })} picked={editing.picked} onPick={(p) => setEditing((x) => x && { ...x, picked: p })} mentions placeholder={t('notes.placeholder')} />
            <Row gap={16} style={{ justifyContent: 'flex-end' }}>
              <Quiet label={t('notes.cancel')} tone="muted" onPress={() => setEditing(null)} />
              <Button label={t('notes.save')} small busy={busy} onPress={() => void save()} />
            </Row>
          </View>
        ) : body ? (
          <Text tone="muted">
            {splitMentions(body, named).map((p, i) => (p.mention ? <Text key={i} tone="accent" weight="medium">{p.text}</Text> : p.text))}
          </Text>
        ) : null}
        <Row gap={14}>
          <Text size="xs" tone="faint">
            {today ? relative(e.at) : `${date(e.at, { day: 'numeric', month: 'short' })}${comma}${time(e.at)}`}
            {edited ? ` · ${t('notes.edited')}` : ''}
          </Text>
          {mine && !editing && <Quiet label={t('notes.edit')} tone="muted" onPress={() => setEditing({ text: body, picked: named })} />}
          {mayDelete && !editing && <Quiet label={t('notes.delete')} tone="muted" onPress={() => void remove()} />}
        </Row>
      </View>
    </Row>
  );
}

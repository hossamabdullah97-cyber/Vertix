import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { relative } from '@/lib/format';
import { sure } from '@/lib/say';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { ACTIONS, fieldsFor, isHookUrl, isPlaceholderUrl, LIVE_EVENTS, OPERATORS, type Action, type AutomationDraft, type Condition } from '@/web/integrations';
import { Mark } from '../Setting';
import { Choice, Quiet, RoundButton } from '../studio/parts';
import { Badge, Button, Card, Divider, Empty, Field, Ghost, ListItem, Notice, Row, Segmented, Sheet, Text, Toggle } from '../ui';
import { CODE, eventLabel, eventOptions, LTR, Section, type Handoff } from './shared';

interface Automation extends AutomationDraft {
  id: string;
  enabled: boolean;
  runCount: number;
  lastRunAt: string | null;
}
interface Template extends AutomationDraft {
  key: string;
  description: string;
}
interface Run {
  id: string;
  automationId: string;
  event: string;
  status: string;
  results: { type: string; ok: boolean; detail: string }[] | null;
  createdAt: string;
}
const ICON: Record<string, string> = { notify: 'bell', task: 'check', webhook: 'send' };
const blank = (): AutomationDraft => ({ name: '', trigger: 'lead.created', matchType: 'ALL', conditions: [], actions: [{ type: 'notify', config: {} }] });

/** What happens by itself when something else does: made from a ready one or from nothing, turned on and off, and how it ran. */
export function Automations({ manage, handoff, onHandled }: { manage: boolean; handoff: Handoff | null; onHandled: () => void }) {
  const { t } = useTranslation('integrations');
  const list = useApi<Automation[]>('/automations');
  const runs = useApi<Run[]>('/automations/runs');
  const ready = useApi<{ templates: Template[] }>('/automations/templates');
  const templates = useMemo(() => ready.data?.templates ?? [], [ready.data]);
  const [draft, setDraft] = useState<AutomationDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const items = list.data;
  const names = new Map((items ?? []).map((a) => [a.id, a.name]));
  const nameOf = (x: Template) => t(`automations.templateNames.${x.key}`, { defaultValue: x.name });
  const from = (x: Template): AutomationDraft => ({
    name: nameOf(x),
    trigger: x.trigger,
    matchType: x.matchType,
    conditions: x.conditions.map((k) => ({ ...k })),
    // A ready one's address is only an example: the person writes their own.
    actions: x.actions.map((a) => ({ type: a.type, config: isPlaceholderUrl(a.config.url) ? { ...a.config, url: '' } : { ...a.config } })),
  });
  useEffect(() => {
    if (handoff?.kind !== 'automation' || !templates.length) return;
    const x = templates.find((k) => k.key === handoff.template);
    if (x && manage) setDraft(from(x));
    onHandled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoff, templates, manage]);

  async function flip(a: Automation) {
    const set = (enabled: boolean) => list.setData((l) => l?.map((x) => (x.id === a.id ? { ...x, enabled } : x)) ?? null);
    set(!a.enabled);
    setError(null);
    try {
      await api(`/automations/${a.id}`, { method: 'PATCH', json: { enabled: !a.enabled } });
    } catch (e) {
      set(a.enabled);
      setError((e as Error).message);
    }
  }
  const changed = () => Promise.all([list.refresh(), runs.refresh()]);

  return (
    <>
      <Text tone="muted">{t('automations.intro')}</Text>
      {error || (list.error && !items) ? <Notice tone="danger">{error ?? list.error}</Notice> : null}
      {!items && !list.error ? [0, 1].map((i) => <Ghost key={i} height={110} />) : null}
      {items && !items.length ? <Empty icon="bolt" title={t('automations.emptyTitle')} body={t('automations.emptyBody')} /> : null}
      {items && manage ? <Button label={t('automations.new')} icon="plus" onPress={() => setDraft(blank())} testID="automation-new" /> : null}
      {(items ?? []).map((a) => (
        <Card key={a.id} style={{ gap: 12 }}>
          <Row gap={12} align="flex-start">
            <Pressable accessibilityRole="button" disabled={!manage} onPress={() => setDraft({ id: a.id, name: a.name, trigger: a.trigger, matchType: a.matchType, conditions: a.conditions.map((k) => ({ ...k })), actions: a.actions.map((k) => ({ type: k.type, config: { ...k.config } })) })} style={{ flex: 1, gap: 4 }} testID="automation">
              <Text weight="semibold" tone={a.enabled ? undefined : 'muted'}>
                {a.name}
              </Text>
              <Text size="sm" tone="muted">
                {[eventLabel(t, a.trigger), a.conditions.length ? t('automations.conditions', { count: a.conditions.length }) : '', a.runCount ? t('automations.runs', { count: a.runCount }) : t('automations.neverRan'), a.lastRunAt ? t('automations.lastRun', { time: relative(a.lastRunAt) }) : ''].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
            <Toggle value={a.enabled} disabled={!manage} label={t('automations.toggle', { name: a.name })} onChange={() => void flip(a)} testID="automation-on" />
          </Row>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {a.actions.map((x, i) => (
              <Badge key={i} label={t(`automations.actions.${x.type}`, { defaultValue: x.type })} tone={a.enabled ? 'accent' : 'neutral'} />
            ))}
          </Row>
        </Card>
      ))}
      {items && !items.length && templates.length ? (
        <Section title={t('automations.templates')}>
          <Card padded={false}>
            {templates.map((x, i) => (
              <View key={x.key}>
                {i > 0 && <Divider />}
                <ListItem title={nameOf(x)} subtitle={t(`automations.templateBodies.${x.key}`, { defaultValue: x.description })} subtitleLines={3} leading={<Mark icon={ICON[x.actions[0]?.type ?? ''] ?? 'bolt'} />} onPress={manage ? () => setDraft(from(x)) : undefined} testID={`template-${x.key}`} />
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
      {runs.data?.length ? (
        <Section title={t('automations.recent')}>
          <Card padded={false}>
            {runs.data.slice(0, 12).map((r, i) => {
              const bad = (r.results ?? []).find((x) => !x.ok);
              return (
                <View key={r.id}>
                  {i > 0 && <Divider />}
                  <ListItem title={names.get(r.automationId) ?? t('automations.removed')} subtitle={[eventLabel(t, r.event), relative(r.createdAt), bad?.detail].filter(Boolean).join(' · ')} subtitleLines={3} trailing={<Badge label={t(`automations.run.${r.status}`, { defaultValue: r.status })} tone={r.status === 'SUCCESS' ? 'success' : r.status === 'FAILED' ? 'danger' : 'warning'} />} />
                </View>
              );
            })}
          </Card>
        </Section>
      ) : null}
      {draft ? <Builder start={draft} templates={templates.map((x) => ({ key: x.key, name: nameOf(x), make: () => from(x) }))} onClose={() => setDraft(null)} onChange={changed} /> : null}
    </>
  );
}

/** When this, only if that, then do these: one page, three steps. */
function Builder({ start, templates, onClose, onChange }: { start: AutomationDraft; templates: { key: string; name: string; make: () => AutomationDraft }[]; onClose: () => void; onChange: () => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const [d, setD] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<AutomationDraft>) => setD((x) => ({ ...x, ...patch }));
  const setCondition = (i: number, patch: Partial<Condition>) => set({ conditions: d.conditions.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const setAction = (i: number, patch: Partial<Action>) => set({ actions: d.actions.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const configure = (i: number, patch: Record<string, unknown>) => setAction(i, { config: { ...d.actions[i]!.config, ...patch } });
  const fields = fieldsFor(d.trigger);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      onClose();
      await onChange();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  const save = () => {
    if (!d.name.trim()) return setError(t('automations.form.needName'));
    if (d.actions.some((a) => a.type === 'webhook' && !isHookUrl(String(a.config.url ?? '')))) return setError(t('automations.form.needUrl'));
    const { id, ...rest } = d;
    void run(() => api(id ? `/automations/${id}` : '/automations', { method: id ? 'PATCH' : 'POST', json: { ...rest, name: d.name.trim() } }));
  };
  const remove = async () => {
    if (await sure(t('automations.deleteTitle', { name: d.name }), t('automations.delete'), t('automations.deleteBody'))) await run(() => api(`/automations/${d.id}`, { method: 'DELETE' }));
  };

  return (
    <Sheet visible title={t(d.id ? 'automations.edit' : 'automations.new')} onClose={onClose} closeLabel={t('close')}>
      {!d.id && templates.length ? <Choice label={t('automations.templates')} value="" options={[{ value: '', label: '—' }, ...templates.map((x) => ({ value: x.key, label: x.name }))]} onChange={(key) => { const x = templates.find((k) => k.key === key); if (x) setD(x.make()); }} /> : null}
      <Field label={t('automations.form.name')} value={d.name} onChangeText={(name) => set({ name })} placeholder={t('automations.form.namePlaceholder')} maxLength={120} testID="automation-name" />

      <Step n={1} title={t('automations.form.when')}>
        <Choice label={t('automations.columns.event')} value={d.trigger} onChange={(trigger) => set({ trigger })} options={eventOptions(t, LIVE_EVENTS.includes(d.trigger) ? undefined : [...LIVE_EVENTS, d.trigger])} testID="automation-when" />
      </Step>

      <Step n={2} title={t('automations.form.if')} hint={d.conditions.length ? undefined : t('automations.form.ifHint')}>
        {d.conditions.length > 1 ? <Segmented value={d.matchType} onChange={(matchType) => set({ matchType })} options={(['ALL', 'ANY'] as const).map((m) => ({ value: m, label: t(`automations.form.match.${m}`) }))} /> : null}
        {d.conditions.map((x, i) => {
          const short = x.field.replace(/^data\./, '');
          const other = !fields.includes(short);
          return (
            <Card key={i} style={{ gap: 12 }}>
              <Row gap={10} align="flex-end">
                <View style={{ flex: 1 }}>
                  <Choice label={t('automations.form.field')} value={other ? '__other' : short} onChange={(f) => setCondition(i, { field: f === '__other' ? 'data.' : `data.${f}` })} options={[...fields.map((f) => ({ value: f, label: t(`automations.fields.${f}`, { defaultValue: f }) })), { value: '__other', label: t('automations.form.otherField') }]} testID={`condition-field-${i}`} />
                </View>
                <RoundButton icon="x" label={t('automations.form.remove')} onPress={() => set({ conditions: d.conditions.filter((_, j) => j !== i) })} testID={`condition-remove-${i}`} />
              </Row>
              {other ? <Field label={t('automations.form.field')} value={x.field} onChangeText={(field) => setCondition(i, { field })} placeholder={t('automations.form.fieldPath')} {...CODE} style={LTR} /> : null}
              <Choice label={t('automations.form.operator')} value={x.operator} onChange={(operator) => setCondition(i, { operator })} options={OPERATORS.map((o) => ({ value: o as string, label: t(`automations.operators.${o}`) }))} testID={`condition-is-${i}`} />
              {['exists', 'not_exists'].includes(x.operator) ? null : <Field label={t('automations.form.value')} value={String(x.value ?? '')} onChangeText={(value) => setCondition(i, { value })} autoCapitalize="none" testID={`condition-value-${i}`} />}
            </Card>
          );
        })}
        <Quiet label={t('automations.form.addCondition')} onPress={() => set({ conditions: [...d.conditions, { field: `data.${fields[0] ?? ''}`, operator: 'equals', value: '' }] })} testID="condition-add" />
      </Step>

      <Step n={3} title={t('automations.form.then')}>
        {d.actions.map((a, i) => (
          <Card key={i} style={{ gap: 12 }}>
            <Row gap={10}>
              <View style={{ flex: 1 }}>
                <Segmented wrap value={a.type} onChange={(type) => a.type !== type && setAction(i, { type, config: {} })} options={ACTIONS.map((x) => ({ value: x as string, label: t(`automations.actionsShort.${x}`) }))} />
              </View>
              {d.actions.length > 1 ? <RoundButton icon="x" label={t('automations.form.remove')} onPress={() => set({ actions: d.actions.filter((_, j) => j !== i) })} /> : null}
            </Row>
            {a.type === 'webhook' ? (
              <Field label={t('automations.form.url')} hint={t('automations.form.urlHint')} value={String(a.config.url ?? '')} onChangeText={(url) => setAction(i, { config: { url } })} keyboardType="url" placeholder="https://hooks.slack.com/services/…" {...CODE} style={LTR} testID={`action-url-${i}`} />
            ) : (
              <>
                <Field label={t('automations.form.title')} value={String(a.config.title ?? '')} onChangeText={(title) => configure(i, { title })} testID={`action-title-${i}`} />
                {a.type === 'notify' ? (
                  <Field label={t('automations.form.message')} value={String(a.config.body ?? '')} onChangeText={(body) => configure(i, { body })} />
                ) : (
                  <Field label={t('automations.form.dueIn')} value={a.config.dueInDays === undefined ? '' : String(a.config.dueInDays)} onChangeText={(v) => { const n = v.replace(/\D/g, '').slice(0, 3); configure(i, { dueInDays: n ? Math.min(365, Number(n)) : undefined }); }} keyboardType="number-pad" testID={`action-days-${i}`} />
                )}
              </>
            )}
          </Card>
        ))}
        <Quiet label={t('automations.form.addAction')} onPress={() => set({ actions: [...d.actions, { type: 'notify', config: {} }] })} testID="action-add" />
      </Step>

      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label={t('save')} busy={busy} onPress={save} testID="automation-save" />
      {d.id ? <Button label={t('automations.delete')} kind="danger" icon="trash" disabled={busy} onPress={() => void remove()} testID="automation-delete" /> : null}
    </Sheet>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      <Row gap={11}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.main, alignItems: 'center', justifyContent: 'center' }}>
          <Text size="sm" weight="bold" style={{ color: c.onMain }}>
            {n}
          </Text>
        </View>
        <Text size="lg" weight="semibold" style={{ flex: 1 }}>
          {title}
        </Text>
      </Row>
      {hint ? (
        <Text size="sm" tone="muted">
          {hint}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

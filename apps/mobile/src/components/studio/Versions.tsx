import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import type { CardAction, CardSection } from '@/lib/card-editor';
import { cardUrl } from '@/lib/cards';
import { useStudio, type PaymentLinkRow } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { configFor, kindByKey } from '@/web/link-kinds';
import { TEMPLATES } from '@/web/templates';
import { toast } from '../Toast';
import { Badge, Button, Field, Icon, Loading, Notice, Row, Text } from '../ui';
import { Choice, Quiet, RoundButton, SwitchRow } from './parts';
import { Payments } from './Payments';
import { TimeField } from './TimeField';

interface Version {
  id: string;
  name: string;
  templateId: string;
  vcardData: Record<string, unknown> | null;
  accessKey: string | null;
  passcode: string | null;
  scheduleStart: string | null;
  scheduleEnd: string | null;
  manualActive: boolean;
  actions: CardAction[];
  sections: CardSection[];
}
interface Conflict {
  type: string;
  variantIds: string[];
  message: string;
}
/** What a version can add, with the one field each edits. */
const LINKS: { type: string; icon: string; field: string; placeholder: string }[] = [
  { type: 'CALL', icon: 'phone', field: 'phone', placeholder: '+20 1…' },
  { type: 'WHATSAPP', icon: 'whatsapp', field: 'phone', placeholder: '+20 1…' },
  { type: 'EMAIL', icon: 'mail', field: 'email', placeholder: 'name@company.com' },
  { type: 'WEBSITE', icon: 'globe', field: 'url', placeholder: 'https://…' },
  { type: 'LINKEDIN', icon: 'linkedin', field: 'url', placeholder: 'https://linkedin.com/in/…' },
  { type: 'BOOK_MEETING', icon: 'calendar', field: 'url', placeholder: 'https://calendly.com/…' },
];
const SECTIONS: { type: string; icon: string; field: string }[] = [
  { type: 'BIO', icon: 'user', field: 'body' },
  { type: 'BOOKING', icon: 'calendar', field: 'bookingUrl' },
  { type: 'VIDEO', icon: 'youtube', field: 'videoUrl' },
];
const str = (v: unknown) => (typeof v === 'string' ? v : '');
/** Asks before something is gone for good. */
export function confirm(title: string, body: string, yes: string, no: string, then: () => void) {
  if (Platform.OS === 'web') return void (window.confirm(`${title}\n${body}`) && then());
  Alert.alert(title, body, [
    { text: no, style: 'cancel' },
    { text: yes, style: 'destructive', onPress: then },
  ]);
}

/** On now for whoever opens the card: switched on, or inside its dates. */
function liveNow(v: Version): boolean {
  if (v.accessKey) return false;
  if (v.manualActive) return true;
  const [start, end] = [v.scheduleStart, v.scheduleEnd].map((x) => (x ? new Date(x).getTime() : null));
  if (start == null && end == null) return false;
  return (start == null || start! <= Date.now()) && (end == null || Date.now() <= end!);
}
const local = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

/** Other versions of the card for other people, behind the same link (apps/web/components/CardProfiles.tsx). */
export function Versions() {
  const { t } = useTranslation('cardEditor');
  const { id, slug } = useStudio();
  const [list, setList] = useState<Version[] | null>(null);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const base = `/cards/${id}/variants`;
  const load = useCallback(async () => {
    try {
      const [l, cf] = await Promise.all([api<Version[]>(base), api<Conflict[]>(`${base}/conflicts`).catch(() => [])]);
      setList(l);
      setConflicts(cf);
      setError('');
    } catch (e) {
      setError((e as Error).message);
      setList((l) => l ?? []);
    }
  }, [base]);
  useEffect(() => void load(), [load]);

  const save = async (v: Version, patch: Partial<Version>) => {
    setList((l) => l && l.map((x) => (x.id === v.id ? { ...x, ...patch } : x)));
    try {
      await api(`${base}/${v.id}`, { method: 'PATCH', json: patch });
      setConflicts(await api<Conflict[]>(`${base}/conflicts`).catch(() => []));
      setError('');
    } catch (e) {
      setError((e as Error).message);
      void load();
    }
  };
  const act = async (fn: () => Promise<unknown>, said: string) => {
    setBusy(true);
    try {
      await fn();
      await load();
      toast(said);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const nameOf = (vid?: string) => list?.find((v) => v.id === vid)?.name ?? '';
  // The API explains conflicts in English; they are said again here from their parts.
  const conflictText = (x: Conflict) => (x.type === 'multiple-active' ? t('variants.conflictMultiple', { count: x.variantIds.length, name: nameOf(x.variantIds[0]) }) : x.type === 'schedule-overlap' ? t('variants.conflictOverlap', { a: nameOf(x.variantIds[0]), b: nameOf(x.variantIds[1]) }) : x.message);

  if (!list) return <Loading />;
  return (
    <View style={{ gap: 14 }} testID="versions">
      <Text size="sm" tone="muted">
        {t('variants.subtitle')}
      </Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {conflicts.length > 0 && <Notice tone="warning">{`${t('variants.conflictsTitle')}\n${conflicts.map((x) => `• ${conflictText(x)}`).join('\n')}`}</Notice>}
      {!list.length && <Text tone="muted">{t('variants.emptyBody')}</Text>}
      {list.map((v) => (
        <VersionCard
          key={v.id}
          v={v}
          cardId={id}
          slug={slug}
          onSave={(patch) => void save(v, patch)}
          onChanged={load}
          onDelete={() => confirm(t('variants.deleteTitle', { name: v.name }), t('variants.deleteConfirm'), t('variants.deleteAction'), t('variants.cancel'), () => void act(() => api(`${base}/${v.id}`, { method: 'DELETE' }), t('variants.deleted')))}
        />
      ))}
      <Button kind="secondary" icon="plus" busy={busy} label={t('variants.add')} onPress={() => void act(() => api(base, { method: 'POST', json: { name: t('variants.newName', { n: list.length + 1 }), cloneDefault: true } }), t('variants.added'))} testID="version-add" />
    </View>
  );
}

/** A field that is saved once it is left, if it changed. */
function Kept({ label, value, onSave, ...more }: { label: string; value: string; onSave: (v: string) => void } & Omit<React.ComponentProps<typeof Field>, 'label' | 'value' | 'onChangeText' | 'onBlur' | 'ref'>) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Field
      label={label}
      value={draft ?? value}
      onChangeText={setDraft}
      onBlur={() => {
        if (draft !== null && draft !== value) onSave(draft);
        setDraft(null);
      }}
      {...more}
    />
  );
}

function VersionCard({ v, cardId, slug, onSave, onDelete, onChanged }: { v: Version; cardId: string; slug: string; onSave: (patch: Partial<Version>) => void; onDelete: () => void; onChanged: () => Promise<void> }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState(false);
  const vcard = v.vcardData ?? {};
  const link = v.accessKey ? `${cardUrl(slug)}?p=${encodeURIComponent(v.accessKey)}` : cardUrl(slug);
  const on = liveNow(v);
  return (
    <View style={{ borderRadius: 18, borderWidth: 1, borderColor: c.line }} testID="version">
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Row gap={10} style={{ minHeight: 60, paddingHorizontal: 14 }}>
          <Text weight="semibold" style={{ flex: 1 }} numberOfLines={1}>
            {v.name}
          </Text>
          <Badge tone={on ? 'success' : 'neutral'} label={t(`variants.status.${v.accessKey ? 'private' : on ? 'live' : 'idle'}`)} />
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={17} color={c.muted} />
        </Row>
      </Pressable>
      {open && (
        <View style={{ gap: 16, paddingHorizontal: 14, paddingBottom: 14 }}>
          <Kept label={t('variants.nameLabel')} value={v.name} onSave={(name) => onSave({ name: name.trim() || t('variants.fallbackName') })} />
          <Kept label={t('variants.displayName')} value={str(vcard.fullName)} onSave={(fullName) => onSave({ vcardData: { ...vcard, fullName } })} placeholder={t('variants.displayNamePlaceholder')} />
          <Kept label={t('variants.jobTitle')} value={str(vcard.title) || str(vcard.org)} onSave={(title) => onSave({ vcardData: { ...vcard, title } })} placeholder={t('variants.jobTitlePlaceholder')} />
          <Choice label={t('variants.template')} value={v.templateId} options={TEMPLATES.map((x) => ({ value: x.id, label: x.name }))} onChange={(templateId) => onSave({ templateId })} />
          <SwitchRow on={v.manualActive} onChange={() => onSave({ manualActive: !v.manualActive })} title={t('variants.manual')} hint={t('variants.manualHint')} />
          <TimeField kind="datetime" label={t('variants.from')} value={local(v.scheduleStart)} onChange={(x) => onSave({ scheduleStart: x ? new Date(x).toISOString() : null })} clear={t('variants.cancel')} placeholder="—" />
          <TimeField kind="datetime" label={t('variants.until')} value={local(v.scheduleEnd)} onChange={(x) => onSave({ scheduleEnd: x ? new Date(x).toISOString() : null })} clear={t('variants.cancel')} placeholder="—" />
          <Kept label={`${t('variants.key')} · ?p=`} value={v.accessKey ?? ''} onSave={(x) => onSave({ accessKey: x.trim() || null })} placeholder="vip" autoCapitalize="none" autoCorrect={false} />
          <Kept label={t('variants.passcode')} value={v.passcode ?? ''} onSave={(x) => onSave({ passcode: x.trim() || null })} placeholder={t('variants.optional')} autoCapitalize="none" autoCorrect={false} />
          <Pressable onPress={() => setContent(!content)} accessibilityRole="button" accessibilityState={{ expanded: content }}>
            <Row gap={8} style={{ minHeight: 44 }}>
              <Text weight="medium" style={{ flex: 1 }}>
                {t('variants.contentToggle')}
              </Text>
              <Text size="sm" tone="muted">
                {t('variants.contentCount', { links: v.actions.length, sections: v.sections.length })}
              </Text>
              <Icon name={content ? 'chevron-up' : 'chevron-down'} size={17} color={c.muted} />
            </Row>
          </Pressable>
          {content && <Content v={v} cardId={cardId} onChanged={onChanged} />}
          <Button kind="secondary" icon="copy" label={t('variants.copy')} onPress={() => void Clipboard.setStringAsync(link).then(() => toast(t('variants.copied')))} />
          <Quiet label={t('variants.deleteProfile')} tone="danger" onPress={onDelete} />
        </View>
      )}
    </View>
  );
}

/** A version's own links, sections and payment addresses. */
function Content({ v, cardId, onChanged }: { v: Version; cardId: string; onChanged: () => Promise<void> }) {
  const { t } = useTranslation('cardEditor');
  const [link, setLink] = useState('WEBSITE');
  const [section, setSection] = useState('BIO');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [payments, setPayments] = useState<PaymentLinkRow[] | null>(null);
  useEffect(() => {
    void api<PaymentLinkRow[]>(`/cards/${cardId}/payment-links?variantId=${v.id}`).then(setPayments, () => setPayments([]));
  }, [cardId, v.id]);
  const req = async (path: string, method: string, json?: unknown) => {
    setBusy(true);
    setError('');
    try {
      await api(`/cards/${cardId}/${path}`, { method, ...(json ? { json } : {}) });
      await onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const say = (kind: 'links' | 'sections', type: string) => t(`variants.${kind}.types.${type}`, type);
  return (
    <View style={{ gap: 14 }}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Text weight="semibold">{t('variants.links.title')}</Text>
      {v.actions.map((a) => {
        const m = LINKS.find((l) => l.type === a.type) ?? { type: a.type, icon: 'link', field: 'url', placeholder: 'https://…' };
        const kind = kindByKey(a.type);
        return (
          <View key={a.id} style={{ gap: 6 }}>
            <Kept label={say('links', a.type)} value={str(a.config[m.field])} placeholder={m.placeholder} autoCapitalize="none" autoCorrect={false} style={{ textAlign: 'left' }} onSave={(x) => void req(`actions/${a.id}`, 'PATCH', { config: { ...a.config, ...(kind && x.trim() ? configFor(kind, x) : { [m.field]: x.trim() }) } })} />
            <Row gap={18}>
              <Quiet label={t(a.isActive ? 'composer.hide' : 'composer.show')} onPress={() => void req(`actions/${a.id}`, 'PATCH', { isActive: !a.isActive })} />
              <Quiet tone="danger" label={t('variants.links.delete')} onPress={() => void req(`actions/${a.id}`, 'DELETE')} />
            </Row>
          </View>
        );
      })}
      <Row gap={8} align="flex-end">
        <View style={{ flex: 1 }}>
          <Choice label={t('variants.links.add')} value={link} options={LINKS.map((l) => ({ value: l.type, label: say('links', l.type) }))} onChange={setLink} />
        </View>
        <RoundButton size={52} icon="plus" label={t('variants.links.add')} disabled={busy} onPress={() => void req(`actions?variantId=${v.id}`, 'POST', { type: link, config: { [LINKS.find((l) => l.type === link)!.field]: '' }, isActive: true })} />
      </Row>
      <Text weight="semibold">{t('variants.sections.title')}</Text>
      {v.sections.map((s) => {
        const field = SECTIONS.find((x) => x.type === s.type)?.field ?? 'body';
        return (
          <View key={s.id} style={{ gap: 6 }}>
            <Kept label={say('sections', s.type)} value={str(s.content[field])} multiline={field === 'body'} autoCapitalize={field === 'body' ? 'sentences' : 'none'} style={field === 'body' ? { minHeight: 86, paddingTop: 12 } : { textAlign: 'left' }} placeholder={t(`variants.sections.placeholders.${s.type}`, '')} onSave={(x) => void req(`sections/${s.id}`, 'PATCH', { content: { ...s.content, [field]: x } })} />
            <Row gap={18}>
              <Quiet label={t(s.isVisible ? 'composer.hide' : 'composer.show')} onPress={() => void req(`sections/${s.id}`, 'PATCH', { isVisible: !s.isVisible })} />
              <Quiet tone="danger" label={t('variants.sections.delete')} onPress={() => void req(`sections/${s.id}`, 'DELETE')} />
            </Row>
          </View>
        );
      })}
      <Row gap={8} align="flex-end">
        <View style={{ flex: 1 }}>
          <Choice label={t('variants.sections.add')} value={section} options={SECTIONS.map((s) => ({ value: s.type, label: say('sections', s.type) }))} onChange={setSection} />
        </View>
        <RoundButton size={52} icon="plus" label={t('variants.sections.add')} disabled={busy} onPress={() => void req(`sections?variantId=${v.id}`, 'POST', { type: section, content: {}, isVisible: true })} />
      </Row>
      <Text weight="semibold">{t('paymentLinks:title')}</Text>
      <Payments cardId={cardId} variantId={v.id} links={payments} onChange={setPayments} />
    </View>
  );
}

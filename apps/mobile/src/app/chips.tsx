import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, RefreshControl, View } from 'react-native';
import { router, Stack } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Choice, Quiet } from '@/components/studio/parts';
import { toast } from '@/components/Toast';
import { Badge, Button, Card, Divider, Empty, Field, Forward, Ghost, Notice, Row, Screen, SearchField, Segmented, Sheet, Text, ToggleRow } from '@/components/ui';
import { Press } from '@/components/motion';
import { Mark } from '@/components/Setting';
import { api } from '@/lib/api';
import { ltr, type FullCard } from '@/lib/card-editor';
import { cardName } from '@/lib/cards';
import { tapUrl } from '@/lib/chips';
import { date, number, relative } from '@/lib/format';
import { sure } from '@/lib/say';
import { useReturn } from '@/lib/leads';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { can } from '@/web/permissions';
import type { Member } from './crm/goals';

interface Chip {
  id: string;
  uid: string;
  status: 'UNASSIGNED' | 'ACTIVE' | 'DISABLED';
  hardwareType: string;
  batchId: string | null;
  cardId: string | null;
  assignedUserId: string | null;
  assignedUser?: { id: string; name: string | null; email: string } | null;
  activationCount: number;
  repeatTaps?: number;
  lastScanAt: string | null;
  createdAt: string;
}
type Filter = 'all' | Chip['status'];

/** The workspace's NFC cards and chips: what each opens, who carries it, and how much it is tapped. */
export default function Chips() {
  const { t } = useTranslation('nfc');
  const c = useColors();
  const { me } = useSession();
  // A member handles their own; holders and stock are for those who see the people.
  const stock = can(me, 'people');
  const chips = useApi<Chip[]>('/nfc/tags');
  const cards = useApi<FullCard[]>('/cards');
  const members = useApi<Member[]>(stock ? '/orgs/members' : null);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  useReturn(chips.reload);
  const byId = useMemo(() => new Map((cards.data ?? []).map((x) => [x.id, x])), [cards.data]);
  const all = chips.data ?? [];
  const nameOf = (x: Chip) => {
    const card = x.cardId ? byId.get(x.cardId) : undefined;
    return card ? cardName(card) : null;
  };
  const shown = all.filter((x) => {
    if (filter !== 'all' && x.status !== filter) return false;
    const hay = `${x.uid} ${x.batchId ?? ''} ${nameOf(x) ?? ''} ${x.assignedUser?.name ?? ''} ${x.assignedUser?.email ?? ''}`.toLowerCase();
    return hay.includes(q.trim().toLowerCase());
  });
  const taps = all.reduce((n, x) => n + (x.activationCount ?? 0), 0);
  const chosen = all.find((x) => x.id === open) ?? null;

  return (
    <Screen edges={[]} contentStyle={{ gap: 12 }} refreshControl={<RefreshControl refreshing={chips.refreshing} onRefresh={chips.reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('title') }} />
      <Button small style={{ alignSelf: 'flex-start' }} label={t('addSheet.title')} icon="nfc" onPress={() => router.push({ pathname: '/share', params: { way: 'nfc' } })} testID="chips-link" />
      <Row gap={18} style={{ justifyContent: 'center' }}>
        {stock && <Quiet label={t('translation:chips.byNumber')} onPress={() => setAdding(true)} testID="chips-add" />}
        <Quiet label={t('translation:chip.read')} tone="muted" onPress={() => router.push('/chip')} />
      </Row>
      {chips.error && !chips.data ? <Notice tone="danger">{chips.error}</Notice> : null}
      {chips.loading && !chips.data ? [0, 1, 2].map((i) => <Ghost key={i} height={80} />) : null}
      {all.length > 0 && (
        <Text size="sm" tone="muted">
          {[t('summary.chips', { count: all.length, value: number(all.length) }), t('summary.taps', { count: taps, value: number(taps) })].join(' · ')}
        </Text>
      )}
      {all.length > 5 && <SearchField value={q} onChange={setQ} label={t('search')} />}
      {all.length > 1 && <Segmented<Filter> value={filter} onChange={setFilter} options={(['all', 'ACTIVE', 'UNASSIGNED', 'DISABLED'] as const).map((f) => ({ value: f, label: t(`filters.${f}`) }))} />}
      {chips.data && !all.length ? <Empty icon="nfc" title={t('translation:chips.none')} body={t('link.subtitle')} /> : null}
      {chips.data && all.length > 0 && !shown.length ? <Empty icon="search" title={t('empty.noMatch')} /> : null}
      {shown.map((x) => (
        <Press key={x.id} onPress={() => setOpen(x.id)} testID="chip-row">
          <Card>
            <Row gap={13}>
              <Mark icon="nfc" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight="medium" numberOfLines={1}>
                  {nameOf(x) ?? t('table.notLinked')}
                </Text>
                <Text size="sm" tone="muted" numberOfLines={1}>
                  {[x.assignedUser?.name || x.assignedUser?.email, t('translation:chips.taps', { count: x.activationCount ?? 0, value: number(x.activationCount ?? 0) })].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {x.status !== 'ACTIVE' ? <Badge label={t(`status.${x.status.toLowerCase()}`)} tone={x.status === 'DISABLED' ? 'danger' : 'warning'} /> : <Forward color={c.lineStrong} size={14} />}
            </Row>
          </Card>
        </Press>
      ))}
      <One chip={chosen} cards={cards.data ?? []} members={(members.data ?? []).filter((m) => m.status === 'ACTIVE')} stock={stock} owner={me?.role === 'OWNER'} personal={me?.workspaceKind === 'PERSONAL'} onChange={chips.reload} onClose={() => setOpen(null)} />
      <AddMany open={adding} members={(members.data ?? []).filter((m) => m.status === 'ACTIVE')} onAdded={chips.reload} onClose={() => setAdding(false)} />
    </Screen>
  );
}

/** One chip: the card it opens, who carries it, its address, and its switches. */
function One({ chip: x, cards, members, stock, owner, personal, onChange, onClose }: { chip: Chip | null; cards: FullCard[]; members: Member[]; stock: boolean; owner: boolean; personal: boolean; onChange: () => Promise<unknown>; onClose: () => void }) {
  const { t } = useTranslation('nfc');
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>, done: string) => {
    setError(null);
    try {
      await work();
      toast(done);
      await onChange();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };
  if (!x) return null;
  const at = `/nfc/tags/${x.id}`;
  const who = personal ? 'personal' : 'team';
  return (
    <Sheet visible title={ltr(x.uid)} onClose={onClose} closeLabel={t('actions.close')}>
      <Text tone="muted" style={{ marginTop: -10 }}>
        {[t(`hardwareType.${x.hardwareType.toLowerCase()}`), x.batchId, t('details.added', { date: date(x.createdAt) })].filter(Boolean).join(' · ')}
      </Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Row gap={10}>
        <Card tile style={{ flex: 1, paddingVertical: 14 }}>
          <Text size="xl" weight="bold">
            {number(x.activationCount ?? 0)}
          </Text>
          <Text size="sm" tone="muted">
            {t('table.taps')}
          </Text>
        </Card>
        <Card tile style={{ flex: 1, paddingVertical: 14 }}>
          <Text size="lg" weight="semibold" style={{ lineHeight: 34 }} numberOfLines={1}>
            {x.lastScanAt ? relative(x.lastScanAt) : t('table.never')}
          </Text>
          <Text size="sm" tone="muted">
            {t('table.lastTap')}
          </Text>
        </Card>
      </Row>
      <Card style={{ gap: 14 }}>
        <Choice label={t('details.opens')} value={x.cardId ?? ''} options={[{ value: '', label: t('details.noCard') }, ...cards.map((k) => ({ value: k.id, label: cardName(k) }))]} onChange={(id) => void (id ? run(() => api(`${at}/assign`, { method: 'POST', json: { cardId: id } }), t('toasts.linked')) : run(() => api(`${at}/unassign`, { method: 'POST' }), t('toasts.unlinked')))} testID="chip-opens" />
        <Text size="sm" tone="muted" style={{ marginTop: -6 }}>
          {t('details.opensHint')}
        </Text>
        {stock && members.length > 0 && <Choice label={t('details.holder')} value={x.assignedUserId ?? ''} options={[{ value: '', label: t('details.noHolder') }, ...members.map((m) => ({ value: m.user.id, label: m.user.name || m.user.email }))]} onChange={(id) => void run(() => api(`${at}/holder`, { method: 'POST', json: { userId: id || null } }), t('toasts.holderSet'))} />}
      </Card>
      {stock && (
        <Card padded={false}>
          <ToggleRow title={t('actions.enable')} hint={x.status === 'DISABLED' ? t('details.disabledNote') : undefined} value={x.status !== 'DISABLED'} onChange={(on) => void run(() => api(at, { method: 'PATCH', json: { status: on ? (x.cardId ? 'ACTIVE' : 'UNASSIGNED') : 'DISABLED' } }), t(on ? 'toasts.enabled' : 'toasts.disabled'))} testID="chip-enabled" />
        </Card>
      )}
      <Row gap={10}>
        <Button label={t('actions.copyLink')} icon="copy" kind="secondary" style={{ flex: 1 }} onPress={() => void Clipboard.setStringAsync(tapUrl(x.uid)).then(() => toast(t('toasts.linkCopied')))} />
        <Button label={t('actions.testTap')} icon="external-link" kind="secondary" style={{ flex: 1 }} onPress={() => void Linking.openURL(tapUrl(x.uid))} />
      </Row>
      {owner ? (
        <View style={{ gap: 6 }}>
          <Button
            label={t('actions.remove')}
            kind="danger"
            icon="trash"
            onPress={() => void sure(t(`remove.${who}.title`), t('actions.remove'), `${t(`remove.${who}.body`)}\n\n${t(`remove.${who}.after`)}`).then((yes) => void (yes && run(() => api(at, { method: 'DELETE' }), t(personal ? 'toasts.removedPersonal' : 'toasts.removedTeam')).then((ok) => ok && onClose())))}
            testID="chip-remove"
          />
        </View>
      ) : (
        <Text size="sm" tone="muted">
          {t('remove.ownerOnly')}
        </Text>
      )}
    </Sheet>
  );
}

const HARDWARE = ['CARD', 'STICKER', 'KEYCHAIN', 'WRISTBAND', 'OTHER'] as const;
/** A delivery taken in by its serial numbers, one or many. */
function AddMany({ open, members, onAdded, onClose }: { open: boolean; members: Member[]; onAdded: () => Promise<unknown>; onClose: () => void }) {
  const { t } = useTranslation('nfc');
  const [uids, setUids] = useState('');
  const [hardware, setHardware] = useState<string>('CARD');
  const [batch, setBatch] = useState('');
  const [holder, setHolder] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; requested: number; rejected?: { uid: string; reason: string }[] } | null>(null);
  const list = uids.split(/\s*\n\s*/).map((s) => s.trim()).filter(Boolean);
  async function add() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await api<NonNullable<typeof result>>('/nfc/tags/batch', { method: 'POST', json: { uids: list, hardwareType: hardware, ...(batch.trim() ? { batchId: batch.trim() } : {}), ...(holder ? { assignedUserId: holder } : {}) } });
      setResult(r);
      if (r.created) {
        setUids('');
        await onAdded();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible={open} title={t('translation:chips.byNumber')} onClose={onClose} closeLabel={t('actions.close')}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 16 }}>
        <Text tone="muted">{t('addSheet.subtitle')}</Text>
        <Field label={t('addSheet.paste.uids')} value={uids} onChangeText={setUids} multiline autoCapitalize="characters" autoCorrect={false} hint={t('addSheet.paste.hint')} placeholder="04:7A:1C:22:9B:6E:80" style={{ minHeight: 130, textAlignVertical: 'top', paddingTop: 14, textAlign: 'left' }} testID="chips-uids" />
        <Choice label={t('addSheet.hardware')} value={hardware} onChange={setHardware} options={HARDWARE.map((h) => ({ value: h as string, label: t(`hardwareType.${h.toLowerCase()}`) }))} />
        <Field label={t('addSheet.batch')} value={batch} onChangeText={setBatch} placeholder={t('addSheet.batchPlaceholder')} />
        {members.length > 0 && <Choice label={t('addSheet.holder')} value={holder} onChange={setHolder} options={[{ value: '', label: t('details.noHolder') }, ...members.map((m) => ({ value: m.user.id, label: m.user.name || m.user.email }))]} />}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {result ? <Notice tone={result.created ? 'success' : 'warning'}>{t('addSheet.paste.result', { created: result.created, requested: result.requested })}</Notice> : null}
        {result?.rejected?.length ? (
          <Card padded={false}>
            {result.rejected.map((r, i) => (
              <View key={r.uid}>
                {i > 0 && <Divider />}
                <View style={{ padding: 14 }}>
                  <Text weight="medium">{ltr(r.uid)}</Text>
                  <Text size="sm" tone="danger">
                    {t(`addSheet.paste.reasons.${r.reason}`, { defaultValue: r.reason })}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        ) : null}
        <Button label={t('addSheet.paste.add')} busy={busy} disabled={!list.length} onPress={() => void add()} testID="chips-add-save" />
      </KeyboardAvoidingView>
    </Sheet>
  );
}

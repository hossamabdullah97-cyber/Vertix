import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Quiet } from '@/components/studio/parts';
import { TimeField } from '@/components/studio/TimeField';
import { Button, Card, Divider, Empty, Field, Icon, LoadingPage, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { date, number } from '@/lib/format';
import { sure } from '@/lib/say';
import { isManager, useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { readCost } from '@/web/company-report';
import type { Occasion } from '@/web/shared';

const today = () => new Date().toISOString().slice(0, 10);
const day = (k: string, year: boolean) => date(`${k}T12:00:00Z`, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });

/** Exhibitions, launches, campaigns: named days that show on the charts what brought the visits. */
export default function Occasions() {
  const { t } = useTranslation('dashboard');
  const c = useColors();
  const { workspace } = useSession();
  const may = !!workspace && isManager(workspace.role);
  const list = useApi<Occasion[]>('/orgs/occasions');
  const [draft, setDraft] = useState<{ id?: string; name: string; startsOn: string; endsOn: string; cost: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await list.refresh();
      setDraft(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (!draft) return;
    const { id, ...json } = { ...draft, name: draft.name.trim() };
    if (json.endsOn < json.startsOn) return setError(t('occasions.errors.range'));
    const cost = readCost(draft.cost);
    if (cost === undefined) return setError(t('company:cost.bad'));
    void run(() => api(id ? `/orgs/occasions/${id}` : '/orgs/occasions', { method: id ? 'PATCH' : 'POST', json: { ...json, cost } }));
  };
  if (list.loading && !list.data) return <LoadingPage />;
  const all = list.data ?? [];
  const now = today();
  const groups = [
    { key: 'now', items: all.filter((o) => o.startsOn <= now && now <= o.endsOn) },
    { key: 'upcoming', items: all.filter((o) => o.startsOn > now).sort((a, b) => a.startsOn.localeCompare(b.startsOn)) },
    { key: 'past', items: all.filter((o) => o.endsOn < now) },
  ].filter((g) => g.items.length);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Stack.Screen options={{ title: t('occasions.title') }} />
        <Text tone="muted">{t('occasions.subtitle')}</Text>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {draft ? (
          <Card style={{ gap: 14 }}>
            <Text weight="semibold">{t(draft.id ? 'occasions.editTitle' : 'occasions.addTitle')}</Text>
            <Field label={t('occasions.name')} value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} placeholder={t('occasions.namePlaceholder')} testID="occasion-name" />
            <TimeField kind="date" label={t('occasions.from')} value={draft.startsOn} onChange={(v) => setDraft({ ...draft, startsOn: v, endsOn: v > draft.endsOn ? v : draft.endsOn })} />
            <TimeField kind="date" label={t('occasions.to')} value={draft.endsOn} onChange={(v) => setDraft({ ...draft, endsOn: v })} />
            <Field label={t('occasions.cost')} value={draft.cost} onChangeText={(cost) => setDraft({ ...draft, cost })} keyboardType="number-pad" testID="occasion-cost" />
            <Button label={t(draft.id ? 'occasions.save' : 'occasions.add')} busy={busy} disabled={!draft.name.trim()} onPress={save} testID="occasion-save" />
            <Quiet label={t('occasions.cancel')} tone="muted" onPress={() => setDraft(null)} />
          </Card>
        ) : may ? (
          <Button small style={{ alignSelf: 'flex-start' }} label={t('occasions.addTitle')} icon="plus" onPress={() => setDraft({ name: '', startsOn: now, endsOn: now, cost: '' })} testID="occasion-add" />
        ) : null}
        {!groups.length && !draft ? <Empty icon="calendar" title={t(may ? 'occasions.empty' : 'occasions.emptyViewer')} /> : null}
        {groups.map((g) => (
          <View key={g.key} style={{ gap: 10 }}>
            <SectionTitle>{t(`occasions.groups.${g.key}`)}</SectionTitle>
            <Card padded={false}>
              {g.items.map((o, i) => (
                <View key={o.id}>
                  {i > 0 && <Divider />}
                  <View style={{ padding: 16, gap: 4 }}>
                    <Row gap={12}>
                      <Icon name="calendar" size={21} color={c.accentText} />
                      <View style={{ flex: 1 }}>
                        <Text weight="medium">{o.name}</Text>
                        <Text size="sm" tone="muted">
                          {o.startsOn === o.endsOn ? day(o.startsOn, true) : t('occasions.range', { from: day(o.startsOn, false), to: day(o.endsOn, true) })}
                        </Text>
                      </View>
                    </Row>
                    {may && (
                      <Row gap={20} style={{ paddingStart: 33 }}>
                        {o.startsOn <= now && <Quiet label={t('occasions.report')} testID="occasion-report" onPress={() => router.push(`/crm/occasion/${o.id}`)} />}
                        <Quiet label={t('occasions.edit')} tone="muted" onPress={() => setDraft({ id: o.id, name: o.name, startsOn: o.startsOn, endsOn: o.endsOn, cost: o.cost ? number(o.cost) : '' })} />
                        <Quiet label={t('occasions.delete')} tone="danger" onPress={() => void sure(t('occasions.deleteTitle'), t('occasions.delete'), t('occasions.deleteBody', { name: o.name })).then((yes) => void (yes && run(() => api(`/orgs/occasions/${o.id}`, { method: 'DELETE' }))))} />
                      </Row>
                    )}
                  </View>
                </View>
              ))}
            </Card>
          </View>
        ))}
        {!may && <Text size="sm" tone="muted">{t('occasions.viewerHint')}</Text>}
      </Screen>
    </KeyboardAvoidingView>
  );
}

import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, Divider, Empty, Loading, Notice, Row, Screen, Text } from '@/components/ui';
import { toast } from '@/components/Toast';
import { api } from '@/lib/api';
import type { Lead, Stage } from '@/lib/crm';
import { date } from '@/lib/format';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { stageKey } from '@/web/crm';

export interface Group {
  leads: Lead[];
  by: ('email' | 'phone')[];
}
const filled = (l: Lead) => [l.name, l.email, l.phone, l.company].filter(Boolean).length;
/** Kept by default: the most complete, then the one that came in first. */
const best = (leads: Lead[]) => [...leads].sort((a, b) => filled(b) - filled(a) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0]!.id;
const keyOf = (g: Group) => g.leads.map((l) => l.id).sort().join(',');

/** Leads that look like one person: choose the one to keep, or say they are not. */
export default function Duplicates() {
  const { t } = useTranslation('crm');
  const { lead } = useLocalSearchParams<{ lead?: string }>();
  const groups = useApi<Group[]>('/leads/duplicates');
  const stages = useApi<Stage[]>('/leads/stages');
  const list = [...(groups.data ?? [])].sort((a, b) => Number(b.leads.some((l) => l.id === lead)) - Number(a.leads.some((l) => l.id === lead)));
  const drop = (g: Group) => groups.setData((all) => all?.filter((x) => keyOf(x) !== keyOf(g)) ?? null);
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('duplicates.title') }} />
      {groups.loading && !groups.data ? (
        <Loading />
      ) : groups.error && !groups.data ? (
        <Notice tone="danger">{groups.error}</Notice>
      ) : list.length ? (
        <>
          <Text tone="muted">{t('duplicates.subtitle')}</Text>
          {list.map((g) => (
            <One
              key={keyOf(g)}
              group={g}
              stages={stages.data ?? []}
              onMerged={(keep, count) => {
                drop(g);
                toast(t('duplicates.done', { count }));
                // The lead it was opened from may be the one that is gone.
                if (lead && g.leads.some((l) => l.id === lead)) router.dismissTo(`/lead/${keep}`);
              }}
              onDifferent={() => {
                drop(g);
                void api('/leads/duplicates/dismiss', { method: 'POST', json: { leadIds: g.leads.map((l) => l.id) } }).catch(groups.reload);
              }}
            />
          ))}
          <Text size="sm" tone="muted">
            {t('duplicates.how')}
          </Text>
        </>
      ) : (
        <Empty icon="users" title={t('duplicates.none')} />
      )}
    </Screen>
  );
}

function One({ group, stages, onMerged, onDifferent }: { group: Group; stages: Stage[]; onMerged: (keep: string, count: number) => void; onDifferent: () => void }) {
  const { t } = useTranslation('crm');
  const c = useColors();
  const [keep, setKeep] = useState(() => best(group.leads));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function merge() {
    setBusy(true);
    setError(null);
    try {
      await api(`/leads/${keep}/merge`, { method: 'POST', json: { duplicateIds: group.leads.filter((l) => l.id !== keep).map((l) => l.id) } });
      onMerged(keep, group.leads.length);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Card tile style={{ gap: 12 }}>
      <Row gap={8}>
        {group.by.map((b) => (
          <Badge key={b} label={t(`duplicates.by.${b}`)} tone="warning" />
        ))}
      </Row>
      <View accessibilityRole="radiogroup">
        {group.leads.map((l, i) => {
          const on = l.id === keep;
          const stage = stages.find((s) => s.id === l.stageId);
          return (
            <View key={l.id}>
              {i > 0 && <Divider />}
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setKeep(l.id)} style={{ paddingVertical: 11 }}>
                <Row gap={12}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 7 : 1.5, borderColor: on ? c.accent : c.lineStrong }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text weight="medium" numberOfLines={1}>
                      {l.name || t('table.unknownLead')}
                    </Text>
                    <Text size="sm" tone="muted" numberOfLines={1}>
                      {[l.phone, l.email].filter(Boolean).join(' · ')}
                    </Text>
                    <Text size="sm" tone="muted" numberOfLines={1}>
                      {[t(`sources.${l.source}`, { defaultValue: l.source }), stage && t(stageKey(stage.name), stage.name), date(l.createdAt)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {on && <Badge label={t('duplicates.kept')} tone="accent" />}
                </Row>
              </Pressable>
            </View>
          );
        })}
      </View>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label={t('duplicates.merge', { count: group.leads.length })} icon="users" busy={busy} onPress={() => void merge()} testID="duplicates-merge" />
      <Button label={t('duplicates.different')} kind="secondary" disabled={busy} onPress={onDifferent} testID="duplicates-different" />
    </Card>
  );
}

import { useMemo } from 'react';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Card, Empty, Ghost, Notice, ListItem, Screen } from '@/components/ui';
import type { Lead, Stage } from '@/lib/crm';
import { currentLang } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';
import { formatMoney, wonStage } from '@/web/crm';

/** The leads gathered by where they work, the most worth first. */
export default function Companies() {
  const { t } = useTranslation('crm');
  const leads = useApi<Lead[]>('/leads');
  const stages = useApi<Stage[]>('/leads/stages');
  const wonId = wonStage(stages.data ?? [])?.id;
  const list = useMemo(() => {
    const by = new Map<string, { name: string; count: number; value: number; won: number; hot: number }>();
    for (const l of leads.data ?? []) {
      const name = l.company?.trim();
      if (!name) continue;
      const x = by.get(name.toLowerCase()) ?? { name, count: 0, value: 0, won: 0, hot: 0 };
      x.count += 1;
      x.value += l.value;
      x.won += wonId && l.stageId === wonId ? 1 : 0;
      x.hot += l.temperature === 'HOT' ? 1 : 0;
      by.set(name.toLowerCase(), x);
    }
    return [...by.values()].sort((a, b) => b.value - a.value || b.count - a.count);
  }, [leads.data, wonId]);
  return (
    <Screen edges={[]} contentStyle={{ gap: 10 }}>
      <Stack.Screen options={{ title: t('translation:tools.companies') }} />
      {leads.error && !leads.data ? <Notice tone="danger">{leads.error}</Notice> : null}
      {leads.loading && !leads.data ? [0, 1, 2, 3].map((i) => <Ghost key={i} height={76} />) : null}
      {leads.data && !list.length ? <Empty icon="building" title={t('companies.emptyTitle')} body={t('companies.emptyDesc')} /> : null}
      {list.length > 0 && (
        <Card padded={false}>
          {list.map((x) => (
            <ListItem
              key={x.name}
              testID="company"
              title={x.name}
              subtitle={t('companies.wonSummary', { won: x.won, contacts: t('companies.contact', { count: x.count }) })}
              leading={<Avatar name={x.name} size={46} />}
              trailing={x.value > 0 ? <Badge label={formatMoney(x.value, currentLang())} tone="accent" /> : undefined}
              onPress={() => router.dismissTo({ pathname: '/leads', params: { q: x.name } })}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}

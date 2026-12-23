import { useMemo } from 'react';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Press } from '@/components/motion';
import { Avatar, Badge, Card, Empty, Ghost, Notice, Row, Screen, Text } from '@/components/ui';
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
      {list.map((x) => (
        <Press key={x.name} onPress={() => router.dismissTo({ pathname: '/leads', params: { q: x.name } })} testID="company">
          <Card style={{ paddingVertical: 14 }}>
            <Row gap={13}>
              <Avatar name={x.name} size={46} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight="semibold" numberOfLines={1}>
                  {x.name}
                </Text>
                <Text size="sm" tone="muted" numberOfLines={1}>
                  {t('companies.wonSummary', { won: x.won, contacts: t('companies.contact', { count: x.count }) })}
                </Text>
              </View>
              {x.value > 0 ? <Badge label={formatMoney(x.value, currentLang())} tone="accent" /> : null}
            </Row>
          </Card>
        </Press>
      ))}
    </Screen>
  );
}

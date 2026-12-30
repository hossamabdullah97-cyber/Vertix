import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Face } from '@/components/Face';
import { toast } from '@/components/Toast';
import { Badge, Button, Card, Divider, Empty, Ghost, Icon, Notice, Row, Screen, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { relative } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { useReturn } from '@/lib/leads';
import { channelsOf, reachOut, type Channel } from '@/lib/reach';
import { sinceOf } from '@/lib/report';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { peoplePath, pounds, type ReportLead, type ReportList } from '@/web/company-report';
import { REPORT_LISTS } from '@/web/shared';

const WAYS = { WHATSAPP: { icon: 'whatsapp', say: 'chat' }, CALL: { icon: 'phone', say: 'call' }, EMAIL: { icon: 'mail', say: 'email' } } as const;

/** The people behind one of the company report's numbers, each a tap from a message; for those waiting, a nudge to whoever has them. */
export default function ReportPeople() {
  const { key: asked, member, name: whose } = useLocalSearchParams<{ key: string; member?: string; name?: string }>();
  const key: ReportList = REPORT_LISTS.includes(asked as ReportList) ? (asked as ReportList) : 'waiting';
  const { t } = useTranslation('company');
  const c = useColors();
  const read = useApi<{ total: number; items: ReportLead[] }>(peoplePath(key, member));
  useReturn(() => read.refresh());
  /** Written to from here. */
  const [done, setDone] = useState<Record<string, true>>({});
  const [reminding, setReminding] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const items = read.data?.items ?? [];
  const more = (read.data?.total ?? 0) - items.length;
  const nameOf = (l: ReportLead) => l.name || l.company || l.email || l.phone || t('people.noName');

  async function reach(l: ReportLead, way: Channel) {
    setDone((d) => ({ ...d, [l.id]: true }));
    await reachOut(l, way).catch(() => toast(t('translation:lead.cannotOpen')));
  }
  async function remind() {
    setReminding(true);
    try {
      const r = await api<{ people: number; again: boolean }>('/reports/company/remind', { method: 'POST', json: {} });
      setSaid(r.again ? t('people.again') : t('people.reminded', { count: r.people }));
    } catch (e) {
      setSaid((e as Error).message);
    } finally {
      setReminding(false);
    }
  }

  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={read.refreshing} onRefresh={read.reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t(`people.${key}`) }} />
      {read.error && !read.data ? <Notice tone="danger">{read.error}</Notice> : null}
      {!read.data && !read.error ? [0, 1, 2].map((i) => <Ghost key={i} height={72} />) : null}
      {read.data ? <Text tone="muted">{[t(key === 'waiting' || key === 'returned' ? 'count.leads' : 'count.deals', { count: read.data.total }), whose ? t('people.with', { name: whose }) : ''].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', ')}</Text> : null}
      {read.data && !items.length ? <Empty icon="check" title={t('people.none')} /> : null}
      {key === 'waiting' && !member && items.length ? (
        said ? (
          <Notice tone="success">{said}</Notice>
        ) : (
          <View style={{ gap: 8 }}>
            <Button label={t(reminding ? 'people.reminding' : 'people.remind')} icon="bell" busy={reminding} onPress={() => void remind()} testID="report-remind" />
            <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
              {t('translation:report.reminder')}
            </Text>
          </View>
        )
      ) : null}
      {items.length ? (
        <Card padded={false}>
          {items.map((l, i) => {
            const name = nameOf(l);
            const way = channelsOf(l)[0];
            const who = l.person ? t('people.with', { name: l.person.name || l.person.email }) : '';
            return (
              <View key={l.id}>
                {i > 0 && <Divider />}
                <Row gap={12} style={{ paddingVertical: 11 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={() => router.push(`/lead/${l.id}`)} testID="report-person" style={({ pressed }) => ({ flex: 1, minWidth: 0, opacity: pressed ? 0.6 : 1 })}>
                    <Row gap={12}>
                      <Face name={name} photo={l.photoUrl} size={46} />
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text weight="semibold" numberOfLines={1}>
                          {name}
                        </Text>
                        <Text size="sm" tone="muted" numberOfLines={1}>
                          {[l.value > 0 ? pounds(l.value, currentLang()) : t(`sources.${l.source}`), who].filter(Boolean).join(' · ')}
                        </Text>
                        <Badge tone={key === 'waiting' ? 'danger' : key === 'quiet' ? 'warning' : 'neutral'} label={key === 'returned' ? relative(l.since) : sinceOf(l.since, t)} />
                      </View>
                    </Row>
                  </Pressable>
                  {done[l.id] ? (
                    <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="check" size={22} color={c.success} />
                    </View>
                  ) : key === 'unexplained' ? (
                    <Button small kind="soft" label={t('ask.why')} onPress={() => router.push(`/lead/${l.id}`)} />
                  ) : way ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={t(`people.${WAYS[way].say}`, { name })} testID={`report-${way}`} onPress={() => void reach(l, way)} hitSlop={4} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: way === 'WHATSAPP' ? c.successSoft : c.canvas, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                      <Icon name={WAYS[way].icon} size={22} color={way === 'WHATSAPP' ? c.success : c.ink} />
                    </Pressable>
                  ) : null}
                </Row>
              </View>
            );
          })}
        </Card>
      ) : null}
      {more > 0 ? <Text tone="muted">{t('people.more', { count: more })}</Text> : null}
    </Screen>
  );
}

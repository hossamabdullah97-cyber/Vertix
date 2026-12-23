import { useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BarRow } from '@/components/charts';
import { Face } from '@/components/Face';
import { Badge, Button, Card, Divider, Empty, Ghost, Icon, ListItem, Notice, Row, Screen, SectionTitle, Segmented, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { ltr, type FullCard } from '@/lib/card-editor';
import { cardName } from '@/lib/cards';
import { number, relative } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { periodWindows, shareOf } from '@/web/analytics';
import { formatMoney, sourceMeta, stageKey, type Stage } from '@/web/crm';
import type { LeadSummary } from '@/web/lead-lists';

type View4 = 'cards' | 'chips' | 'team' | 'leads';
const PERIODS = ['7', '30', '90'] as const;

/** One side of the numbers in full: each card, each chip, each person, or the leads that came in. */
export default function StatsView() {
  const { view, days } = useLocalSearchParams<{ view: View4; days?: string }>();
  const { t } = useTranslation('analytics');
  const [period, setPeriod] = useState<string>(PERIODS.includes(days as '7') ? days! : '30');
  const from = `?from=${encodeURIComponent(periodWindows(Number(period)).from.toISOString())}`;
  return (
    <>
      <Stack.Screen options={{ title: t(`views.${view}`) }} />
      {view === 'cards' ? (
        <Cards />
      ) : (
        <Shown
          path={view === 'chips' ? `/analytics/nfc-tags${from}` : view === 'team' ? `/analytics/members${from}` : `/leads/summary${from}`}
          head={<Segmented value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p as string, label: t(`period.d${p}`) }))} />}
          draw={(data) => (view === 'chips' ? <Chips rows={data as ChipRow[]} /> : view === 'team' ? <Team rows={data as MemberRow[]} /> : <Leads summary={data as LeadSummary} />)}
        />
      )}
    </>
  );
}

function Shown({ path, head, draw }: { path: string; head: ReactNode; draw: (data: unknown) => ReactNode }) {
  const c = useColors();
  const { data, error, loading, refreshing, reload } = useApi<unknown>(path);
  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      {head}
      {error && !data ? <Notice tone="danger">{error}</Notice> : null}
      {loading && !data ? [0, 1, 2].map((i) => <Ghost key={i} height={96} />) : data ? draw(data) : null}
    </Screen>
  );
}

/** Numbers side by side under a name. */
function Figures({ items }: { items: { label: string; value: string }[] }) {
  const c = useColors();
  return (
    <Row gap={8} style={{ flexWrap: 'wrap', marginTop: 12 }}>
      {items.map((x) => (
        <View key={x.label} style={{ flexGrow: 1, flexBasis: '30%', backgroundColor: c.canvas, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 9 }}>
          <Text size="lg" weight="semibold">
            {x.value}
          </Text>
          <Text size="xs" tone="muted" numberOfLines={1}>
            {x.label}
          </Text>
        </View>
      ))}
    </Row>
  );
}

type CardStats = Record<'VIEW' | 'CLICK' | 'SAVE' | 'SHARE' | 'NFC_SCAN', number>;
/** Every card over its whole life: the API keeps a card's counts that way. */
function Cards() {
  const { t } = useTranslation('analytics');
  const cards = useApi<FullCard[]>('/cards');
  const summary = useApi<LeadSummary>('/leads/summary');
  const [stats, setStats] = useState<Record<string, CardStats | null>>({});
  const ids = (cards.data ?? []).map((x) => x.id).join(',');
  useEffect(() => {
    let alive = true;
    const queue = ids ? ids.split(',') : [];
    // A few at a time: a workspace may have a hundred cards.
    const worker = async () => {
      for (let id = queue.shift(); id && alive; id = queue.shift()) {
        const at = id;
        const s = await api<CardStats>(`/analytics/cards/${at}`).catch(() => null);
        if (alive) setStats((all) => ({ ...all, [at]: s }));
      }
    };
    void Promise.all([0, 1, 2, 3].map(worker));
    return () => {
      alive = false;
    };
  }, [ids]);
  const rows = [...(cards.data ?? [])].sort((a, b) => (stats[b.id]?.VIEW ?? -1) - (stats[a.id]?.VIEW ?? -1));
  return (
    <Screen edges={[]}>
      <Text tone="muted">{t('cards.meta')}</Text>
      {cards.loading && !cards.data ? [0, 1, 2].map((i) => <Ghost key={i} height={150} />) : null}
      {cards.data && !rows.length ? <Empty icon="id-card" title={t('cards.empty')} /> : null}
      {rows.map((x) => {
        const s = stats[x.id];
        const n = (k: keyof CardStats) => (s ? number(s[k]) : s === null ? '—' : '…');
        return (
          <Card key={x.id}>
            <Text weight="semibold" numberOfLines={1}>
              {cardName(x)}
            </Text>
            <Text size="sm" tone="muted" numberOfLines={1}>
              {ltr(`/c/${x.slug}`)}
            </Text>
            <Figures
              items={[
                { label: t('metrics.VIEW'), value: n('VIEW') },
                { label: t('metrics.CLICK'), value: n('CLICK') },
                { label: t('metrics.SAVE'), value: n('SAVE') },
                { label: t('metrics.NFC_SCAN'), value: n('NFC_SCAN') },
                { label: t('metrics.LEADS'), value: summary.data ? number(summary.data.byCard[x.id] ?? 0) : '…' },
                { label: t('cards.saveRate'), value: s ? `${Math.round(shareOf(s.SAVE, s.VIEW))}%` : '…' },
              ]}
            />
          </Card>
        );
      })}
    </Screen>
  );
}

interface ChipRow {
  tagId: string;
  uid: string | null;
  holder: { name: string | null; email: string } | null;
  cardSlug: string | null;
  scans: number;
  repeats: number;
  visitors: number;
  leads: number;
  lastScanAt: string | null;
}
function Chips({ rows }: { rows: ChipRow[] }) {
  const { t } = useTranslation('analytics');
  if (!rows.length) return <Empty icon="nfc" title={t('chips.empty')} action={<Button label={t('chips.manage')} kind="secondary" onPress={() => router.push('/chips')} />} />;
  return (
    <>
      {rows.map((r) => (
        <Card key={r.tagId}>
          <Text weight="semibold" numberOfLines={1}>
            {r.holder?.name || r.holder?.email || (r.uid ? ltr(r.uid) : t('deletedChip'))}
          </Text>
          <Text size="sm" tone="muted" numberOfLines={1}>
            {[r.cardSlug ? ltr(`/c/${r.cardSlug}`) : t('deletedCard'), r.lastScanAt && relative(r.lastScanAt)].filter(Boolean).join(' · ')}
          </Text>
          <Figures items={[{ label: t('metrics.NFC_SCAN'), value: number(r.scans) }, { label: t('chips.repeats'), value: number(r.repeats) }, { label: t('metrics.LEADS'), value: number(r.leads) }]} />
        </Card>
      ))}
      <Button label={t('chips.manage')} kind="secondary" onPress={() => router.push('/chips')} />
    </>
  );
}

interface MemberRow {
  user: { id: string; name: string | null; email: string; avatarUrl: string | null };
  tags: number;
  scans: number;
  visitors: number;
  leads: number;
  wonLeads: number;
  wonValue: number;
}
function Team({ rows }: { rows: MemberRow[] }) {
  const { t } = useTranslation('analytics');
  if (!rows.length) return <Empty icon="people" title={t('team.empty')} />;
  return (
    <>
      <Text tone="muted">{t('team.meta')}</Text>
      {rows.map((r, i) => (
        <Card key={r.user.id}>
          <Row gap={12}>
            <Text size="lg" weight="semibold" tone="faint">
              {i + 1}
            </Text>
            <Face name={r.user.name || r.user.email} photo={r.user.avatarUrl} size={42} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="semibold" numberOfLines={1}>
                {r.user.name || r.user.email}
              </Text>
              <Text size="sm" tone="muted" numberOfLines={1}>
                {t('team.wonValue')}: {formatMoney(r.wonValue, currentLang())}
              </Text>
            </View>
          </Row>
          <Figures items={[{ label: t('metrics.NFC_SCAN'), value: number(r.scans) }, { label: t('metrics.LEADS'), value: number(r.leads) }, { label: t('team.won'), value: number(r.wonLeads) }]} />
        </Card>
      ))}
    </>
  );
}

function Leads({ summary }: { summary: LeadSummary }) {
  const { t } = useTranslation('analytics');
  const c = useColors();
  const stages = useApi<(Stage & { isWon?: boolean })[]>('/leads/stages');
  const { total } = summary;
  if (!total) return <Empty icon="inbox" title={t('leads.empty')} />;
  // One in no stage is counted in the first, as the list shows it.
  const by = [...(stages.data ?? [])].sort((a, b) => a.order - b.order).map((s) => ({ s, ...(summary.byStage[s.id] ?? { count: 0, value: 0 }) }));
  const sum = (list: typeof by, k: 'count' | 'value') => list.reduce((n, x) => n + x[k], 0);
  const won = by.filter((x) => x.s.isWon);
  const open = sum(by.filter((x) => !x.s.isWon && !/lost/i.test(x.s.name)), 'value');
  const wonCount = sum(won, 'count');
  const pct = (n: number) => Math.round(shareOf(n, total));
  const money = (n: number) => formatMoney(n, currentLang());
  return (
    <>
      <Card style={{ gap: 3 }}>
        <Text size="lg" weight="semibold">
          {t('leads.summary.new', { count: total, value: number(total) })}
        </Text>
        <Text tone="muted">
          {t('leads.summary.won', { count: wonCount, value: number(wonCount), pct: pct(wonCount) })}
          {sum(won, 'value') > 0 ? ` (${money(sum(won, 'value'))})` : ''}
        </Text>
        {open > 0 && <Text tone="muted">{t('leads.summary.open', { value: money(open) })}</Text>}
      </Card>
      <SectionTitle>{t('leads.byStage')}</SectionTitle>
      <Card style={{ paddingVertical: 8 }}>
        {by.map((x) => (
          <BarRow key={x.s.id} label={t(`crm:${stageKey(x.s.name)}`, { defaultValue: x.s.name })} value={[number(x.count), x.value > 0 && money(x.value)].filter(Boolean).join(' · ')} share={x.count / total} />
        ))}
      </Card>
      <SectionTitle>{t('leads.bySource')}</SectionTitle>
      <Card style={{ paddingVertical: 8 }}>
        {summary.sources.map((x) => (
          <BarRow key={x.source} label={t(`crm:sources.${x.source}`, { defaultValue: sourceMeta(x.source).label })} value={`${number(x.count)} · ${pct(x.count)}%`} share={x.count / total} />
        ))}
      </Card>
      <SectionTitle>{t('leads.byTemperature')}</SectionTitle>
      <Card padded={false}>
        {(['HOT', 'WARM', 'COLD'] as const).map((w, i) => (
          <View key={w}>
            {i > 0 && <Divider />}
            <ListItem title={t(`translation:temperature.${w}`)} leading={<Icon name="flame" size={20} color={w === 'HOT' ? c.hot : w === 'WARM' ? c.warm : c.cold} />} trailing={<Badge label={number(summary.byTemperature[w] ?? 0)} tone={w === 'HOT' ? 'danger' : w === 'WARM' ? 'warning' : 'neutral'} />} />
          </View>
        ))}
      </Card>
    </>
  );
}

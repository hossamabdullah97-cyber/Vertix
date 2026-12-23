import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BrandTile } from '@/components/BrandTile';
import { AreaChart, BarRow, Change, NumberTile } from '@/components/charts';
import { Rise } from '@/components/motion';
import { TAB_ROOM } from '@/components/TabBar';
import { Card, Divider, Ghost, Icon, ListItem, Notice, PageTitle, Row, Screen, SectionTitle, Segmented, Text } from '@/components/ui';
import { cap, date, number } from '@/lib/format';
import { tick } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { useReturn } from '@/lib/leads';
import { useNumbers, type Metric } from '@/lib/numbers';
import { isManager, useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { byWeek } from '@/web/analytics';
import { kindOf, shortName } from '@/web/link-kinds';
import { paymentBrand } from '@/web/paymentBrands';

/** Taps on one kind of button, as /analytics/links counts them. */
interface Tapped {
  type: string;
  platform: string | null;
  url: string | null;
  count: number;
}
const PERIODS = ['7', '30', '90'] as const;
const METRICS: { key: Metric; icon: string }[] = [
  { key: 'VIEW', icon: 'eye' },
  { key: 'CLICK', icon: 'tap' },
  { key: 'LEADS', icon: 'people' },
  { key: 'SAVE', icon: 'bookmark' },
  { key: 'NFC_SCAN', icon: 'nfc' },
];

/** How the cards do: one number large with its days, the others beside it, what was tapped, and where people came from. */
export default function Stats() {
  const { t } = useTranslation('analytics');
  const c = useColors();
  const { workspace } = useSession();
  const params = useLocalSearchParams<{ metric?: Metric }>();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('7');
  const [metric, setMetric] = useState<Metric>('VIEW');
  useEffect(() => {
    if (params.metric && METRICS.some((m) => m.key === params.metric)) setMetric(params.metric);
  }, [params.metric]);
  const days = Number(period);
  const numbers = useNumbers(days);
  const from = `?from=${encodeURIComponent(numbers.windows.from.toISOString())}`;
  const links = useApi<Tapped[]>(`/analytics/links${from}`);
  const refs = useApi<{ referrer: string; events: number }[]>(`/analytics/referrers${from}`);
  const reload = () => {
    void links.reload();
    void refs.reload();
    void numbers.reload();
  };
  useReturn(reload);

  const main = numbers.of(metric);
  const keys = numbers.windows.keys;
  // Ninety days are read as weeks; fewer, as days.
  const weeks = days === 90 ? byWeek(main.values, keys) : null;
  const values = weeks ? weeks.map((w) => w.value) : main.values;
  const starts = weeks ? weeks.map((w) => w.from) : keys;
  const every = days === 7 ? 1 : days === 30 ? 7 : 4;
  const labels = starts.map((k, i) => ((starts.length - 1 - i) % every ? '' : date(`${k}T12:00:00Z`, days === 7 ? { weekday: 'narrow' } : { day: 'numeric', month: 'numeric' })));

  // Buttons of one kind together (three WhatsApp numbers are WhatsApp).
  const taps = useMemo(() => {
    const all = new Map<string, { label: string; icon: string; color: string; count: number }>();
    for (const x of links.data ?? []) {
      const kind = x.type === 'PAYMENT' ? null : kindOf({ type: x.type, config: { url: x.url ?? '' } });
      const key = kind?.key ?? `pay-${x.platform}`;
      const had = all.get(key);
      if (had) had.count += x.count;
      else all.set(key, { label: kind ? shortName(kind, currentLang()) : paymentBrand(x.platform ?? '').label, icon: kind?.icon ?? 'wallet', color: kind?.color ?? '#3E5C76', count: x.count });
    }
    return [...all].sort((a, b) => b[1].count - a[1].count).slice(0, 6);
  }, [links.data]);
  const came = refs.data ?? [];
  const cameAll = came.reduce((n, r) => n + r.events, 0);
  const place = (r: string) => {
    if (r === 'qr' || r === 'signature' || r === 'direct') return t(`sources.${r}`);
    try {
      return new URL(r).hostname.replace(/^www\./, '');
    } catch {
      return r;
    }
  };
  const first = numbers.loading && !numbers.data;

  return (
    <Screen contentStyle={{ paddingTop: 14, paddingBottom: TAB_ROOM }} refreshControl={<RefreshControl refreshing={numbers.refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      <PageTitle title={t('translation:tabs.stats')} />
      <Segmented
        value={period}
        onChange={(v) => {
          tick();
          setPeriod(v);
        }}
        options={PERIODS.map((p) => ({ value: p, label: t(`period.d${p}`) }))}
      />
      {numbers.error && !numbers.data ? <Notice tone="danger">{numbers.error}</Notice> : null}

      {first ? (
        <>
          <Ghost height={270} />
          <Row gap={12}>
            <Ghost height={132} style={{ flex: 1 }} />
            <Ghost height={132} style={{ flex: 1 }} />
          </Row>
        </>
      ) : (
        <Rise style={{ gap: 12 }}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }} align="flex-start">
              <View style={{ flex: 1 }}>
                <Text tone="muted">{cap(t(`did.${metric}`))}</Text>
                <Text weight="bold" style={{ fontSize: 40, lineHeight: 56 }} testID="stats-total">
                  {number(main.total)}
                </Text>
              </View>
              <Change pct={main.pct} big />
            </Row>
            {main.total > 0 ? (
              <AreaChart values={values} height={164} labels={labels} label={`${t(`did.${metric}`)}: ${number(main.total)}`} />
            ) : (
              <Text tone="muted" style={{ paddingVertical: 18 }}>
                {t('metrics.noActivity')}
              </Text>
            )}
          </Card>
          {[METRICS.filter((m) => m.key !== metric).slice(0, 2), METRICS.filter((m) => m.key !== metric).slice(2, 4)].map((pair, i) => (
            <Row key={i} gap={12}>
              {pair.map((m) => {
                const n = numbers.of(m.key);
                return (
                  <NumberTile
                    key={m.key}
                    testID={`stats-${m.key}`}
                    icon={m.icon}
                    label={cap(t(`did.${m.key}`))}
                    value={number(n.total)}
                    pct={n.pct}
                    values={weeks ? byWeek(n.values, keys).map((w) => w.value) : n.values}
                    onPress={() => {
                      tick();
                      setMetric(m.key);
                    }}
                  />
                );
              })}
            </Row>
          ))}
        </Rise>
      )}

      <Rise index={1} style={{ gap: 10 }}>
        <SectionTitle>{t('tapped.title')}</SectionTitle>
        <Card style={{ paddingVertical: 8 }}>
          {taps.length ? (
            taps.map(([key, x]) => <BarRow key={key} lead={<BrandTile icon={x.icon} color={x.color} size={44} radius={14} />} label={x.label} value={number(x.count)} share={x.count / taps[0]![1].count} />)
          ) : (
            <Text tone="muted" style={{ paddingVertical: 10 }}>
              {t('tapped.empty')}
            </Text>
          )}
        </Card>
      </Rise>

      <Rise index={2} style={{ gap: 10 }}>
        <SectionTitle>{t('sources.title')}</SectionTitle>
        <Card style={{ paddingVertical: 8 }}>
          {came.length ? (
            came.map((r) => <BarRow key={r.referrer} label={place(r.referrer)} value={`${Math.round((r.events / cameAll) * 100)}%`} share={r.events / cameAll} />)
          ) : (
            <Text tone="muted" style={{ paddingVertical: 10 }}>
              {t('sources.empty')}
            </Text>
          )}
        </Card>
      </Rise>

      <Card padded={false}>
        {([['cards', 'id-card'], ['leads', 'people'], ['chips', 'nfc'], ...(workspace && isManager(workspace.role) ? [['team', 'briefcase'] as const] : [])] as const).map(([v, icon], i) => (
          <View key={v}>
            {i > 0 && <Divider />}
            <ListItem title={t(`${v}.title`)} testID={`stats-open-${v}`} leading={<Icon name={icon} size={22} color={c.accentText} />} onPress={() => router.push({ pathname: '/stats/[view]', params: { view: v, days: period } })} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

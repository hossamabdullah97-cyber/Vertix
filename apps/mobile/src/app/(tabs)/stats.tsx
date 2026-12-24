import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BrandTile } from '@/components/BrandTile';
import { AreaChart, BarRow } from '@/components/charts';
import { Rise } from '@/components/motion';
import { Mark } from '@/components/Setting';
import { TAB_ROOM } from '@/components/TabBar';
import { Top } from '@/components/Top';
import { Button, Card, Divider, Empty, Ghost, Icon, ListItem, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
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

/** What people do with the card: one number in words with its days, the rest as a list, then what they tapped and where they came from, once there is any of it. */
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

  // A day that has hardly begun is not a fall: today is drawn once something has happened in it.
  const began = weeks || main.total === 0 || (values[values.length - 1] ?? 0) > 0;
  const drawn = began ? values : values.slice(0, -1);
  const under = began ? labels : labels.slice(0, -1);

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
  const nothing = !first && !numbers.error && METRICS.every((m) => !numbers.of(m.key).total);
  const reports = ([['cards', 'id-card'], ['leads', 'people'], ['chips', 'nfc'], ['team', 'briefcase']] as const).filter(([v]) => v !== 'team' || (workspace && workspace.org.kind !== 'PERSONAL' && isManager(workspace.role)));

  return (
    <Screen contentStyle={{ paddingTop: 16, paddingBottom: TAB_ROOM, gap: 20 }} refreshControl={<RefreshControl refreshing={numbers.refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Top title={t('translation:tabs.stats')} about={t('translation:about.stats')} />
      <Row gap={0} style={{ backgroundColor: c.elevated, borderRadius: 14, padding: 4 }}>
        {PERIODS.map((p) => {
          const on = p === period;
          return (
            <Pressable
              key={p}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              testID={`period-${p}`}
              onPress={() => {
                tick();
                setPeriod(p);
              }}
              hitSlop={{ top: 4, bottom: 4 }}
              style={{ flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.surface : 'transparent' }}
            >
              <Text weight={on ? 'semibold' : 'regular'} style={{ fontSize: 14, color: on ? c.ink : c.muted }}>
                {t(`translation:results.last.${p}`)}
              </Text>
            </Pressable>
          );
        })}
      </Row>
      {numbers.error && !numbers.data ? <Notice tone="danger">{numbers.error}</Notice> : null}

      {first ? (
        <>
          <Ghost height={270} />
          <Ghost height={260} />
        </>
      ) : nothing ? (
        <Card padded={false}>
          <Empty icon="bars-up" title={t('translation:results.none')} body={t('translation:results.noneBody')} action={<Button label={t('translation:cards.share')} icon="qr" onPress={() => router.push('/share')} style={{ marginTop: 8 }} testID="results-share" />} />
        </Card>
      ) : (
        <Rise style={{ gap: 14 }}>
          <Card>
            <Text tone="muted">{cap(t(`did.${metric}`))}</Text>
            <Text weight="bold" style={{ fontSize: 44, lineHeight: 60 }} testID="stats-total">
              {number(main.total)}
            </Text>
            {main.pct !== null ? (
              <Text size="sm" weight="medium" style={{ color: Math.round(main.pct) === 0 ? c.muted : main.pct > 0 ? c.success : c.danger }}>
                {Math.round(main.pct) === 0 ? t('translation:results.same') : t(main.pct > 0 ? 'translation:results.more' : 'translation:results.less', { pct: number(Math.min(999, Math.abs(Math.round(main.pct)))) })}
              </Text>
            ) : null}
            {main.total > 0 ? (
              <View style={{ marginTop: 14 }}>
                <AreaChart values={drawn} height={140} labels={under} label={`${t(`did.${metric}`)}: ${number(main.total)}`} />
              </View>
            ) : null}
          </Card>
          {/* All of it as a list with whole words; a tap draws that one above. */}
          <Card padded={false}>
            {METRICS.map((m, i) => {
              const on = m.key === metric;
              return (
                <Pressable
                  key={m.key}
                  testID={`stats-${m.key}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    tick();
                    setMetric(m.key);
                  }}
                  style={{ backgroundColor: on ? c.accentSoft : 'transparent', borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}
                >
                  <Row gap={14} style={{ paddingHorizontal: 18, minHeight: 58 }}>
                    <Icon name={m.icon} size={21} color={on ? c.accentText : c.muted} />
                    <Text weight={on ? 'semibold' : 'regular'} style={{ flex: 1 }}>
                      {cap(t(`did.${m.key}`))}
                    </Text>
                    <Text size="lg" weight="semibold">
                      {number(numbers.of(m.key).total)}
                    </Text>
                  </Row>
                </Pressable>
              );
            })}
          </Card>
        </Rise>
      )}

      {taps.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('tapped.title')}</SectionTitle>
          <Card style={{ paddingVertical: 8 }}>
            {taps.map(([key, x]) => (
              <BarRow key={key} lead={<BrandTile icon={x.icon} color={x.color} size={40} radius={13} />} label={x.label} value={number(x.count)} share={x.count / taps[0]![1].count} />
            ))}
          </Card>
        </View>
      )}

      {came.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('translation:results.from')}</SectionTitle>
          <Card style={{ paddingVertical: 8 }}>
            {came.map((r) => (
              <BarRow key={r.referrer} label={place(r.referrer)} value={`${Math.round((r.events / cameAll) * 100)}%`} share={r.events / cameAll} />
            ))}
          </Card>
        </View>
      )}

      {!first && (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('translation:results.reports')}</SectionTitle>
          <Card padded={false}>
            {reports.map(([v, icon], i) => (
              <View key={v}>
                {i > 0 && <Divider />}
                <ListItem title={t(`translation:results.report.${v}.title`)} subtitle={t(`translation:results.report.${v}.body`)} subtitleLines={2} testID={`stats-open-${v}`} leading={<Mark icon={icon} />} onPress={() => router.push({ pathname: '/stats/[view]', params: { view: v, days: period } })} />
              </View>
            ))}
          </Card>
        </View>
      )}
    </Screen>
  );
}

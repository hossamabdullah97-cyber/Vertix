import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { BrandTile } from '@/components/BrandTile';
import { BarRow } from '@/components/charts';
import { LightBar } from '@/components/hero';
import { Press, Rise } from '@/components/motion';
import { Mark } from '@/components/Setting';
import { Glow } from '@/components/Stage';
import { TAB_ROOM } from '@/components/TabBar';
import { Button, Card, Empty, Forward, Ghost, Icon, ListItem, Notice, Row, SectionTitle, Text } from '@/components/ui';
import { cap, date, number } from '@/lib/format';
import { tick } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { useReturn } from '@/lib/leads';
import { useNumbers, type Metric } from '@/lib/numbers';
import { saveFile } from '@/lib/save-file';
import { todoSaid } from '@/lib/report';
import { isManager, useSession } from '@/lib/session';
import { reportPath, todosOf, type CompanyReport } from '@/web/company-report';
import { can } from '@/web/permissions';
import { toast } from '@/components/Toast';
import { csvCell } from '@/web/export-leads';
import { radius, useColors, useShadow, useTint, type Tint } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { kindOf, shortName } from '@/web/link-kinds';
import { paymentBrand } from '@/web/paymentBrands';
import { isVia } from '@/web/visit-source';

/** Taps on one kind of button, as /analytics/links counts them. */
interface Tapped {
  type: string;
  platform: string | null;
  url: string | null;
  /** Different people who pressed it. */
  people: number;
}
const PERIODS = ['7', '30', '90'] as const;
/** How far the sheet climbs over the blue. */
const LAP = 30;
const METRICS: { key: Metric; icon: string; tint: Tint }[] = [
  { key: 'VIEW', icon: 'eye', tint: 'blue' },
  { key: 'CLICK', icon: 'tap', tint: 'violet' },
  { key: 'LEFT', icon: 'people', tint: 'teal' },
  { key: 'SAVE', icon: 'bookmark', tint: 'amber' },
  { key: 'NFC_SCAN', icon: 'nfc', tint: 'green' },
];

/** What people do with the card: one number in words with its days, the rest as a list, then what they tapped and where they came from, once there is any of it. */
export default function Stats() {
  const { t } = useTranslation('analytics');
  const c = useColors();
  const shadow = useShadow();
  const tint = useTint();
  const { top } = useSafeAreaInsets();
  const { me, workspace } = useSession();
  const params = useLocalSearchParams<{ metric?: Metric }>();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('7');
  const [metric, setMetric] = useState<Metric>('VIEW');
  useEffect(() => {
    if (params.metric && METRICS.some((m) => m.key === params.metric)) setMetric(params.metric);
  }, [params.metric]);
  const days = Number(period);
  const numbers = useNumbers(days);
  const from = `?from=${encodeURIComponent(numbers.from.toISOString())}`;
  const links = useApi<Tapped[]>(`/analytics/links${from}`);
  const refs = useApi<{ referrer: string; people: number }[]>(`/analytics/referrers${from}`);
  const reload = () => {
    void links.reload();
    void refs.reload();
    void numbers.reload();
    void report.refresh();
  };
  useReturn(() => (void links.refresh(), void refs.refresh(), numbers.refresh(), void report.refresh()));

  // Whoever runs a team starts from how the company does.
  const runs = me?.workspaceKind === 'TEAM' && can(me, 'analytics');
  const report = useApi<CompanyReport>(runs ? reportPath(30) : null);
  const first3 = report.data ? todosOf(report.data)[0] : undefined;

  const main = numbers.of(metric);
  const keys = numbers.keys;
  // Ninety days are read as weeks; fewer, as days.
  const weeks = numbers.weeks;
  const values = weeks ? weeks.map((w) => w.people[metric]) : main.values;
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
      if (had) had.count += x.people;
      else all.set(key, { label: kind ? shortName(kind, currentLang()) : paymentBrand(x.platform ?? '').label, icon: kind?.icon ?? 'wallet', color: kind?.color ?? '#3E5C76', count: x.people });
    }
    return [...all].sort((a, b) => b[1].count - a[1].count).slice(0, 6);
  }, [links.data]);
  const came = refs.data ?? [];
  const cameAll = came.reduce((n, r) => n + r.people, 0);
  const place = (r: string) => {
    if (r === 'direct' || isVia(r)) return t(`sources.${r}`);
    try {
      return new URL(r).hostname.replace(/^www\./, '');
    } catch {
      return r;
    }
  };
  const first = numbers.loading && !numbers.data;
  const nothing = !first && !numbers.error && METRICS.every((m) => !numbers.of(m.key).total);
  const reports = ([['cards', 'id-card'], ['leads', 'people'], ['chips', 'nfc'], ['team', 'briefcase']] as const).filter(([v]) => v !== 'team' || (workspace && workspace.org.kind !== 'PERSONAL' && isManager(workspace.role)));

  /** Each day's numbers, as a file Excel opens. */
  async function keep() {
    const daily = numbers.data!.daily;
    const rows = [
      [t('csv.day'), ...METRICS.flatMap((m) => [t('csv.people', { what: t(`metrics.${m.key}`) }), t('csv.times', { what: t(`metrics.${m.key}`) })])],
      ...keys.map((k, i) => [k, ...METRICS.flatMap((m) => [daily.people[m.key][i] ?? 0, daily.times[m.key][i] ?? 0])]),
    ];
    try {
      if (await saveFile(`vertex-analytics-${keys[0]}-${keys[keys.length - 1]}.csv`, `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8')) toast(t('translation:company.exported'));
    } catch (e) {
      toast((e as Error).message);
    }
  }

  const peak = Math.max(...drawn, 1);
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <LightBar />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: TAB_ROOM + 10 }} refreshControl={<RefreshControl refreshing={numbers.refreshing} onRefresh={reload} tintColor="#FFFFFF" progressViewOffset={top} colors={[c.accent]} />}>
        <View style={{ backgroundColor: c.brand, paddingTop: Math.max(top, 12) + 8, paddingHorizontal: 20, paddingBottom: LAP + 22, overflow: 'hidden' }}>
          <Glow color={c.brand} />
          <Row style={{ minHeight: 46 }}>
            <Text weight="bold" accessibilityRole="header" style={{ flex: 1, color: '#FFFFFF', fontSize: 28, lineHeight: 42 }}>
              {t('translation:tabs.stats')}
            </Text>
          </Row>
          <Row gap={0} style={{ marginTop: 8, height: 44, borderRadius: 22, padding: 4, backgroundColor: 'rgba(255, 255, 255, 0.16)' }}>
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
                  hitSlop={{ top: 6, bottom: 6 }}
                  style={{ flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#FFFFFF' : 'transparent' }}
                >
                  <Text weight={on ? 'semibold' : 'medium'} style={{ fontSize: 14, lineHeight: 21, color: on ? '#0B0F19' : '#FFFFFF' }}>
                    {t(`translation:results.last.${p}`)}
                  </Text>
                </Pressable>
              );
            })}
          </Row>
          {nothing ? null : <Text style={{ color: '#FFFFFF', opacity: 0.92, marginTop: 20 }}>{first ? ' ' : cap(t(`did.${metric}`))}</Text>}
          <Row gap={12} align="flex-end">
            <Text weight="bold" allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: 58, lineHeight: 74 }} testID="stats-total">
              {first ? '–' : number(main.total)}
            </Text>
            {main.pct !== null && !first ? (
              <Row gap={4} style={{ height: 28, borderRadius: 14, paddingHorizontal: 11, marginBottom: 15, backgroundColor: 'rgba(255, 255, 255, 0.2)' }}>
                {Math.round(main.pct) !== 0 && <Icon name={main.pct > 0 ? 'trend' : 'drop'} size={15} color="#FFFFFF" />}
                <Text size="sm" weight="semibold" accessibilityLabel={Math.round(main.pct) === 0 ? t('translation:results.same') : t(main.pct > 0 ? 'translation:results.more' : 'translation:results.less', { pct: number(Math.min(999, Math.abs(Math.round(main.pct)))) })} style={{ color: '#FFFFFF' }}>
                  {Math.round(main.pct) === 0 ? t('translation:results.same') : `${number(Math.min(999, Math.abs(Math.round(main.pct))))}%`}
                </Text>
              </Row>
            ) : null}
          </Row>
          <View accessible accessibilityRole="image" accessibilityLabel={`${t(`did.${metric}`)}: ${number(main.total)}`} style={{ height: nothing ? 34 : 134, flexDirection: 'row', alignItems: 'flex-end', gap: drawn.length > 20 ? 3 : 10 }}>
            {drawn.map((v, i) => (
              <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <View style={{ width: '100%', height: Math.max(5, (v / peak) * 104), borderRadius: drawn.length > 20 ? 3 : 11, backgroundColor: i === drawn.length - 1 ? '#FFFFFF' : 'rgba(255, 255, 255, 0.3)' }} />
                <Text size="xs" numberOfLines={1} allowFontScaling={false} style={{ color: '#FFFFFF', opacity: 0.9, height: 18, minWidth: 34, textAlign: 'center' }}>
                  {under[i] ?? ''}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ marginTop: -LAP, borderTopStartRadius: LAP, borderTopEndRadius: LAP, backgroundColor: c.page, paddingHorizontal: 16, paddingTop: 18, gap: 18 }}>
          {numbers.error && !numbers.data ? <Notice tone="danger">{numbers.error}</Notice> : null}
          {runs ? (
            <Card padded={false}>
              <ListItem title={t('translation:report.open')} subtitle={report.data && first3 ? todoSaid(report.data, first3, t) : t('translation:report.body')} leading={<Mark icon="chart-bar" size={46} />} trailing={<Forward color={c.faint} />} onPress={() => router.push('/stats/company')} testID="stats-company" />
            </Card>
          ) : null}
          {first ? (
            <Ghost height={190} />
          ) : nothing ? (
            <Card>
              <Empty icon="bars-up" title={t('translation:results.none')} body={t('translation:results.noneBody')} action={<Button label={t('translation:cards.shareLong')} icon="send" onPress={() => router.push('/share')} style={{ marginTop: 8 }} testID="results-share" />} />
            </Card>
          ) : (
            // Each number on its own; a tap draws its days above.
            <Rise style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 11 }}>
              {METRICS.map((m) => {
                const on = m.key === metric;
                const mark = tint(m.tint);
                return (
                  <Press
                    key={m.key}
                    testID={`stats-${m.key}`}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      tick();
                      setMetric(m.key);
                    }}
                    style={{ flexGrow: 1, flexBasis: '45%', backgroundColor: c.surface, boxShadow: shadow, borderRadius: radius.lg, padding: 14, borderWidth: 2, borderColor: on ? c.accent : c.surface }}
                  >
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Text weight="bold" style={{ fontSize: 25, lineHeight: 36 }}>
                        {number(numbers.of(m.key).total)}
                      </Text>
                      <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: mark.soft, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name={m.icon} size={21} color={mark.ink} />
                      </View>
                    </Row>
                    <Text size="sm" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
                      {cap(t(`did.${m.key}`))}
                    </Text>
                    {numbers.of(m.key).times > numbers.of(m.key).total ? (
                      <Text size="xs" tone="faint" numberOfLines={1}>
                        {t(`times.${m.key}`, { count: numbers.of(m.key).times, value: number(numbers.of(m.key).times) })}
                      </Text>
                    ) : null}
                  </Press>
                );
              })}
            </Rise>
          )}

      {taps.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('tapped.title')}</SectionTitle>
          <Card>
            {taps.map(([key, x]) => (
              <BarRow key={key} lead={<BrandTile icon={x.icon} color={x.color} size={34} radius={11} />} label={x.label} value={number(x.count)} share={x.count / taps[0]![1].count} />
            ))}
          </Card>
        </View>
      )}

      {came.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('translation:results.from')}</SectionTitle>
          <Card>
            {came.map((r) => (
              <BarRow key={r.referrer} label={place(r.referrer)} value={`${Math.round((r.people / cameAll) * 100)}%`} share={r.people / cameAll} />
            ))}
          </Card>
        </View>
      )}

      {!first && (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('translation:results.reports')}</SectionTitle>
          <Card padded={false}>
            {reports.map(([v, icon]) => (
              <ListItem key={v} title={t(`translation:results.report.${v}.title`)} testID={`stats-open-${v}`} leading={<Mark icon={icon} />} onPress={() => router.push({ pathname: '/stats/[view]', params: { view: v, days: period } })} />
            ))}
            <ListItem title={t('translation:more.rows.occasions.title')} testID="stats-occasions" leading={<Mark icon="calendar" />} onPress={() => router.push('/crm/occasions')} />
            {nothing ? null : <ListItem title={t('export')} testID="stats-export" leading={<Mark icon="download" />} trailing={<View />} onPress={() => void keep()} />}
          </Card>
        </View>
      )}
        </View>
      </ScrollView>
    </View>
  );
}

import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BarRow } from '@/components/charts';
import { Face } from '@/components/Face';
import { toast } from '@/components/Toast';
import { Badge, Button, Card, Empty, ListItem, LoadingPage, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { cap, date, number, relative } from '@/lib/format';
import { ltr } from '@/lib/card-editor';
import { currentLang } from '@/lib/i18n';
import { saveFile } from '@/lib/save-file';
import { useWorkspaceFromLink } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { formatMoney, stageKey, type Stage } from '@/web/crm';
import { csvCell } from '@/web/export-leads';

interface Report {
  occasion: { id: string; name: string; startsOn: string; endsOn: string; days: number; status: 'upcoming' | 'live' | 'past'; day: number | null };
  totals: { taps: number; reached: number; views: number; leads: number; meetings: number; contacted: number; medianReplyHours: number | null; won: { count: number; value: number } };
  usual: { leads: number; taps: number; reached: number };
  days: { date: string; taps: number; views: number; leads: number }[];
  hours: number[];
  members: { user: { id: string; name: string | null; email: string }; scans: number; visitors: number; leads: number; wonLeads: number }[];
  chips: { tagId: string; uid: string | null; holder: { name: string | null; email: string } | null; scans: number; leads: number }[];
  leads: { id: string; name: string | null; company: string | null; email: string | null; phone: string | null; createdAt: string; firstContactedAt: string | null; stageId: string | null; value: number; by: string | null }[];
}

const HOUR = 3_600_000;
const tenth = (n: number) => number(Math.round(n * 10) / 10);

/** What an exhibition or an event brought in, against an ordinary day (apps/web/app/analytics/events/[id]/page.tsx). */
export default function OccasionReport() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const { t } = useTranslation('dashboard');
  const c = useColors();
  const read = useApi<Report>(inWorkspace ? `/reports/occasions/${id}` : null);
  const stages = useApi<Stage[]>('/leads/stages');
  const [error, setError] = useState<string | null>(null);
  const r = read.data;
  if (!r) return read.error ? <Screen edges={[]}><Notice tone="danger">{read.error}</Notice></Screen> : <LoadingPage />;

  const { occasion: o, totals, usual } = r;
  // Days so far while it runs; all of them once it is over.
  const perDay = totals.leads / (o.status === 'live' ? (o.day ?? 1) : o.days);
  const times = usual.leads > 0 ? perDay / usual.leads : null;
  const peak = r.hours.indexOf(Math.max(...r.hours));
  const stageName = (x: string | null) => {
    const s = (stages.data ?? []).find((y) => y.id === x);
    return s ? t(`crm:${stageKey(s.name)}`, { defaultValue: s.name }) : '';
  };
  const hour = (h: number) => date(new Date(Date.UTC(2026, 0, 1, h)), { hour: 'numeric', timeZone: 'UTC' });
  const span = (h: number) => (h < 1 ? t('eventReport.underHour') : h < 24 ? t('crm:waiting.hours', { count: Math.round(h) }) : t('crm:waiting.days', { count: Math.round(h / 24) }));
  const waiting = totals.leads - totals.contacted;
  const most = Math.max(1, ...r.days.map((d) => d.leads));

  async function keep() {
    setError(null);
    const h = t('eventReport.csv', { returnObjects: true }) as Record<string, string>;
    const when = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16).replace('T', ' ') : '');
    const rows = [[h.name, h.company, h.email, h.phone, h.by, h.added, h.contacted, h.stage], ...r!.leads.map((l) => [l.name, l.company, l.email, l.phone, l.by, when(l.createdAt), when(l.firstContactedAt), stageName(l.stageId)])];
    try {
      if (await saveFile(`${o.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'event'}-${o.startsOn}.csv`, `\uFEFF${rows.map((x) => x.map(csvCell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8')) toast(t('translation:company.exported'));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const day = (k: string, year: boolean) => date(`${k}T12:00:00Z`, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={read.refreshing} onRefresh={read.reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: o.name }} />
      <Row gap={10} style={{ flexWrap: 'wrap' }}>
        <Text tone="muted">{o.startsOn === o.endsOn ? day(o.startsOn, true) : t('occasions.range', { from: day(o.startsOn, false), to: day(o.endsOn, true) })}</Text>
        <Badge tone={o.status === 'live' ? 'success' : 'neutral'} label={o.status === 'live' ? t('eventReport.live', { day: number(o.day ?? 1), days: number(o.days) }) : t(o.status === 'upcoming' ? 'eventReport.upcoming' : 'eventReport.ended')} />
      </Row>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {o.status === 'upcoming' ? (
        <Empty icon="calendar" title={t('eventReport.upcoming')} body={t('eventReport.notYet')} />
      ) : (
        <>
          {totals.leads > 0 ? (
            <Card style={{ backgroundColor: c.accentSoft }}>
              <Text weight="medium">{times !== null && times >= 1.5 ? t('eventReport.times', { x: tenth(times), per: tenth(perDay) }) : times === null ? t('eventReport.fromNothing', { count: totals.leads, n: number(totals.leads) }) : t('eventReport.perDay', { per: tenth(perDay) })}</Text>
            </Card>
          ) : null}
          <Row gap={11} style={{ flexWrap: 'wrap' }}>
            {([
              ['leads', totals.leads, t('eventReport.usual', { n: number(usual.leads) })],
              ['reached', totals.reached, t('eventReport.usual', { n: number(usual.reached) })],
              ['taps', totals.taps, t('eventReport.usual', { n: number(usual.taps) })],
              ['meetings', totals.meetings, t('eventReport.views', { n: number(totals.views) })],
            ] as const).map(([k, v, under]) => (
              <Card key={k} style={{ flexGrow: 1, flexBasis: '45%', paddingVertical: 14 }}>
                <Text weight="bold" style={{ fontSize: 25, lineHeight: 36 }}>
                  {number(v)}
                </Text>
                <Text size="sm" weight="medium">
                  {t(`eventReport.${k}`)}
                </Text>
                <Text size="xs" tone="muted">
                  {under}
                </Text>
              </Card>
            ))}
          </Row>

          <SectionTitle>{t('eventReport.followUp')}</SectionTitle>
          <Card style={{ gap: 6 }}>
            {totals.leads === 0 ? (
              <Text tone="muted">{t('eventReport.noLeads')}</Text>
            ) : (
              <>
                <BarRow label={t('eventReport.contacted', { c: number(totals.contacted), n: number(totals.leads) })} value={`${number(Math.round((totals.contacted / totals.leads) * 100))}%`} share={totals.contacted / totals.leads} />
                {totals.medianReplyHours !== null ? <Text tone="muted">{t('eventReport.median', { span: span(totals.medianReplyHours) })}</Text> : null}
                {waiting > 0 ? <Text tone="warning" weight="medium">{t('eventReport.stillWaiting', { count: waiting, n: number(waiting) })}</Text> : null}
                {totals.won.count > 0 ? <Text weight="medium">{t('eventReport.won', { count: totals.won.count, n: number(totals.won.count), value: formatMoney(totals.won.value, currentLang()) })}</Text> : null}
              </>
            )}
          </Card>

          <SectionTitle>{t('eventReport.byDay')}</SectionTitle>
          <Card>
            {r.days.map((d) => (
              <View key={d.date}>
                <BarRow label={cap(date(`${d.date}T12:00:00Z`, { weekday: 'long', day: 'numeric', month: 'short' }))} value={number(d.leads)} share={d.leads / most} />
                <Text size="xs" tone="faint" style={{ marginTop: -6, marginBottom: 6 }}>
                  {t('eventReport.dayLine', { leads: number(d.leads), views: number(d.views), taps: number(d.taps) })}
                </Text>
              </View>
            ))}
          </Card>

          {(r.hours[peak] ?? 0) > 0 ? (
            <>
              <SectionTitle>{t('eventReport.hours')}</SectionTitle>
              <Card style={{ gap: 10 }}>
                <Text weight="medium">{t('eventReport.peak', { from: hour(peak), to: hour((peak + 1) % 24) })}</Text>
                <View accessible accessibilityRole="image" accessibilityLabel={t('eventReport.peak', { from: hour(peak), to: hour((peak + 1) % 24) })} style={{ flexDirection: 'row', gap: 3 }}>
                  {r.hours.map((v, h) => (
                    <View key={h} style={{ flex: 1, height: 34, borderRadius: 4, backgroundColor: c.accent, opacity: v ? 0.2 + (0.8 * v) / r.hours[peak]! : 0.08 }} />
                  ))}
                </View>
                <Row style={{ justifyContent: 'space-between' }}>
                  {[0, 6, 12, 18, 23].map((h) => (
                    <Text key={h} size="xs" tone="faint">
                      {hour(h)}
                    </Text>
                  ))}
                </Row>
                <Text size="sm" tone="muted">
                  {t('eventReport.hoursHint')}
                </Text>
              </Card>
            </>
          ) : null}

          <SectionTitle>{t('eventReport.team')}</SectionTitle>
          <Card padded={!r.members.length}>
            {r.members.length ? (
              r.members.map((m) => <ListItem key={m.user.id} title={m.user.name || m.user.email} subtitle={[`${t('eventReport.cols.reached')}: ${number(m.visitors)}`, `${t('eventReport.cols.leads')}: ${number(m.leads)}`, `${t('eventReport.cols.won')}: ${number(m.wonLeads)}`].join(' · ')} leading={<Face name={m.user.name || m.user.email} size={42} />} />)
            ) : (
              <Text tone="muted">{t('eventReport.noTeam')}</Text>
            )}
          </Card>

          {r.chips.length ? (
            <>
              <SectionTitle>{t('eventReport.chips')}</SectionTitle>
              <Card padded={false}>
                {r.chips.map((x) => (
                  <ListItem key={x.tagId} title={x.holder?.name || x.holder?.email || (x.uid ? ltr(x.uid) : '—')} subtitle={t('eventReport.chipLine', { taps: number(x.scans), leads: number(x.leads) })} />
                ))}
              </Card>
            </>
          ) : null}

          {r.leads.length ? (
            <>
              <SectionTitle>{t('eventReport.leadsTitle', { n: number(r.leads.length) })}</SectionTitle>
              <Button label={t('eventReport.export')} icon="download" kind="secondary" onPress={() => void keep()} testID="occasion-export" />
              <Card padded={false}>
                {r.leads.map((l) => {
                  const hours = l.firstContactedAt ? 0 : Math.floor((Date.now() - new Date(l.createdAt).getTime()) / HOUR);
                  return (
                    <ListItem
                      key={l.id}
                      title={l.name || t('eventReport.unnamed')}
                      subtitle={[l.company, l.by && t('eventReport.by', { name: l.by }), relative(l.createdAt)].filter(Boolean).join(' · ')}
                      leading={<Face name={l.name} size={42} />}
                      trailing={hours >= 1 ? <Badge tone="warning" label={span(hours)} /> : l.firstContactedAt ? <Badge tone="success" label={t('eventReport.reachedOut')} /> : undefined}
                      onPress={() => router.push(`/lead/${l.id}`)}
                      testID="occasion-lead"
                    />
                  );
                })}
              </Card>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

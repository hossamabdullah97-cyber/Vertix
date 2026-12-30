import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { leave } from '@/components/Blue';
import { GlassButton, LightBar } from '@/components/hero';
import { Face } from '@/components/Face';
import { Later, Press, Rise } from '@/components/motion';
import { Glow } from '@/components/Stage';
import { Button, Card, Divider, Empty, Field, Forward, Ghost, Icon, Notice, Row, SectionTitle, Sheet, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { date, number } from '@/lib/format';
import { tick } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { useReturn } from '@/lib/leads';
import { reportText, spanOf, todoWords } from '@/lib/report';
import { useSession, useWorkspaceFromLink } from '@/lib/session';
import { radius, useColors, useShadow, useTint, type Tint } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { change } from '@/web/analytics';
import { against, isEmptyReport, pace, perPound, pounds, readCost, REPORT_PERIODS, reportPath, roughly, todosOf, tooFew, type CompanyReport, type ReportDays, type Todo } from '@/web/company-report';
import { currencyLabel } from '@/web/crm';
import { formatList } from '@/web/format';
import { FEW_DEALS, FEW_LEADS, type SaleSource } from '@/web/shared';

/** How far the sheet climbs over the blue. */
const LAP = 30;
const TODO: Record<Todo, Tint> = { waiting: 'red', quiet: 'amber', returned: 'blue', cost: 'grey', unexplained: 'grey', unvalued: 'grey' };
const SOURCE: Record<SaleSource, { icon: string; tint: Tint }> = {
  chip: { icon: 'nfc', tint: 'blue' },
  qr: { icon: 'qr', tint: 'violet' },
  signature: { icon: 'mail', tint: 'red' },
  video: { icon: 'monitor', tint: 'grey' },
  link: { icon: 'link', tint: 'teal' },
  team: { icon: 'people', tint: 'amber' },
  integration: { icon: 'layers', tint: 'green' },
  import: { icon: 'upload', tint: 'grey' },
};
const MEMBERS = 5;

/** How the company does, in the order a manager asks: what it sold, what to do now, who answers, what sells, and why deals are lost (the website's CompanyView). */
export default function CompanyReportScreen() {
  const { org } = useLocalSearchParams<{ org?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const { t } = useTranslation('company');
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  const { workspace } = useSession();
  const [days, setDays] = useState<ReportDays>(30);
  const read = useApi<CompanyReport>(inWorkspace ? reportPath(days) : null);
  const [costing, setCosting] = useState(false);
  useReturn(() => read.refresh());
  const r = read.data;
  const lang = currentLang();
  const money = (v: number) => pounds(v, lang);
  const pct = r ? (against(r.now.value, r.before.value, r.before.won * 4) ? change(r.now.value, r.before.value) : null) : null;
  const empty = !!r && isEmptyReport(r);

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <LightBar />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: Math.max(bottom, 16) + 20 }} refreshControl={<RefreshControl refreshing={read.refreshing} onRefresh={read.reload} tintColor="#FFFFFF" progressViewOffset={top} colors={[c.accent]} />}>
        <View style={{ backgroundColor: c.brand, paddingTop: Math.max(top, 12) + 6, paddingHorizontal: 18, paddingBottom: LAP + 22, overflow: 'hidden' }}>
          <Glow color={c.brand} />
          <Row gap={10}>
            <GlassButton icon="back" flip label={t('translation:lead.back')} onPress={leave} testID="report-back" />
            <Text size="lg" weight="semibold" numberOfLines={1} accessibilityRole="header" style={{ flex: 1, color: '#FFFFFF', textAlign: 'center' }}>
              {t('title')}
            </Text>
            <View style={{ width: 46 }}>{r && !empty ? <GlassButton icon="share" label={t('translation:report.share')} onPress={() => void Share.share({ message: reportText(r, workspace?.org.name ?? '', t) }).catch(() => undefined)} testID="report-share" /> : null}</View>
          </Row>
          <Row gap={0} style={{ marginTop: 14, height: 44, borderRadius: 22, padding: 4, backgroundColor: 'rgba(255, 255, 255, 0.16)' }}>
            {REPORT_PERIODS.map((d) => {
              const on = d === days;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  testID={`report-${d}`}
                  onPress={() => {
                    tick();
                    setDays(d);
                  }}
                  hitSlop={{ top: 6, bottom: 6 }}
                  style={{ flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#FFFFFF' : 'transparent' }}
                >
                  <Text weight={on ? 'semibold' : 'medium'} style={{ fontSize: 14, lineHeight: 21, color: on ? '#0B0F19' : '#FFFFFF' }}>
                    {t(`days.${d}`)}
                  </Text>
                </Pressable>
              );
            })}
          </Row>
          <Text style={{ color: '#FFFFFF', opacity: 0.92, marginTop: 20 }}>{t('tiles.value')}</Text>
          <Row gap={12} align="center" style={{ flexWrap: 'wrap' }}>
            <Text weight="bold" allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: '#FFFFFF', fontSize: 40, lineHeight: 58, flexShrink: 1 }} testID="report-value">
              {r ? money(r.now.value) : '–'}
            </Text>
            {pct !== null ? (
              <Row gap={4} style={{ height: 28, borderRadius: 14, paddingHorizontal: 11, backgroundColor: 'rgba(255, 255, 255, 0.2)' }}>
                {Math.round(pct) !== 0 && <Icon name={pct > 0 ? 'trend' : 'drop'} size={15} color="#FFFFFF" />}
                <Text size="sm" weight="semibold" accessibilityLabel={t('tiles.against', { pct: `${Math.round(pct)}%`, period: t(`before.${days}`) })} style={{ color: '#FFFFFF' }}>
                  {`${number(Math.min(999, Math.abs(Math.round(pct))))}%`}
                </Text>
              </Row>
            ) : null}
          </Row>
          <Text style={{ color: '#FFFFFF', opacity: 0.92 }}>{r ? `${lang === 'ar' ? t('count.deals', { count: r.now.won }) : number(r.now.won)} ${t('tiles.ended', { count: r.now.won + r.now.lost })}` : ' '}</Text>
        </View>

        <View style={{ marginTop: -LAP, borderTopStartRadius: LAP, borderTopEndRadius: LAP, backgroundColor: c.page, paddingHorizontal: 16, paddingTop: 18, gap: 20 }}>
          {read.error && !r ? <Notice tone="danger">{read.error}</Notice> : null}
          {!r ? (
            read.error ? null : (
              <>
                <Ghost height={250} />
                <Ghost height={120} />
              </>
            )
          ) : empty ? (
            <Card>
              <Empty icon="bars-up" title={t('empty.title')} body={t('empty.body')} action={<Button label={t('empty.add')} icon="plus" onPress={() => router.push('/lead/new')} style={{ marginTop: 8 }} />} />
            </Card>
          ) : (
            <Body r={r} days={days} onCost={() => setCosting(true)} />
          )}
        </View>
      </ScrollView>
      {r?.occasion ? (
        <CostSheet
          open={costing}
          occasion={r.occasion}
          onClose={() => setCosting(false)}
          onSaved={() => {
            setCosting(false);
            void read.refresh();
          }}
        />
      ) : null}
    </View>
  );
}

function Part({ title, sub, children, testID }: { title: string; sub?: string; children: ReactNode; testID?: string }) {
  return (
    <View style={{ gap: 10 }} testID={testID}>
      <View>
        <SectionTitle>{title}</SectionTitle>
        {sub ? (
          <Text size="sm" tone="muted" style={{ paddingHorizontal: 4 }}>
            {sub}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Bar({ share, color }: { share: number; color?: string }) {
  const c = useColors();
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.canvas, overflow: 'hidden', marginTop: 7 }}>
      <View style={{ width: `${share > 0 ? Math.max(2, Math.round(share * 100)) : 0}%`, height: '100%', borderRadius: 3, backgroundColor: color ?? c.accent }} />
    </View>
  );
}

function Body({ r, days, onCost }: { r: CompanyReport; days: ReportDays; onCost: () => void }) {
  const { t } = useTranslation('company');
  const c = useColors();
  const tint = useTint();
  const lang = currentLang();
  const comma = lang === 'ar' ? '، ' : ', ';
  const money = (v: number) => pounds(v, lang);
  const [everyone, setEveryone] = useState(false);
  const todos = todosOf(r);
  const period = t(`before.${days}`);
  const open = (k: Todo) => (k === 'cost' ? onCost() : router.push({ pathname: '/stats/people', params: { key: k } }));

  const grew = against(r.now.leads, r.before.leads);
  const late = pace(r.now.replyHours, r.before.replyHours);
  const few = tooFew(r);
  const bySale = r.sources.some((s) => s.value > 0);
  const widest = Math.max(1, ...r.sources.map((s) => (bySale ? s.value : s.leads)));
  const members = everyone ? r.members : r.members.slice(0, MEMBERS);
  const slow = r.lost.find((x) => x.reason === 'SLOW')?.count ?? 0;
  const mostLost = Math.max(1, ...r.lost.map((x) => x.count));
  const o = r.occasion;
  const back = o ? perPound(o.won.value, o.cost) : null;
  const day = (k: string, year: boolean) => date(`${k}T12:00:00Z`, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
  const f = r.forecast;

  return (
    <>
      <Rise>
        <Part title={t('todo.title', { count: todos.length })} testID="report-todo">
          <Card padded={!todos.length}>
            {todos.length === 0 ? <Text tone="muted">{t('todo.none')}</Text> : null}
            {todos.map((k, i) => {
              const w = todoWords(r, k, t);
              const mark = tint(TODO[k]);
              return (
                <View key={k}>
                  {i > 0 && <Divider />}
                  <Press onPress={() => open(k)} testID={`report-${k}`} accessibilityLabel={`${w.n === null ? '' : `${number(w.n)} `}${w.line}. ${w.sub}`} style={{ paddingVertical: 13 }}>
                    <Row gap={13}>
                      <View style={{ minWidth: 48, height: 48, paddingHorizontal: 8, borderRadius: 16, backgroundColor: mark.soft, alignItems: 'center', justifyContent: 'center' }}>
                        <Text weight="bold" allowFontScaling={false} style={{ color: mark.ink, fontSize: 20, lineHeight: 30 }}>
                          {w.n === null ? (lang === 'ar' ? '؟' : '?') : number(w.n)}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text weight="semibold">{w.line}</Text>
                        <Text size="sm" tone="muted">
                          {w.sub}
                        </Text>
                      </View>
                      <Forward color={c.faint} />
                    </Row>
                  </Press>
                </View>
              );
            })}
          </Card>
        </Part>
      </Rise>

      <Row gap={11} align="stretch">
        <Tile label={t('tiles.leads')} value={number(r.now.leads)} under={[grew ? t('tiles.against', { pct: grew, period }) : r.before.leads ? t('tiles.was', { period, value: number(r.before.leads) }) : '', r.imported ? t('tiles.imported', { count: r.imported }) : ''].filter(Boolean).join('\n')} testID="report-leads" />
        <Tile
          label={t('tiles.reply')}
          value={!r.now.timed ? '—' : r.now.replyHours === null ? t('tiles.noReply') : spanOf(r.now.replyHours, t)}
          under={!r.now.timed ? t('tiles.noneYet') : r.now.replyHours === null ? t('tiles.noReplySub') : r.before.replyHours !== null ? t('tiles.was', { period, value: spanOf(r.before.replyHours, t) }) : t('tiles.half')}
          tone={r.now.timed && (r.now.replyHours === null || late === 'slower') ? 'danger' : late === 'faster' ? 'success' : 'muted'}
          testID="report-reply"
        />
      </Row>

      <Later>
        <Part title={t('members.title')} sub={r.members.length ? t('members.sub') : undefined} testID="report-members">
          <Card padded={!r.members.length}>
            {r.members.length === 0 ? <Text tone="muted">{t('members.empty')}</Text> : null}
            {members.map((m, i) => {
              const name = m.person ? m.person.name || m.person.email : t('members.nobody');
              return (
                <View key={m.person?.id ?? 'none'}>
                  {i > 0 && <Divider />}
                  <Press disabled={!m.waiting} onPress={m.waiting ? () => router.push({ pathname: '/stats/people', params: { key: 'waiting', member: m.person?.id ?? 'none', name } }) : undefined} style={{ paddingVertical: 11 }} accessibilityLabel={m.waiting ? t('members.open', { name }) : undefined}>
                    <Row gap={12}>
                      <Face name={name} photo={m.person?.avatarUrl} size={42} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text weight="medium" numberOfLines={1}>
                          {name}
                        </Text>
                        <Text size="sm" tone="muted">
                          {t('count.leads', { count: m.leads })}
                          {m.waiting ? (
                            <Text size="sm" weight="medium" style={{ color: m.waiting > 2 ? c.danger : c.warning }}>
                              {`${comma}${t('translation:report.waiting', { count: m.waiting })}`}
                            </Text>
                          ) : null}
                        </Text>
                      </View>
                      <Text weight="semibold" size={m.replyHours === null ? 'sm' : undefined} style={{ maxWidth: 110, textAlign: 'center', color: m.replyHours !== null ? c.ink : m.timed ? c.danger : c.muted }}>
                        {m.replyHours !== null ? spanOf(m.replyHours, t) : m.timed ? t('members.never') : m.leads ? t('members.young') : '—'}
                      </Text>
                    </Row>
                  </Press>
                </View>
              );
            })}
            {r.members.length > MEMBERS ? <Button kind="ghost" small label={t(everyone ? 'members.less' : 'members.all')} onPress={() => setEveryone((x) => !x)} /> : null}
          </Card>
        </Part>

        <Part title={t('sources.title')} sub={r.sources.length ? t('sources.sub') : undefined} testID="report-sources">
          <Card style={{ gap: 16 }}>
            {r.sources.length === 0 ? <Text tone="muted">{t('sources.empty')}</Text> : null}
            {r.sources.map((s) => {
              const mark = tint(SOURCE[s.source].tint);
              return (
                <Row key={s.source} gap={12}>
                  <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: mark.soft, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={SOURCE[s.source].icon} size={20} color={mark.ink} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Text weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {t(`sources.${s.source}`)}
                      </Text>
                      {s.value > 0 ? <Text weight="semibold">{money(s.value)}</Text> : null}
                    </Row>
                    <Text size="sm" tone="muted">
                      {[t('count.leads', { count: s.leads }), s.won ? t('count.deals', { count: s.won }) : ''].filter(Boolean).join(comma)}
                    </Text>
                    <Bar share={(bySale ? s.value : s.leads) / widest} />
                  </View>
                </Row>
              );
            })}
            {few.length ? (
              <Text size="sm" tone="muted">
                {few === 'all' ? t('sources.fewAll') : t('sources.few', { names: formatList(few.map((s) => t(`sources.${s}`)), lang), n: number(FEW_LEADS) })}
              </Text>
            ) : null}
          </Card>
        </Part>

        <Part title={t('occasion.title')} sub={o ? `${o.name}${comma}${o.startsOn === o.endsOn ? day(o.startsOn, true) : t('dashboard:occasions.range', { from: day(o.startsOn, false), to: day(o.endsOn, true) })}` : undefined} testID="report-occasion">
          {o ? (
            <Card style={{ gap: 12 }}>
              {back !== null ? (
                <Row gap={9} align="flex-end" style={{ flexWrap: 'wrap' }}>
                  <Text weight="bold" style={{ fontSize: 34, lineHeight: 48 }}>
                    {number(back)}
                  </Text>
                  <Text weight="medium" style={{ marginBottom: 8, flexShrink: 1 }}>
                    {t('occasion.ratio')}
                  </Text>
                </Row>
              ) : o.cost === null ? (
                <>
                  <Text tone="muted">{t('occasion.missing')}</Text>
                  <Button small label={t('occasion.add')} onPress={onCost} style={{ alignSelf: 'flex-start' }} testID="report-add-cost" />
                </>
              ) : null}
              {(
                [
                  o.cost !== null ? ['cost', money(o.cost)] : null,
                  ['leads', o.leads && o.cost ? t('occasion.per', { leads: t('count.leads', { count: o.leads }), cost: money(Math.round(o.cost / o.leads)) }) : t('count.leads', { count: o.leads })],
                  ['won', o.won.count ? t('occasion.from', { value: money(o.won.value), deals: t('count.deals', { count: o.won.count }) }) : t('occasion.nothing')],
                  ['open', o.open.count ? t('occasion.from', { value: money(o.open.value), deals: t('count.deals', { count: o.open.count }) }) : t('occasion.none')],
                ] as ([string, string] | null)[]
              ).map((x) =>
                x ? (
                  <Row key={x[0]} gap={12} align="flex-start">
                    <Text size="sm" tone="muted" style={{ width: 104 }}>
                      {t(`occasion.${x[0]}`)}
                    </Text>
                    <Text size="sm" weight="medium" style={{ flex: 1 }}>
                      {x[1]}
                    </Text>
                  </Row>
                ) : null,
              )}
              <Text size="sm" tone="muted">
                {t('occasion.note')}
              </Text>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                <Button small kind="soft" label={t('occasion.full')} onPress={() => router.push(`/crm/occasion/${o.id}`)} />
                {o.cost !== null ? <Button small kind="ghost" label={t('occasion.edit')} onPress={onCost} testID="report-edit-cost" /> : null}
              </Row>
            </Card>
          ) : (
            <Card style={{ gap: 12 }}>
              <Text tone="muted">{t('occasion.empty')}</Text>
              <Button small kind="soft" icon="plus" label={t('occasion.addOccasion')} onPress={() => router.push('/crm/occasions')} style={{ alignSelf: 'flex-start' }} />
            </Card>
          )}
        </Part>

        <Part title={t('lost.title')} sub={[t('lost.sub', { count: r.now.lost }), slow ? t('lost.slow', { count: slow }) : ''].filter(Boolean).join(' ')} testID="report-lost">
          <Card style={{ gap: 14 }}>
            {r.lost.length === 0 ? <Text tone="muted">{t('lost.empty')}</Text> : null}
            {r.lost.map((x) => (
              <View key={x.reason ?? 'none'}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text weight="medium" tone={x.reason ? undefined : 'muted'}>
                    {t(`lost.${x.reason ?? 'none'}`)}
                  </Text>
                  <Text weight="semibold">{number(x.count)}</Text>
                </Row>
                <Bar share={x.count / mostLost} color={x.reason === 'SLOW' ? c.danger : x.reason ? c.accent : c.lineStrong} />
              </View>
            ))}
            {r.todo.unexplained.count > 0 && r.lost.some((x) => !x.reason) ? <Button small kind="soft" label={t('ask.add')} onPress={() => open('unexplained')} style={{ alignSelf: 'flex-start' }} /> : null}
          </Card>
        </Part>

        <Part title={t('forecast.title')} testID="report-forecast">
          <Card style={{ gap: 6 }}>
            {f.expected ? (
              <Text weight="bold" style={{ fontSize: 25, lineHeight: 38 }}>
                {t('forecast.about', { value: money(roughly(f.expected)) })}
              </Text>
            ) : null}
            <Text tone="muted">
              {f.open.value === 0
                ? t('forecast.none')
                : f.expected === null
                  ? t('forecast.early', { n: number(FEW_DEALS), have: number(f.year.closed) })
                  : t('forecast.sub', { deals: t('count.deals', { count: f.open.count }), value: money(f.open.value), won: number(f.year.won), closed: number(f.year.closed) })}
            </Text>
            {f.expected !== null ? (
              <Text size="sm" tone="muted">
                {t('forecast.note')}
              </Text>
            ) : null}
            {f.open.unvalued ? <Button small kind="soft" label={t('forecast.unvalued', { count: f.open.unvalued })} onPress={() => open('unvalued')} style={{ alignSelf: 'flex-start', marginTop: 6 }} /> : null}
          </Card>
        </Part>
        <Text size="sm" tone="muted" style={{ paddingHorizontal: 4 }}>
          {t('translation:report.pdf')}
        </Text>
      </Later>
    </>
  );
}

function Tile({ label, value, under, tone = 'muted', testID }: { label: string; value: string; under: string; tone?: 'muted' | 'danger' | 'success'; testID?: string }) {
  const c = useColors();
  const shadow = useShadow();
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: c.surface, borderRadius: radius.lg, boxShadow: shadow, padding: 15 }}>
      <Text size="sm" tone="muted">
        {label}
      </Text>
      <Text weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 23, lineHeight: 36 }}>
        {value}
      </Text>
      {under ? (
        <Text size="xs" style={{ color: tone === 'danger' ? c.danger : tone === 'success' ? c.success : c.muted }}>
          {under}
        </Text>
      ) : null}
    </View>
  );
}

/** What an occasion cost, once: the report then says what each pound brought back. */
function CostSheet({ open, occasion, onClose, onSaved }: { open: boolean; occasion: NonNullable<CompanyReport['occasion']>; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation('company');
  // null: not touched yet, so it shows what is known.
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = typed ?? (occasion.cost ? number(occasion.cost) : '');
  const close = () => {
    setTyped(null);
    setError(null);
    onClose();
  };
  async function save() {
    const cost = readCost(text);
    if (cost === undefined) return setError(t('cost.bad'));
    setBusy(true);
    setError(null);
    try {
      await api(`/orgs/occasions/${occasion.id}`, { method: 'PATCH', json: { cost } });
      setTyped(null);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible={open} title={t('cost.title')} onClose={close} closeLabel={t('people.close')}>
      <Text tone="muted">{occasion.name}</Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Field label={`${t('cost.label')} (${currencyLabel(currentLang())})`} value={text} onChangeText={setTyped} keyboardType="number-pad" autoFocus testID="cost-field" />
      <Text size="sm" tone="muted">
        {t('cost.hint')}
      </Text>
      <Button label={t(busy ? 'cost.saving' : 'cost.save')} busy={busy} onPress={() => void save()} testID="cost-save" />
    </Sheet>
  );
}

import { useMemo } from 'react';
import { Image, RefreshControl, View } from 'react-native';
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StartCompany } from '@/components/team/StartCompany';
import { Face } from '@/components/Face';
import { Mark } from '@/components/Setting';
import { Glow } from '@/components/Stage';
import { toast } from '@/components/Toast';
import { Avatar, Badge, Button, Card, Divider, Ghost, ListItem, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import { number } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { useSession, useWorkspaceFromLink } from '@/lib/session';
import type { EditorOrg } from '@/lib/studio';
import { radius, useColors } from '@/lib/theme';
import { ground } from '@/lib/tint';
import { useApi } from '@/lib/use-api';
import { periodWindows } from '@/web/analytics';
import { formatList } from '@/web/format';
import { can, canChangeRoles, canOpen } from '@/web/permissions';
import { TEAM_LOCKS, teamLookOf } from '@/web/shared';

interface Person {
  id: string;
  name: string | null;
  email: string;
  avatarUrl?: string | null;
}
interface Member {
  id: string;
  status: string;
  user: Person;
}
interface Approval {
  id: string;
  title: string;
  status: string;
  requester: Person;
}
interface Result {
  user: Person;
  scans: number;
  leads: number;
  wonLeads: number;
}
interface Entry {
  key: string;
  icon: string;
  to: Href;
  show: boolean;
  /** How it stands now. */
  now?: string;
}
const DAYS = 30;
const web = (path: string, title: string): Href => ({ pathname: '/web', params: { path, title } });

/** The company or team in one place: who is in it, how it does, what waits for an answer, and every part of running it. */
export default function Company() {
  const { org: asked } = useLocalSearchParams<{ org?: string }>();
  const inWorkspace = useWorkspaceFromLink(asked);
  const { me } = useSession();
  if (!inWorkspace || !me) return null;
  return me.workspaceKind === 'PERSONAL' ? <StartCompany /> : <Hub />;
}

function Hub() {
  const { t } = useTranslation();
  const c = useColors();
  const { me, workspace, workspaces } = useSession();
  const seesPeople = can(me, 'people');
  const seesTeams = can(me, 'teams');
  const from = useMemo(() => `?from=${encodeURIComponent(periodWindows(DAYS).from.toISOString())}`, []);
  const org = useApi<EditorOrg>('/orgs/current');
  const members = useApi<Member[]>(seesPeople ? '/orgs/members' : null);
  const teams = useApi<{ id: string }[]>(seesTeams ? '/orgs/teams' : null);
  const cards = useApi<FullCard[]>('/cards');
  const results = useApi<Result[]>(can(me, 'analytics') ? `/analytics/members${from}` : null);
  const leads = useApi<{ total: number }>(can(me, 'leads') ? `/leads/summary${from}` : null);
  const approvals = useApi<Approval[]>(can(me, 'cards') ? '/orgs/approvals' : null);
  const all = [org, members, teams, cards, results, leads, approvals];

  const name = org.data?.name ?? workspace?.org.name ?? '';
  const branding = org.data?.branding ?? null;
  const logo = typeof branding?.logo === 'string' ? branding.logo : '';
  const color = ground(typeof branding?.accent === 'string' ? branding.accent : '', c.brand);
  const people = members.data ?? [];
  const active = people.filter((m) => m.status === 'ACTIVE');
  const invited = people.filter((m) => m.status === 'INVITED').length;
  const holders = new Set((cards.data ?? []).map((x) => x.ownerId));
  const without = seesPeople && cards.data ? active.filter((m) => !holders.has(m.user.id)).length : 0;
  const live = (cards.data ?? []).filter((x) => x.isPublished).length;
  const best = [...(results.data ?? [])].filter((r) => r.leads + r.scans > 0).sort((a, b) => b.leads - a.leads || b.scans - a.scans).slice(0, 3);
  const pending = (approvals.data ?? []).filter((a) => a.status === 'PENDING');
  const mine = (cards.data ?? []).find((x) => x.ownerId === me?.id) ?? cards.data?.[0];
  const kept = TEAM_LOCKS.filter((k) => teamLookOf(branding)?.locks[k]).map((k) => t(`cardEditor:look.team.${k}`));
  const runs = can(me, 'workspace', 'full');

  const figures = [
    seesPeople && members.data ? { key: 'people', value: active.length } : null,
    cards.data ? { key: 'cards', value: live } : null,
    leads.data ? { key: 'leads', value: leads.data.total } : null,
  ].filter((x) => !!x);

  const parts: { key: string; rows: Entry[] }[] = [
    {
      key: 'people',
      rows: [
        { key: 'members', icon: 'people', to: '/team', show: seesPeople, now: members.data ? [t('teams:summary.people', { count: people.length, value: number(people.length) }), invited ? t('teams:summary.invited', { count: invited, value: number(invited) }) : ''].filter(Boolean).join(' · ') : undefined },
        { key: 'teams', icon: 'building', to: { pathname: '/team', params: { view: 'teams' } }, show: seesTeams, now: teams.data ? t('teams:summary.teams', { count: teams.data.length, value: number(teams.data.length) }) : undefined },
        { key: 'roles', icon: 'shield', to: { pathname: '/team', params: { view: 'roles' } }, show: seesPeople },
        { key: 'activity', icon: 'clock', to: { pathname: '/team', params: { view: 'activity' } }, show: runs },
      ],
    },
    {
      key: 'work',
      rows: [
        { key: 'results', icon: 'bars-up', to: '/stats/team', show: can(me, 'analytics') },
        { key: 'chips', icon: 'nfc', to: '/chips', show: can(me, 'chips') },
        { key: 'integrations', icon: 'layers', to: web('/integrations', t('nav:items.integrations')), show: canOpen(me, '/integrations') },
      ],
    },
    {
      key: 'brand',
      rows: [
        { key: 'look', icon: 'palette', to: mine ? { pathname: '/card/edit/[id]', params: { id: mine.id, open: 'brand' } } : '/', show: runs && !!mine, now: kept.length ? t('teams:look.kept', { parts: formatList(kept, currentLang()) }) : t('company.rows.look.none') },
        { key: 'files', icon: 'image', to: '/company/files', show: can(me, 'workspace') },
      ],
    },
    {
      key: 'run',
      rows: [
        { key: 'settings', icon: 'settings', to: '/workspace', show: can(me, 'workspace') },
        { key: 'billing', icon: 'wallet', to: '/billing', show: canOpen(me, '/billing') },
        { key: 'sso', icon: 'lock', to: web('/workspace?section=sso', t('organizations:sections.sso')), show: canChangeRoles(me) },
      ],
    },
  ];

  async function answer(a: Approval, status: 'APPROVED' | 'REJECTED') {
    const before = approvals.data;
    approvals.setData((l) => l?.map((x) => (x.id === a.id ? { ...x, status } : x)) ?? null);
    try {
      await api(`/orgs/approvals/${a.id}/resolve`, { method: 'PATCH', json: { status } });
      toast(t(status === 'APPROVED' ? 'company.approved' : 'company.rejected'));
    } catch (e) {
      approvals.setData(before);
      toast((e as Error).message);
    }
  }

  return (
    <Screen edges={[]} contentStyle={{ gap: 18 }} refreshControl={<RefreshControl refreshing={org.refreshing} onRefresh={() => void Promise.all(all.map((x) => x.reload()))} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('company.title') }} />
      <View style={{ backgroundColor: color, borderRadius: radius.xl, overflow: 'hidden', padding: 20, gap: 20 }} testID="company-hub">
        <Glow color={color} />
        <Row gap={14}>
          {logo ? <Image source={{ uri: logo }} resizeMode="contain" style={{ width: 60, height: 60, borderRadius: 18, backgroundColor: '#FFFFFF' }} accessibilityIgnoresInvertColors /> : <Avatar name={name} size={60} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text weight="bold" numberOfLines={2} style={{ color: '#FFFFFF', fontSize: 22, lineHeight: 33 }}>
              {name}
            </Text>
            {me?.role ? (
              <Text size="sm" style={{ color: '#FFFFFF', opacity: 0.9 }}>
                {t('company.yourRole', { role: me.customRole?.name ?? t(`teams:roles.${me.role}.name`) })}
              </Text>
            ) : null}
          </View>
        </Row>
        {figures.length ? (
          <Row gap={0} align="flex-start">
            {figures.map((f) => (
              <View key={f.key} style={{ flex: 1 }} testID={`company-${f.key}`}>
                <Text weight="bold" style={{ color: '#FFFFFF', fontSize: 26, lineHeight: 38 }}>
                  {number(f.value)}
                </Text>
                <Text size="sm" style={{ color: '#FFFFFF', opacity: 0.9 }}>
                  {t(`company.figures.${f.key}`)}
                </Text>
              </View>
            ))}
          </Row>
        ) : null}
        {workspaces.length > 1 ? <Button small kind="glass" icon="swap" label={t('company.switch')} onPress={() => router.push('/workspaces')} testID="company-switch" /> : null}
      </View>

      {org.error && !org.data ? <Notice tone="danger">{org.error}</Notice> : null}
      {can(me, 'people', 'full') ? <Button label={t('teams:invite.button')} icon="user-plus" onPress={() => router.push({ pathname: '/team', params: { invite: '1' } })} testID="company-invite" /> : null}

      {pending.length || without ? (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('company.waiting')}</SectionTitle>
          <Card style={{ gap: 14 }}>
            {pending.map((a) => (
              <View key={a.id} style={{ gap: 10 }} testID="company-approval">
                <View>
                  <Text weight="semibold">{a.title}</Text>
                  <Text size="sm" tone="muted">
                    {t('dashboard:attention.requestedBy', { name: a.requester.name || a.requester.email })}
                  </Text>
                </View>
                {can(me, 'cards', 'full') ? (
                  <Row gap={10}>
                    <Button small label={t('dashboard:attention.approve')} onPress={() => void answer(a, 'APPROVED')} style={{ flex: 1 }} testID="approval-yes" />
                    <Button small kind="secondary" label={t('dashboard:attention.reject')} onPress={() => void answer(a, 'REJECTED')} style={{ flex: 1 }} testID="approval-no" />
                  </Row>
                ) : null}
              </View>
            ))}
            {without ? <ListItem title={t('company.without', { count: without, value: number(without) })} subtitle={t('company.withoutHint')} leading={<Mark icon="id-card" />} onPress={() => router.push({ pathname: '/team', params: { only: 'nocard' } })} testID="company-without" /> : null}
          </Card>
        </View>
      ) : null}

      {best.length ? (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('company.best')}</SectionTitle>
          <Card padded={false}>
            {best.map((r, i) => (
              <View key={r.user.id}>
                {i > 0 && <Divider />}
                <ListItem title={r.user.name || r.user.email} subtitle={t('company.did', { scans: number(r.scans) })} leading={<Face name={r.user.name || r.user.email} photo={r.user.avatarUrl} size={42} />} trailing={<Badge label={t('teams:teams.leads', { count: r.leads, value: number(r.leads) })} tone={i === 0 ? 'success' : 'neutral'} />} onPress={() => router.push('/stats/team')} />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {!org.data && !org.error ? <Ghost height={240} /> : null}
      {parts.map((p) => {
        const rows = p.rows.filter((r) => r.show);
        return rows.length ? (
          <View key={p.key} style={{ gap: 10 }}>
            <SectionTitle>{t(`company.parts.${p.key}`)}</SectionTitle>
            <Card padded={false}>
              {rows.map((r, i) => (
                <View key={r.key}>
                  {i > 0 && <Divider />}
                  <ListItem testID={`company-to-${r.key}`} title={t(`company.rows.${r.key}.title`)} subtitle={r.now ?? t(`company.rows.${r.key}.body`)} leading={<Mark icon={r.icon} />} onPress={() => router.push(r.to)} />
                </View>
              ))}
            </Card>
          </View>
        ) : null;
      })}
    </Screen>
  );
}

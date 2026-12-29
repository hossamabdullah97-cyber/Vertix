import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Face } from '@/components/Face';
import { Press } from '@/components/motion';
import { Choice, Quiet } from '@/components/studio/parts';
import { Mark } from '@/components/Setting';
import { ImportPeople } from '@/components/team/ImportPeople';
import { Roles } from '@/components/team/Roles';
import { VerifyEmail } from '@/components/VerifyEmail';
import { toast } from '@/components/Toast';
import { Badge, Button, Card, Divider, Empty, Field, Ghost, ListItem, Notice, Row, Screen, SearchField, SectionTitle, Segmented, Sheet, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { ltr, type FullCard } from '@/lib/card-editor';
import { cardName } from '@/lib/cards';
import { date, number, relative, time } from '@/lib/format';
import { sure } from '@/lib/say';
import { useSession, useWorkspaceFromLink, type Role } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { periodWindows } from '@/web/analytics';
import { can, canChangeRoles } from '@/web/permissions';
import type { Member as Person } from './crm/goals';

interface Member extends Person {
  role: Role;
  teamId?: string | null;
  team?: { id: string; name: string } | null;
  customRole?: { id: string; name: string } | null;
  createdAt?: string;
}
interface Team {
  id: string;
  name: string;
  managerId: string | null;
  departmentId: string | null;
  manager: Person['user'] | null;
  department: { id: string; name: string } | null;
  memberships: { id: string; user: Person['user'] }[];
  _count: { memberships: number };
  views?: number;
  leads?: number;
  completedTasks?: number;
  totalTasks?: number;
}
interface Department {
  id: string;
  name: string;
  managerId?: string | null;
  manager?: Person['user'] | null;
}
interface Audit {
  id: string;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: { name: string | null; email: string } | null;
}
type View4 = 'members' | 'teams' | 'roles' | 'activity';
const VIEWS: View4[] = ['members', 'teams', 'roles', 'activity'];
const ROLES: Role[] = ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE'];
const nameOf = (u: { name: string | null; email: string }) => u.name?.trim() || u.email;

/** The people of the workspace, the teams they are in, what each role may do, and what was changed by whom. */
export default function TeamScreen() {
  const { org } = useLocalSearchParams<{ org?: string }>();
  return useWorkspaceFromLink(org) ? <Team /> : null;
}

function Team() {
  const { t } = useTranslation('teams');
  const c = useColors();
  const { me } = useSession();
  const params = useLocalSearchParams<{ view?: View4; invite?: string; only?: string; member?: string; team?: string }>();
  const people = can(me, 'people');
  const [view, setView] = useState<View4>(params.view && VIEWS.includes(params.view) ? params.view : params.team ? 'teams' : people ? 'members' : 'teams');
  const members = useApi<Member[]>(people ? '/orgs/members' : null);
  const teams = useApi<Team[]>(can(me, 'teams') ? '/orgs/teams' : null);
  const departments = useApi<Department[]>(can(me, 'teams') ? '/orgs/departments' : null);
  const cards = useApi<FullCard[]>('/cards');
  const tags = useApi<{ assignedUserId?: string | null }[]>(can(me, 'chips') ? '/nfc/tags' : null);
  const [q, setQ] = useState('');
  const [role, setRole] = useState<Role | ''>('');
  const [inTeam, setInTeam] = useState('');
  const [bare, setBare] = useState(params.only === 'nocard');
  const [open, setOpen] = useState<string | null>(params.member ?? null);
  const [inviting, setInviting] = useState(params.invite === '1');
  const [importing, setImporting] = useState(false);
  const [team, setTeam] = useState<string | 'new' | null>(params.team ?? null);
  const reload = () => Promise.all([members.refresh(), teams.refresh(), departments.refresh()]);

  if (me?.workspaceKind === 'PERSONAL')
    return (
      <Screen edges={[]}>
        <Stack.Screen options={{ title: t('title') }} />
        <Empty icon="people" title={t('personal.title')} body={t('personal.body')} action={me.role === 'OWNER' ? <Button label={t('personal.convert')} onPress={() => router.push('/workspace')} style={{ marginTop: 8 }} /> : undefined} />
      </Screen>
    );

  const everyone = members.data ?? [];
  const holders = new Set((cards.data ?? []).map((x) => x.ownerId));
  const noCard = (m: Member) => !!cards.data && !holders.has(m.user.id);
  const teamOf = (m: Member) => m.teamId ?? m.team?.id ?? '';
  const filtered = !!(q.trim() || role || inTeam || bare);
  const list = everyone.filter((m) => (!role || m.role === role) && (!inTeam || (inTeam === 'none' ? !teamOf(m) : teamOf(m) === inTeam)) && (!bare || (m.status === 'ACTIVE' && noCard(m))) && `${m.user.name ?? ''} ${m.user.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const active = everyone.filter((m) => m.status === 'ACTIVE').length;
  const invited = everyone.filter((m) => m.status === 'INVITED').length;
  const views = VIEWS.filter((v) => (v === 'activity' ? can(me, 'workspace', 'full') : v === 'teams' ? can(me, 'teams') : people));
  return (
    <Screen edges={[]} contentStyle={{ gap: 12 }} refreshControl={<RefreshControl refreshing={members.refreshing} onRefresh={() => void reload()} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('title') }} />
      {views.length > 1 && <Segmented<View4> value={view} onChange={setView} options={views.map((v) => ({ value: v, label: t(`views.${v}`) }))} />}
      {members.error && !members.data && view === 'members' ? <Notice tone="danger">{members.error}</Notice> : null}
      {view === 'members' ? (
        <>
          {everyone.length > 0 ? (
            <Text size="sm" tone="muted" testID="team-summary">
              {[t('summary.people', { count: everyone.length, value: number(everyone.length) }), t('summary.active', { count: active, value: number(active) }), invited ? t('summary.invited', { count: invited, value: number(invited) }) : ''].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
          {can(me, 'people', 'full') && (
            <Row gap={10}>
              <Button small label={t('invite.button')} icon="user-plus" onPress={() => setInviting(true)} testID="team-invite" />
              <Button small label={t('translation:company.importShort')} icon="upload" kind="secondary" onPress={() => setImporting(true)} testID="team-import" />
            </Row>
          )}
          {everyone.length > 3 || filtered ? (
            <>
              <SearchField value={q} onChange={setQ} label={t('filters.search')} />
              <Row gap={10} align="flex-end">
                <View style={{ flex: 1 }}>
                  <Choice label={t('filters.role')} value={role} onChange={setRole} options={[{ value: '' as const, label: t('filters.allRoles') }, ...ROLES.map((r) => ({ value: r, label: t(`roles.${r}.name`) }))]} testID="team-by-role" />
                </View>
                {teams.data?.length ? (
                  <View style={{ flex: 1 }}>
                    <Choice label={t('filters.team')} value={inTeam} onChange={setInTeam} options={[{ value: '', label: t('filters.allTeams') }, ...teams.data.map((x) => ({ value: x.id, label: x.name })), { value: 'none', label: t('filters.noTeam') }]} testID="team-by-team" />
                  </View>
                ) : null}
              </Row>
            </>
          ) : null}
          {filtered ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <Text size="sm" tone="muted">
                {[bare ? t('row.noCard') : '', t('filters.results', { count: list.length })].filter(Boolean).join(' · ')}
              </Text>
              <Quiet label={t('filters.clear')} onPress={() => (setQ(''), setRole(''), setInTeam(''), setBare(false))} testID="team-clear" />
            </Row>
          ) : null}
          {members.loading && !members.data ? [0, 1, 2, 3].map((i) => <Ghost key={i} height={76} />) : null}
          {list.length > 0 && (
            <Card padded={false}>
              {list.map((m) => (
                <ListItem
                  key={m.id}
                  testID="member-row"
                  title={[nameOf(m.user), m.user.id === me?.id ? t('table.you') : ''].filter(Boolean).join(' ')}
                  subtitle={[m.customRole?.name ?? t(`roles.${m.role}.name`), m.team?.name, m.status === 'ACTIVE' && noCard(m) ? t('row.noCard') : ''].filter(Boolean).join(' · ')}
                  leading={<Face name={nameOf(m.user)} photo={m.user.avatarUrl} size={46} />}
                  trailing={m.status !== 'ACTIVE' ? <Badge label={t(`status.${m.status}`)} tone={m.status === 'SUSPENDED' ? 'danger' : 'warning'} /> : undefined}
                  onPress={() => setOpen(m.id)}
                />
              ))}
            </Card>
          )}
          {members.data && !list.length ? <Empty icon="people" title={t('empty.noMatch')} /> : null}
          {members.data?.length === 1 ? (
            <Text tone="muted" style={{ textAlign: 'center' }}>
              {t('empty.alone')}
            </Text>
          ) : null}
        </>
      ) : view === 'teams' ? (
        <Teams loading={!teams.data && teams.loading} teams={teams.data ?? []} departments={departments.data ?? []} members={everyone.filter((m) => m.status === 'ACTIVE')} manage={can(me, 'teams', 'full')} onOpen={setTeam} onChange={reload} />
      ) : view === 'roles' ? (
        <Roles members={everyone} onChange={reload} />
      ) : (
        <Activity />
      )}
      <MemberSheet member={everyone.find((m) => m.id === open) ?? null} teams={teams.data ?? []} cards={cards.data ?? []} chips={tags.data ? (id) => tags.data!.filter((x) => x.assignedUserId === id).length : null} onChange={reload} onClose={() => setOpen(null)} />
      <ImportPeople open={importing} onClose={() => setImporting(false)} onDone={() => Promise.all([reload(), cards.refresh()])} />
      <Invite open={inviting} teams={teams.data ?? []} onDone={reload} onClose={() => setInviting(false)} />
      <TeamSheet at={team} teams={teams.data ?? []} departments={departments.data ?? []} members={(members.data ?? []).filter((m) => m.status === 'ACTIVE')} manage={can(me, 'teams', 'full')} onOpen={setTeam} onMember={people ? (id) => (setTeam(null), setOpen(id)) : null} onChange={reload} onClose={() => setTeam(null)} />
    </Screen>
  );
}

/** The roles as choices, each with what it can do. */
function RolePick({ value, onChange, owner, disabled }: { value: Role; onChange: (r: Role) => void; owner: boolean; disabled?: boolean }) {
  const { t } = useTranslation('teams');
  const c = useColors();
  return (
    <Card padded={false}>
      {ROLES.filter((r) => r !== 'OWNER' || owner || value === 'OWNER').map((r, i) => (
        <View key={r}>
          {i > 0 && <Divider />}
          <ListItem title={t(`roles.${r}.name`)} subtitle={t(`roles.${r}.summary`)} subtitleLines={3} trailing={<View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: value === r ? 7 : 1.5, borderColor: value === r ? c.accent : c.lineStrong }} />} onPress={disabled || value === r ? undefined : () => onChange(r)} testID={`role-${r}`} />
        </View>
      ))}
    </Card>
  );
}

function MemberSheet({ member: m, teams, cards, chips, onChange, onClose }: { member: Member | null; teams: Team[]; cards: FullCard[]; /** How many chips someone holds; null for who may not see. */ chips: ((userId: string) => number) | null; onChange: () => Promise<unknown>; onClose: () => void }) {
  const { t } = useTranslation('teams');
  const { me } = useSession();
  const roles = useApi<{ id: string; name: string }[]>(m && can(me, 'people') ? '/orgs/roles' : null);
  const [from] = useState(() => encodeURIComponent(periodWindows(30).from.toISOString()));
  const results = useApi<{ user: { id: string }; scans: number; leads: number; wonLeads: number }[]>(m && can(me, 'analytics') ? `/analytics/members?from=${from}` : null);
  const [error, setError] = useState<string | null>(null);
  if (!m) return null;
  const self = m.user.id === me?.id;
  const editable = canChangeRoles(me) && !self && (m.role !== 'OWNER' || me?.role === 'OWNER');
  const mine = cards.filter((x) => x.ownerId === m.user.id);
  const did = results.data?.find((x) => x.user.id === m.user.id);
  const run = async (work: () => Promise<unknown>, done: string) => {
    setError(null);
    try {
      await work();
      toast(done);
      await onChange();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };
  const patch = (json: Record<string, unknown>, done: string) => run(() => api(`/orgs/members/${m.id}`, { method: 'PATCH', json }), done);
  /** The same invitation, sent once more. */
  const again = async () => {
    setError(null);
    try {
      const r = await api<{ emailSent: boolean }>('/orgs/members/invite', { method: 'POST', json: { email: m.user.email, role: m.role } });
      if (r.emailSent) toast(t('invite.sent', { email: m.user.email }));
      else setError(t('invite.emailFailed', { email: m.user.email }));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Sheet visible title={nameOf(m.user)} onClose={onClose} closeLabel={t('actions.close')}>
      <Row gap={14}>
        <Face name={nameOf(m.user)} photo={m.user.avatarUrl} size={58} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1}>{m.user.email}</Text>
          <Text size="sm" tone="muted">
            {[t(`status.${m.status}`), m.createdAt && t(m.status === 'INVITED' ? 'details.invited' : 'details.joined', { when: relative(m.createdAt) })].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Row>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {m.status === 'INVITED' ? <Notice>{t('details.invitedNote')}</Notice> : m.status === 'SUSPENDED' ? <Notice tone="warning">{t('details.suspendedNote')}</Notice> : null}
      {m.status === 'INVITED' && can(me, 'people', 'full') ? (
        <Button label={t('translation:company.resend')} icon="send" kind="secondary" onPress={() => void again()} testID="member-resend" />
      ) : null}
      {did && m.status !== 'INVITED' ? (
        <>
          <SectionTitle>{t('translation:company.thisMonth')}</SectionTitle>
          <Row gap={10}>
            {([['analytics:metrics.LEADS', did.leads], ['analytics:metrics.NFC_SCAN', did.scans], ['analytics:team.won', did.wonLeads]] as const).map(([k, v]) => (
              <Card key={k} style={{ flex: 1, paddingVertical: 13 }}>
                <Text size="xl" weight="bold">
                  {number(v)}
                </Text>
                <Text size="sm" tone="muted" numberOfLines={1}>
                  {t(k)}
                </Text>
              </Card>
            ))}
          </Row>
        </>
      ) : null}
      <SectionTitle>{t('details.cards')}</SectionTitle>
      <Card padded={mine.length === 0}>
        {mine.length ? (
          mine.map((x, i) => (
            <View key={x.id}>
              {i > 0 && <Divider />}
              <ListItem title={cardName(x)} subtitle={t(x.isPublished ? 'details.live' : 'details.draft')} leading={<Mark icon="id-card" />} onPress={() => (onClose(), router.push(`/card/${x.id}`))} />
            </View>
          ))
        ) : (
          <Text tone="muted">{t('details.noCards')}</Text>
        )}
      </Card>
      {chips ? (
        <Card padded={false}>
          <ListItem title={t('details.chips')} leading={<Mark icon="nfc" />} trailing={<Badge label={number(chips(m.user.id))} />} onPress={() => (onClose(), router.push('/chips'))} />
        </Card>
      ) : null}
      <SectionTitle>{t('details.role')}</SectionTitle>
      {self ? <Text tone="muted">{t('details.selfNote')}</Text> : null}
      <RolePick value={m.role} owner={me?.role === 'OWNER'} disabled={!editable} onChange={(role) => void patch({ role }, t('toasts.roleUpdated'))} />
      {editable && m.role !== 'OWNER' && (roles.data?.length || m.customRole) ? <Choice label={t('customRoles.assign', { defaultValue: t('views.roles') })} value={m.customRole?.id ?? ''} options={[{ value: '', label: t('customRoles.assignNone') }, ...(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))]} onChange={(id) => void run(() => api('/orgs/roles/assign', { method: 'PUT', json: { membershipId: m.id, customRoleId: id || null } }), t('toasts.roleUpdated'))} /> : null}
      {teams.length > 0 && editable ? <Choice label={t('details.team')} value={m.teamId ?? m.team?.id ?? ''} options={[{ value: '', label: t('details.noTeam') }, ...teams.map((x) => ({ value: x.id, label: x.name }))]} onChange={(id) => void patch({ teamId: id || null }, t('toasts.teamUpdated'))} /> : null}
      {editable && m.role !== 'OWNER' ? <Button label={t(m.status === 'SUSPENDED' ? 'actions.reactivate' : 'actions.suspend')} icon={m.status === 'SUSPENDED' ? 'check' : 'lock'} kind="secondary" onPress={() => void patch({ status: m.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED' }, t(m.status === 'SUSPENDED' ? 'toasts.reactivated' : 'toasts.suspended'))} testID="member-suspend" /> : null}
      {can(me, 'people', 'full') && !self && (m.role !== 'OWNER' || me?.role === 'OWNER') ? (
        <Button label={t('actions.remove')} icon="trash" kind="danger" onPress={() => void sure(t('remove.title', { name: nameOf(m.user) }), t('actions.remove'), t('remove.body')).then((yes) => void (yes && run(() => api(`/orgs/members/${m.id}`, { method: 'DELETE' }), t('toasts.removed')).then((ok) => ok && onClose())))} testID="member-remove" />
      ) : null}
    </Sheet>
  );
}

function Invite({ open, teams, onDone, onClose }: { open: boolean; teams: Team[]; onDone: () => Promise<unknown>; onClose: () => void }) {
  const { t } = useTranslation('teams');
  const { me } = useSession();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('EMPLOYEE');
  const [teamId, setTeamId] = useState('');
  const [busy, setBusy] = useState(false);
  const plan = useApi<{ limits: { members: number | null }; usage: { members: number } }>(open ? '/billing/subscription' : null);
  const full = !!plan.data && plan.data.limits.members !== null && plan.data.usage.members >= plan.data.limits.members;
  const [said, setSaid] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  const good = /^\S+@\S+\.\S+$/.test(email.trim());
  async function send() {
    setBusy(true);
    setSaid(null);
    try {
      const r = await api<{ emailSent: boolean }>('/orgs/members/invite', { method: 'POST', json: { email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}), role, ...(teamId ? { teamId } : {}) } });
      setSaid(r.emailSent ? { tone: 'success', text: t('invite.sent', { email: email.trim() }) } : { tone: 'warning', text: t('invite.emailFailed', { email: email.trim() }) });
      setEmail('');
      setName('');
      await onDone();
    } catch (e) {
      setSaid({ tone: 'danger', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible={open} title={t('invite.title')} onClose={() => (setSaid(null), onClose())} closeLabel={t('actions.close')}>
      <Text tone="muted">{t('invite.subtitle')}</Text>
      <VerifyEmail />
      {full ? (
        <>
          <Notice tone="warning">{t('translation:company.full', { value: number(plan.data!.limits.members!) })}</Notice>
          {can(me, 'billing', 'full') ? <Button label={t('import.upgrade')} kind="secondary" onPress={() => (onClose(), router.push('/billing'))} /> : null}
        </>
      ) : null}
      {said ? <Notice tone={said.tone}>{said.text}</Notice> : null}
      <Field label={t('invite.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="off" testID="invite-email" />
      <Field label={t('invite.name')} value={name} onChangeText={setName} placeholder={t('invite.optional')} />
      <RolePick value={role} owner={me?.role === 'OWNER'} onChange={setRole} />
      {teams.length > 0 && <Choice label={t('details.team')} value={teamId} onChange={setTeamId} options={[{ value: '', label: t('details.noTeam') }, ...teams.map((x) => ({ value: x.id, label: x.name }))]} />}
      <Button label={t('invite.send')} icon="send" busy={busy} disabled={!good || full} onPress={() => void send()} testID="invite-send" />
    </Sheet>
  );
}

function Teams({ loading, teams, departments, members, manage, onOpen, onChange }: { loading: boolean; teams: Team[]; departments: Department[]; members: Member[]; manage: boolean; onOpen: (id: string) => void; onChange: () => Promise<unknown> }) {
  const { t } = useTranslation('teams');
  const [draft, setDraft] = useState<{ id?: string; name: string; managerId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groups = useMemo(() => {
    const known = new Set(departments.map((d) => d.id));
    const loose = teams.filter((x) => !x.departmentId || !known.has(x.departmentId));
    return [...departments.map((d) => ({ dept: d as Department | null, list: teams.filter((x) => x.departmentId === d.id) })), ...(loose.length ? [{ dept: null, list: loose }] : [])];
  }, [teams, departments]);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setDraft(null);
      await onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {manage && (
        <Row gap={10}>
          <Button small label={t('teams.newTeam')} icon="plus" onPress={() => onOpen('new')} testID="team-new" />
          <Button small label={t('teams.newDepartment')} icon="plus" kind="secondary" onPress={() => setDraft({ name: '', managerId: '' })} testID="department-new" />
        </Row>
      )}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {loading ? <Ghost height={200} /> : null}
      {!loading && !groups.length ? <Empty icon="people" title={t('teams.emptyTitle')} body={t('teams.emptyBody')} /> : null}
      {groups.map(({ dept, list }) => (
        <View key={dept?.id ?? 'none'} style={{ gap: 8, marginTop: 6 }}>
          <SectionTitle action={dept && manage ? <Quiet label={t('teams.editDepartment')} onPress={() => setDraft({ id: dept.id, name: dept.name, managerId: dept.managerId ?? '' })} /> : undefined}>{dept ? dept.name : departments.length ? t('teams.noDepartment') : t('teams.allTeams')}</SectionTitle>
          {dept?.manager ? (
            <Text size="sm" tone="muted">
              {t('teams.ledBy', { name: nameOf(dept.manager) })}
            </Text>
          ) : null}
          {list.length ? (
            list.map((x) => (
              <Press key={x.id} onPress={() => onOpen(x.id)} testID="team-row">
                <Card>
                  <Row gap={13}>
                    <Mark icon="people" />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text weight="semibold" numberOfLines={1}>
                        {x.name}
                      </Text>
                      <Text size="sm" tone="muted" numberOfLines={1}>
                        {[x.manager ? t('teams.ledBy', { name: nameOf(x.manager) }) : t('teams.noLead'), t('teams.people', { count: x._count.memberships, value: number(x._count.memberships) }), t('teams.leads', { count: x.leads ?? 0, value: number(x.leads ?? 0) })].join(' · ')}
                      </Text>
                    </View>
                  </Row>
                </Card>
              </Press>
            ))
          ) : (
            <Text tone="muted">{t('teams.deptEmpty')}</Text>
          )}
        </View>
      ))}
      <Sheet visible={!!draft} title={t(draft?.id ? 'teams.editDepartment' : 'teams.newDepartment')} onClose={() => setDraft(null)} closeLabel={t('actions.close')}>
        <Text tone="muted">{t('teams.departmentHint')}</Text>
        <Field label={t('teams.name')} value={draft?.name ?? ''} onChangeText={(name) => setDraft((d) => d && { ...d, name })} placeholder={t('teams.deptPlaceholder')} testID="department-name" />
        {members.length ? <Choice label={t('teams.lead')} value={draft?.managerId ?? ''} options={[{ value: '', label: t('teams.noLead') }, ...members.map((m) => ({ value: m.user.id, label: nameOf(m.user) }))]} onChange={(managerId) => setDraft((d) => d && { ...d, managerId })} search={members.length > 8} testID="department-lead" /> : null}
        <Button label={t(draft?.id ? 'actions.save' : 'teams.createDepartment')} busy={busy} disabled={!draft?.name.trim()} onPress={() => draft && void run(() => api(draft.id ? `/orgs/departments/${draft.id}` : '/orgs/departments', { method: draft.id ? 'PATCH' : 'POST', json: { name: draft.name.trim(), ...(draft.id ? { managerId: draft.managerId || null } : draft.managerId ? { managerId: draft.managerId } : {}) } }))} testID="department-save" />
        {draft?.id ? <Button label={t('teams.deleteDepartment')} kind="danger" onPress={() => void sure(t('teams.deleteDeptTitle', { name: draft.name }), t('actions.delete'), t('teams.deleteDeptBody')).then((yes) => void (yes && run(() => api(`/orgs/departments/${draft.id}`, { method: 'DELETE' }))))} /> : null}
      </Sheet>
    </>
  );
}

/** One team: its name, who leads it, its department and its people. */
function TeamSheet({ at, teams, departments, members, manage, onOpen, onMember, onChange, onClose }: { at: string | null; teams: Team[]; departments: Department[]; members: Member[]; manage: boolean; onOpen: (id: string) => void; onMember: ((membershipId: string) => void) | null; onChange: () => Promise<unknown>; onClose: () => void }) {
  const { t } = useTranslation('teams');
  const team = teams.find((x) => x.id === at) ?? null;
  const [name, setName] = useState<string | null>(null);
  const [dept, setDept] = useState('');
  const [lead, setLead] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setDept('');
    setLead('');
    setError(null);
  }, [at]);
  const run = async (work: () => Promise<unknown>, done: string, close = false) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      toast(done);
      await onChange();
      setName(null);
      if (close) onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (!at) return null;
  const shown = name ?? team?.name ?? '';
  const patch = (json: Record<string, unknown>, done: string) => void run(() => api(`/orgs/teams/${team!.id}`, { method: 'PATCH', json }), done);
  const place = (membershipId: string, teamId: string | null, done: string) => void run(() => api(`/orgs/members/${membershipId}`, { method: 'PATCH', json: { teamId } }), done);
  const inside = new Set(team?.memberships.map((m) => m.id));
  return (
    <Sheet visible title={team?.name ?? t('teams.newTeam')} onClose={() => (setName(null), onClose())} closeLabel={t('actions.close')}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Card style={{ gap: 14 }}>
        <Field label={t('teams.name')} value={shown} onChangeText={setName} editable={manage} placeholder={t('teams.namePlaceholder')} testID="team-name" />
        {!team ? (
          <>
            {departments.length > 0 && <Choice label={t('teams.department')} value={dept} options={[{ value: '', label: t('teams.noDepartment') }, ...departments.map((d) => ({ value: d.id, label: d.name }))]} onChange={setDept} testID="team-department" />}
            {members.length > 0 && <Choice label={t('teams.lead')} value={lead} options={[{ value: '', label: t('teams.noLead') }, ...members.map((m) => ({ value: m.user.id, label: nameOf(m.user) }))]} onChange={setLead} search={members.length > 8} testID="team-lead" />}
            <Button
              label={t('teams.create')}
              busy={busy}
              disabled={!shown.trim()}
              // Opened once it is there, to put its people in.
              onPress={() => void run(async () => onOpen((await api<{ id: string }>('/orgs/teams', { method: 'POST', json: { name: shown.trim(), ...(dept && { departmentId: dept }), ...(lead && { managerId: lead }) } })).id), t('toasts.teamCreated', { name: shown.trim() }))}
              testID="team-create"
            />
          </>
        ) : name !== null && name.trim() && name.trim() !== team.name ? (
          <Button label={t('actions.save')} busy={busy} onPress={() => patch({ name: name.trim() }, t('toasts.teamRenamed'))} />
        ) : null}
        {team && manage && departments.length > 0 && <Choice label={t('teams.department')} value={team.departmentId ?? ''} options={[{ value: '', label: t('teams.noDepartment') }, ...departments.map((d) => ({ value: d.id, label: d.name }))]} onChange={(id) => patch({ departmentId: id || null }, t('toasts.teamMoved'))} />}
        {team && manage && members.length > 0 && <Choice label={t('teams.lead')} value={team.managerId ?? ''} options={[{ value: '', label: t('teams.noLead') }, ...members.map((m) => ({ value: m.user.id, label: nameOf(m.user) }))]} onChange={(id) => patch({ managerId: id || null }, t('toasts.teamLeadUpdated'))} />}
      </Card>
      {team ? (
        <>
          <Row gap={10}>
            {([['viewsLabel', number(team.views ?? 0)], ['leadsLabel', number(team.leads ?? 0)], ['tasksLabel', team.totalTasks ? t('teams.tasksValue', { done: number(team.completedTasks ?? 0), total: number(team.totalTasks) }) : '—']] as const).map(([k, v]) => (
              <Card key={k} style={{ flex: 1, paddingVertical: 13 }}>
                <Text size="xl" weight="bold">
                  {v}
                </Text>
                <Text size="sm" tone="muted" numberOfLines={2}>
                  {t(`teams.${k}`)}
                </Text>
              </Card>
            ))}
          </Row>
          <Text size="sm" tone="muted">
            {t('teams.statsNote')}
          </Text>
          <SectionTitle>{t('teams.members')}</SectionTitle>
          <Card padded={!team.memberships.length}>
            {team.memberships.length ? (
              team.memberships.map((m, i) => (
                <View key={m.id}>
                  {i > 0 && <Divider />}
                  <ListItem title={nameOf(m.user)} leading={<Face name={nameOf(m.user)} photo={m.user.avatarUrl} size={38} />} onPress={onMember ? () => onMember(m.id) : undefined} trailing={manage ? <Quiet label={t('actions.remove')} tone="danger" onPress={() => place(m.id, null, t('toasts.removedFromTeam', { name: nameOf(m.user) }))} /> : null} />
                </View>
              ))
            ) : (
              <Text tone="muted">{t('teams.noMembers')}</Text>
            )}
          </Card>
          {manage && members.some((m) => !inside.has(m.id)) && <Choice label={t('teams.addPerson')} value="" options={[{ value: '', label: t('teams.addPerson') }, ...members.filter((m) => !inside.has(m.id)).map((m) => ({ value: m.id, label: nameOf(m.user) }))]} onChange={(id) => id && place(id, team.id, t('toasts.addedToTeam'))} testID="team-add-person" />}
          {manage && <Button label={t('teams.deleteTeam')} kind="danger" icon="trash" onPress={() => void sure(t('teams.deleteTeamTitle', { name: team.name }), t('actions.delete'), t('teams.deleteTeamBody')).then((yes) => void (yes && run(() => api(`/orgs/teams/${team.id}`, { method: 'DELETE' }), t('toasts.teamDeleted'), true)))} />}
        </>
      ) : null}
    </Sheet>
  );
}

/** What a change was about, by its subject ("member.role_changed"). */
const ABOUT: Record<string, string> = { member: 'people', team: 'building', department: 'building', role: 'shield', apikey: 'lock', webhook: 'lock', integration: 'layers', crm: 'layers', automation: 'bolt', org: 'palette', approval: 'check' };

/** Who changed what in the workspace, newest first, a day at a time. */
function Activity() {
  const { t } = useTranslation('teams');
  const { data, error, loading } = useApi<Audit[]>('/orgs/audit-logs');
  const days = useMemo(() => {
    const by = new Map<string, Audit[]>();
    for (const x of data ?? []) {
      const day = new Date(x.createdAt).toDateString();
      by.set(day, [...(by.get(day) ?? []), x]);
    }
    return [...by.values()];
  }, [data]);
  if (loading && !data) return <Ghost height={260} />;
  if (error && !data) return <Notice tone="danger">{error}</Notice>;
  if (!data?.length) return <Empty icon="clock" title={t('activity.empty')} />;
  return (
    <>
      {days.map((list) => (
        <View key={list[0]!.id} style={{ gap: 8, marginTop: 6 }}>
          <SectionTitle>{date(list[0]!.createdAt, { weekday: 'long', day: 'numeric', month: 'long' })}</SectionTitle>
          <Card padded={false}>
            {list.map((x, i) => {
              const what = [typeof x.metadata?.email === 'string' ? ltr(x.metadata.email) : null, x.metadata?.name, x.metadata?.title].find((v) => typeof v === 'string') as string | undefined;
              return (
                <View key={x.id}>
                  {i > 0 && <Divider />}
                  <ListItem title={x.actor ? nameOf(x.actor) : t('activity.system')} subtitle={[t(`activity.actions.${x.action.replace('.', '_')}`, { defaultValue: x.action.replace(/[._]/g, ' ') }), what].filter(Boolean).join(' ')} subtitleLines={3} leading={<Mark icon={ABOUT[x.action.split('.')[0]!] ?? 'clock'} />} trailing={<Text size="sm" tone="muted">{time(x.createdAt)}</Text>} testID="activity-row" />
                </View>
              );
            })}
          </Card>
        </View>
      ))}
    </>
  );
}

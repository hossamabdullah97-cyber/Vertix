import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { number } from '@/lib/format';
import { sure } from '@/lib/say';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { CUSTOM_ROLE_BASES, PERMISSION_AREAS, roleCapabilities, type CustomRoleBase, type PermissionLevel } from '@/web/capabilities';
import { canChangeRoles } from '@/web/permissions';
import { ROLE_GUIDE, ROLES, type BuiltInRole } from '@/web/role-guide';
import { Mark } from '../Setting';
import { toast } from '../Toast';
import { Badge, Button, Card, Divider, Field, Ghost, Icon, ListItem, Notice, Row, SectionTitle, Segmented, Sheet, Text } from '../ui';

interface CustomRole {
  id: string;
  name: string;
  description: string | null;
  base: CustomRoleBase;
  capabilities: string[];
  members: number;
}
type Draft = { id?: string; name: string; description: string; base: CustomRoleBase; capabilities: string[] };
const levelIn = (caps: string[], area: string): PermissionLevel | null => (caps.includes(`${area}:full`) ? 'full' : caps.includes(`${area}:basic`) ? 'basic' : null);

/** What each built-in role may do, and the roles the company makes for itself. */
export function Roles({ members, onChange }: { members: { role: string }[]; onChange: () => Promise<unknown> }) {
  const { t } = useTranslation('teams');
  const { me } = useSession();
  const roles = useApi<CustomRole[]>('/orgs/roles');
  const [shown, setShown] = useState<BuiltInRole | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = canChangeRoles(me);

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError(null);
    try {
      await work();
      setDraft(null);
      toast(done);
      await Promise.all([roles.refresh(), onChange()]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const save = (d: Draft) => run(() => api(d.id ? `/orgs/roles/${d.id}` : '/orgs/roles', { method: d.id ? 'PATCH' : 'POST', json: { name: d.name.trim(), description: d.description.trim(), base: d.base, capabilities: d.capabilities } }), t('translation:company.roleSaved'));
  const remove = async (r: CustomRole) => {
    if (await sure(t('customRoles.confirmDelete', { name: r.name, count: r.members }), t('actions.delete'))) await run(() => api(`/orgs/roles/${r.id}`, { method: 'DELETE' }), t('translation:company.roleDeleted'));
  };
  const setLevel = (area: string, level: PermissionLevel | null) => setDraft((d) => d && { ...d, capabilities: [...d.capabilities.filter((x) => !x.startsWith(`${area}:`)), ...(level ? [`${area}:${level}`] : [])] });

  return (
    <>
      <Card padded={false}>
        {ROLES.map((r, i) => {
          const n = members.filter((m) => m.role === r).length;
          return (
            <View key={r}>
              {i > 0 && <Divider />}
              <ListItem title={r === me?.role ? `${t(`roles.${r}.name`)} (${t('rolesView.yours')})` : t(`roles.${r}.name`)} subtitle={t(`roles.${r}.summary`)} subtitleLines={3} leading={<Mark icon="shield" />} trailing={<Badge label={t('rolesView.people', { count: n, value: number(n) })} />} onPress={() => setShown(r)} testID={`role-row-${r}`} />
            </View>
          );
        })}
      </Card>

      <View style={{ gap: 10, marginTop: 8 }}>
        <SectionTitle>{t('customRoles.title')}</SectionTitle>
        <Text tone="muted">{t('customRoles.intro')}</Text>
        {edit ? <Button small label={t('customRoles.new')} icon="plus" style={{ alignSelf: 'flex-start' }} onPress={() => (setError(null), setDraft({ name: '', description: '', base: 'EMPLOYEE', capabilities: roleCapabilities('EMPLOYEE') }))} testID="role-new" /> : null}
        {(error && !draft) || (roles.error && !roles.data) ? <Notice tone="danger">{error ?? roles.error}</Notice> : null}
        {!roles.data && !roles.error ? <Ghost height={96} /> : null}
        {roles.data && !roles.data.length ? (
          <Card>
            <Text tone="muted">{t(edit ? 'customRoles.emptyEdit' : 'customRoles.empty')}</Text>
          </Card>
        ) : null}
        {(roles.data ?? []).map((r) => (
          <Card key={r.id} style={{ gap: 12 }}>
            <View testID="custom-role">
              <Text weight="semibold">{r.name}</Text>
              <Text size="sm" tone="muted">
                {[t('customRoles.basedOn', { role: t(`roles.${r.base}.name`) }), t('rolesView.people', { count: r.members, value: number(r.members) })].join(' · ')}
              </Text>
              {r.description ? <Text size="sm">{r.description}</Text> : null}
            </View>
            <Row gap={7} style={{ flexWrap: 'wrap' }}>
              {PERMISSION_AREAS.flatMap((a) => {
                const level = levelIn(r.capabilities, a.id);
                return level ? [<Badge key={a.id} label={`${t(`customRoles.areas.${a.id}.name`)}: ${t(`customRoles.levels.${level}`)}`} tone={level === 'full' ? 'accent' : 'neutral'} />] : [];
              })}
              {!r.capabilities.length ? (
                <Text size="sm" tone="muted">
                  {t('customRoles.ownWorkOnly')}
                </Text>
              ) : null}
            </Row>
            {edit ? (
              <Row gap={10}>
                <Button small kind="secondary" icon="edit" label={t('customRoles.edit')} style={{ flex: 1 }} onPress={() => (setError(null), setDraft({ ...r, description: r.description ?? '' }))} testID="role-edit" />
                <Button small kind="danger" icon="trash" label={t('actions.delete')} style={{ flex: 1 }} onPress={() => void remove(r)} testID="role-delete" />
              </Row>
            ) : null}
          </Card>
        ))}
      </View>

      <Sheet visible={!!shown} title={shown ? t(`roles.${shown}.name`) : ''} onClose={() => setShown(null)} closeLabel={t('actions.close')}>
        {shown ? <Guide role={shown} /> : null}
      </Sheet>

      <Sheet visible={!!draft} title={t(draft?.id ? 'customRoles.editTitle' : 'customRoles.newTitle')} onClose={() => setDraft(null)} closeLabel={t('customRoles.close')}>
        {draft ? (
          <>
            <Text tone="muted">{t('customRoles.sheetHint')}</Text>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Field label={t('customRoles.name')} value={draft.name} maxLength={60} onChangeText={(name) => setDraft({ ...draft, name })} placeholder={t('customRoles.namePlaceholder')} testID="role-name" />
            <Field label={t('customRoles.description')} value={draft.description} maxLength={200} onChangeText={(description) => setDraft({ ...draft, description })} />
            <View style={{ gap: 8 }}>
              <Text weight="semibold">{t('customRoles.base')}</Text>
              <Segmented<CustomRoleBase> value={draft.base} onChange={(base) => setDraft({ ...draft, base, ...(draft.id ? {} : { capabilities: roleCapabilities(base) }) })} options={CUSTOM_ROLE_BASES.map((b) => ({ value: b, label: t(`roles.${b}.name`) }))} />
              <Text size="sm" tone="muted">
                {t('customRoles.baseHint')}
              </Text>
            </View>
            <SectionTitle>{t('customRoles.permissions')}</SectionTitle>
            {PERMISSION_AREAS.map((a) => {
              const now = levelIn(draft.capabilities, a.id);
              return (
                <Card key={a.id} style={{ gap: 10 }}>
                  <Text weight="semibold">{t(`customRoles.areas.${a.id}.name`)}</Text>
                  <Segmented<PermissionLevel | 'none'> value={now ?? 'none'} onChange={(l) => setLevel(a.id, l === 'none' ? null : l)} options={(['none', ...a.levels] as const).map((l) => ({ value: l, label: t(`customRoles.levels.${l}`) }))} />
                  <Text size="sm" tone="muted">
                    {now ? t(`customRoles.areas.${a.id}.${now}`) : t('customRoles.noAccess')}
                  </Text>
                </Card>
              );
            })}
            <Text size="sm" tone="muted">
              {t('customRoles.never')}
            </Text>
            <Button label={t('customRoles.save')} busy={busy} disabled={draft.name.trim().length < 2} onPress={() => void save(draft)} testID="role-save" />
          </>
        ) : null}
      </Sheet>
    </>
  );
}

/** Everything one role may and may not do. */
function Guide({ role }: { role: BuiltInRole }) {
  const { t } = useTranslation('teams');
  const c = useColors();
  return (
    <>
      <Text tone="muted">{t(`roles.${role}.summary`)}</Text>
      {ROLE_GUIDE.map((g) => (
        <View key={g.key} style={{ gap: 10 }}>
          <SectionTitle>{t(`rolesView.groups.${g.key}`)}</SectionTitle>
          <Card style={{ gap: 14 }}>
            {g.perms.map((p) => {
              const yes = p.allow.includes(role);
              return (
                <Row key={p.key} gap={12} align="flex-start">
                  <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: yes ? c.successSoft : c.canvas }} accessibilityLabel={yes ? undefined : t('rolesView.notAllowed')}>
                    <Icon name={yes ? 'check' : 'x'} size={13} color={yes ? c.success : c.faint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text weight="medium" tone={yes ? undefined : 'muted'}>
                      {t(`rolesView.perms.${p.key}.label`)}
                    </Text>
                    <Text size="sm" tone="muted">
                      {t(`rolesView.perms.${p.key}.desc`)}
                    </Text>
                  </View>
                </Row>
              );
            })}
          </Card>
        </View>
      ))}
      <Text size="sm" tone="muted">
        {t('rolesView.note')}
      </Text>
    </>
  );
}

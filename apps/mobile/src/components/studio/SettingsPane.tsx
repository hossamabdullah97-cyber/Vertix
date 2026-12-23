import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { cardName } from '@/lib/cards';
import { WEB_BASE } from '@/lib/config';
import { useSession } from '@/lib/session';
import { slugProblem, useStudio } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { Badge, Button, Field, Notice, Row, Text } from '../ui';
import { Fold } from './parts';
import { confirm, Versions } from './Versions';

/** The card's address, whether it is live, its NFC cards, its versions, moving it and deleting it. */
export function SettingsPane() {
  const { t } = useTranslation('cardEditor');
  const { t: app } = useTranslation();
  const c = useColors();
  const { id, card, slug, slugTaken, setSlug, setPublished } = useStudio();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const problem = slugProblem(slug) ?? (slugTaken ? 'taken' : null);
  const name = cardName(card);

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/cards/${id}`, { method: 'DELETE' });
      router.dismissTo('/cards');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 26 }} testID="settings-pane">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Field
        label={t('settings.title')}
        value={slug}
        onChangeText={(v) => setSlug(v.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
        autoCapitalize="none"
        autoCorrect={false}
        style={{ textAlign: 'left' }}
        error={problem ? app(`editor.slugProblem.${problem}`) : null}
        hint={`${WEB_BASE.replace(/^https?:\/\//, '')}/c/${slug}\n${t('settings.slugHint')}`}
        testID="editor-slug"
      />
      <View style={{ gap: 7 }}>
        <Text size="sm" tone="muted">
          {t('settings.visibility')}
        </Text>
        <Row gap={9} align="stretch">
          {([true, false] as const).map((on) => {
            const now = card.isPublished === on;
            return (
              <Pressable
                key={String(on)}
                onPress={() => !now && void setPublished(on).catch(() => undefined)}
                accessibilityRole="radio"
                accessibilityState={{ checked: now }}
                testID={on ? 'settings-live' : 'settings-draft'}
                style={{ flex: 1, borderRadius: 15, padding: 14, backgroundColor: now ? c.canvas : c.surface, borderWidth: 2, borderColor: now ? c.ink : c.surface }}
              >
                <Row gap={8}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? '#10B981' : c.faint }} />
                  <Text weight="medium">{t(on ? 'settings.published' : 'settings.draft')}</Text>
                </Row>
                <Text size="xs" tone="muted" style={{ marginTop: 4 }}>
                  {t(on ? 'settings.publishedHint' : 'settings.draftHint')}
                </Text>
              </Pressable>
            );
          })}
        </Row>
      </View>
      <View style={{ gap: 10 }}>
        <Fold title={t('nfc.provisioning')} hint={t('nfc.subtitle')} icon="nfc" testID="settings-nfc">
          <Chips cardId={id} />
        </Fold>
        <Fold title={t('variants.title')} hint={t('settingsPart.variants')} icon="users" testID="settings-versions">
          <Versions />
        </Fold>
      </View>
      <MoveCard cardId={id} name={name} />
      <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: 20, gap: 10 }}>
        <Button kind="danger" icon="trash" busy={busy} label={t('settings.deleteCard')} onPress={() => confirm(t('settings.deleteTitle', { name }), t('settings.dangerZone'), t('settings.confirmDelete'), t('settings.cancel'), () => void remove())} testID="editor-delete" />
        <Text size="xs" tone="muted">
          {t('settings.dangerZone')}
        </Text>
      </View>
    </View>
  );
}

function Chips({ cardId }: { cardId: string }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const [tags, setTags] = useState<{ id: string; uid: string; cardId: string | null; hardwareType: string; activationCount: number }[] | null>(null);
  useEffect(() => {
    void api<NonNullable<typeof tags>>('/nfc/tags').then((l) => setTags(l.filter((x) => x.cardId === cardId)), () => setTags([]));
  }, [cardId]);
  return (
    <>
      <Button icon="nfc" label={t('nfc.link')} onPress={() => router.push({ pathname: '/chip', params: { cardId } })} />
      {tags && !tags.length ? <Text tone="muted">{t('nfc.empty')}</Text> : null}
      {tags?.map((x) => (
        <Row key={x.id} gap={10} style={{ minHeight: 56, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10 }}>
          <View style={{ flex: 1 }}>
            <Text size="sm" numberOfLines={1}>
              {x.uid}
            </Text>
            <Text size="xs" tone="faint">
              {`${x.hardwareType.toLowerCase()} · ${t('nfc.scanCount')} ${x.activationCount}`}
            </Text>
          </View>
          <Badge tone="success" label={t('nfc.bound')} />
        </Row>
      ))}
      <Text size="xs" tone="muted">
        {t('nfc.explain')}
      </Text>
    </>
  );
}

interface Target {
  id: string;
  name: string;
  kind: 'PERSONAL' | 'TEAM';
  ownerIsMember: boolean;
}
/** Moving the card to another of one's workspaces, with its leads and history; shown only where that is allowed. */
function MoveCard({ cardId, name }: { cardId: string; name: string }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { switchTo } = useSession();
  const [data, setData] = useState<{ allowed: boolean; targets: Target[]; leads: number; chips: number } | null>(null);
  const [to, setTo] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void api<NonNullable<typeof data>>(`/cards/${cardId}/move`).then(setData, () => undefined);
  }, [cardId]);
  if (!data?.allowed || !data.targets.length) return null;
  const move = async (target: Target) => {
    setBusy(true);
    setError('');
    try {
      await api(`/cards/${cardId}/move`, { method: 'POST', json: { orgId: target.id } });
      // The card now lives there: it is opened there.
      router.dismissTo('/cards');
      await switchTo(target.id);
      router.push(`/card/${cardId}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Fold title={t('move.title')} hint={t('move.hint')} icon="building" testID="settings-move">
      {data.targets.map((x) => (
        <Pressable key={x.id} disabled={!x.ownerIsMember} onPress={() => setTo(x)} accessibilityRole="radio" accessibilityState={{ checked: to?.id === x.id, disabled: !x.ownerIsMember }} style={{ borderRadius: 14, borderWidth: 2, borderColor: to?.id === x.id ? c.ink : c.line, padding: 12, opacity: x.ownerIsMember ? 1 : 0.55 }}>
          <Text weight="medium">{x.name}</Text>
          <Text size="sm" tone="muted">
            {x.ownerIsMember ? t(x.kind === 'PERSONAL' ? 'move.kindPersonal' : 'move.kindTeam') : t('move.ownerNotIn')}
          </Text>
        </Pressable>
      ))}
      {to && (
        <View style={{ gap: 6 }}>
          <Text weight="medium">{t('move.confirmTitle', { card: name, name: to.name })}</Text>
          {[t('move.leads', { count: data.leads, value: data.leads }), t('move.history'), ...(data.chips ? [t('move.chips', { count: data.chips, value: data.chips })] : []), t('move.link')].map((line) => (
            <Text key={line} size="sm" tone="muted">
              {`• ${line}`}
            </Text>
          ))}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button busy={busy} label={t('move.confirm')} onPress={() => void move(to)} style={{ marginTop: 6 }} />
        </View>
      )}
    </Fold>
  );
}

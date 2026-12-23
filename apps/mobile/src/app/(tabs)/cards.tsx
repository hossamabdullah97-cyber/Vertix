import { useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BrandTile } from '@/components/BrandTile';
import { CardTile } from '@/components/CardTile';
import { Press, Rise } from '@/components/motion';
import { TAB_ROOM } from '@/components/TabBar';
import { Badge, Button, Card, Divider, Empty, Forward, Ghost, Icon, ListItem, Notice, PageTitle, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import { progressOf, STEP_OPENS } from '@/lib/card-progress';
import { useReturn } from '@/lib/leads';
import { useSession } from '@/lib/session';
import { radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { isUnfinished, kindOf } from '@/web/link-kinds';

/**
 * A new card in the open workspace, in its colour and language when it has
 * them (as the website starts one, apps/web/lib/client.ts createBlankCard).
 */
async function createCard(): Promise<FullCard> {
  const theme: Record<string, unknown> = {};
  try {
    const org = await api<{ branding: Record<string, unknown> | null; settings: Record<string, unknown> | null }>('/orgs/current');
    const accent = org.branding?.accent;
    const lang = org.settings?.language;
    if (typeof accent === 'string' && /^#[0-9a-f]{6}$/i.test(accent)) theme.accent = accent;
    if (lang === 'en' || lang === 'ar') theme.lang = lang;
  } catch {
    // A personal workspace has none; defaults never block making a card.
  }
  return api<FullCard>('/cards', { method: 'POST', json: { templateId: 'swiss-blue', ...(Object.keys(theme).length ? { theme } : {}) } });
}

/** The person's own card, large: how complete it is, what to do with it, and any others beside it. */
export default function Cards() {
  const { t } = useTranslation();
  const c = useColors();
  const { me } = useSession();
  const { data, error, loading, refreshing, reload } = useApi<FullCard[]>('/cards');
  const [creating, setCreating] = useState(false);
  useReturn(reload);

  async function newCard() {
    setCreating(true);
    try {
      const card = await createCard();
      router.push(`/card/edit/${card.id}`);
    } catch (e) {
      // Usually the plan's card limit; the server says which.
      Alert.alert(t('cards.newFailed'), (e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  // "Make your first card", from Home.
  const { new: wanted } = useLocalSearchParams<{ new?: string }>();
  useEffect(() => {
    if (!wanted) return;
    router.setParams({ new: undefined });
    void newCard();
    // Once for each time it is asked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const cards = data ?? [];
  const mine = cards.find((x) => x.ownerId === me?.id) ?? cards[0];
  const others = cards.filter((x) => x !== mine);
  const marks = [...new Map((mine?.actions ?? []).filter((a) => a.isActive && !isUnfinished(a)).sort((a, b) => a.order - b.order).map((a) => [kindOf(a).key, kindOf(a)])).values()].slice(0, 5);

  return (
    <Screen contentStyle={{ paddingTop: 14, paddingBottom: TAB_ROOM }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      <PageTitle
        title={t('tabs.cards')}
        action={
          mine ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('card.edit')} onPress={() => router.push(`/card/edit/${mine.id}`)} testID="cards-edit" style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 15, backgroundColor: pressed ? c.elevated : c.surface, alignItems: 'center', justifyContent: 'center' })}>
              <Icon name="pen" size={22} />
            </Pressable>
          ) : null
        }
      />
      {error && !data ? <Notice tone="danger">{error}</Notice> : null}
      {loading && !data ? (
        <>
          <Ghost height={300} style={{ borderRadius: radius.xl }} />
          <Ghost height={130} />
          <Ghost height={260} />
        </>
      ) : !mine ? (
        <Card padded={false}>
          <Empty icon="card" title={t('cards.empty')} body={t('cards.emptyBody')} action={<Button label={t('cards.newFirst')} icon="plus" onPress={() => void newCard()} busy={creating} testID="cards-new" style={{ marginTop: 8 }} />} />
        </Card>
      ) : (
        <>
          <Rise>
            <CardTile
              testID="card-main"
              large
              card={mine}
              height={300}
              onPress={() => router.push(`/card/${mine.id}`)}
              badge={mine.isPublished ? null : <Badge label={t('cards.draft')} tone="warning" />}
              foot={marks.length ? <Row gap={9}>{marks.map((k) => <BrandTile key={k.key} icon={k.icon} color={k.color} size={44} radius={14} />)}</Row> : undefined}
            />
          </Rise>
          <Rise index={1}>
            <Progress card={mine} />
          </Rise>
          <Rise index={2}>
            <Actions card={mine} />
          </Rise>
          {others.length > 0 && (
            <Rise index={3} style={{ gap: 10 }}>
              <SectionTitle>{t('cards.others')}</SectionTitle>
              {others.map((x) => (
                <CardTile key={x.id} testID="card-row" card={x} height={168} onPress={() => router.push(`/card/${x.id}`)} badge={x.isPublished ? null : <Badge label={t('cards.draft')} tone="warning" />} />
              ))}
            </Rise>
          )}
          <Button label={t('cards.new')} icon="plus" kind="secondary" onPress={() => void newCard()} busy={creating} testID="cards-new" />
        </>
      )}
    </Screen>
  );
}

/** How much of the card is there, and the next thing worth adding. */
function Progress({ card }: { card: FullCard }) {
  const { t } = useTranslation();
  const c = useColors();
  const { percent, next } = progressOf(card);
  if (!next) return null;
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text weight="semibold">{t('cards.progress')}</Text>
        <Text weight="semibold" tone="accent">
          {percent}%
        </Text>
      </Row>
      <View accessibilityRole="progressbar" accessibilityValue={{ now: percent, min: 0, max: 100 }} style={{ height: 9, borderRadius: 5, backgroundColor: c.canvas, overflow: 'hidden', marginTop: 8 }}>
        <View style={{ width: `${percent}%`, height: '100%', borderRadius: 5, backgroundColor: c.accent }} />
      </View>
      <Press onPress={() => router.push({ pathname: '/card/edit/[id]', params: { id: card.id, open: STEP_OPENS[next] } })} testID="card-next" style={{ marginTop: 14 }}>
        <Row gap={12}>
          <View style={{ flex: 1 }}>
            <Text weight="medium">{t(`cards.steps.${next}.title`)}</Text>
            <Text size="sm" tone="muted">
              {t(`cards.steps.${next}.body`)}
            </Text>
          </View>
          <Forward color={c.faint} />
        </Row>
      </Press>
    </Card>
  );
}

/** What is done with a card, each a tap away. */
function Actions({ card }: { card: FullCard }) {
  const { t } = useTranslation();
  const rows: { key: string; icon: string; go: Href }[] = [
    { key: 'edit', icon: 'pen', go: `/card/edit/${card.id}` },
    { key: 'look', icon: 'palette', go: { pathname: '/card/edit/[id]', params: { id: card.id, open: 'look' } } },
    { key: 'chip', icon: 'nfc', go: { pathname: '/chip', params: { cardId: card.id } } },
    { key: 'signature', icon: 'mail', go: `/card/signature/${card.id}` },
    { key: 'view', icon: 'eye', go: { pathname: '/web', params: { path: `/preview/${card.id}`, title: t('editor.preview') } } },
  ];
  return (
    <Card padded={false}>
      {rows.map((r, i) => (
        <View key={r.key}>
          {i > 0 && <Divider />}
          <ListItem testID={`my-${r.key}`} title={t(`cards.do.${r.key}.title`)} subtitle={t(`cards.do.${r.key}.body`)} leading={<Mark icon={r.icon} />} onPress={() => router.push(r.go)} />
        </View>
      ))}
    </Card>
  );
}

function Mark({ icon }: { icon: string }) {
  const c = useColors();
  return (
    <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={21} color={c.accentText} />
    </View>
  );
}

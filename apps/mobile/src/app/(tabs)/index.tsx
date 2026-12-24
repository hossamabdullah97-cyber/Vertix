import { useEffect, useState } from 'react';
import { Alert, RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { CardFace, FACE_HEIGHT } from '@/components/CardFace';
import { ConnectionBar } from '@/components/ConnectionBar';
import { Face } from '@/components/Face';
import { Press, Rise } from '@/components/motion';
import { Dots, Pager } from '@/components/Pager';
import { RoundAction } from '@/components/people';
import { Mark } from '@/components/Setting';
import { TAB_ROOM } from '@/components/TabBar';
import { Top } from '@/components/Top';
import { Badge, Button, Card, Divider, Empty, Forward, Ghost, ListItem, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { identityOf, type FullCard } from '@/lib/card-editor';
import { progressOf, STEP_OPENS } from '@/lib/card-progress';
import { cardName } from '@/lib/cards';
import { takeFirstRun } from '@/lib/first-run';
import { useReturn } from '@/lib/leads';
import { useSession } from '@/lib/session';
import { radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

/** How many of the workspace's other cards are listed before the rest are asked for. */
const FIRST = 8;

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

/** Where the app opens: the person's card, and the two things done with it. Giving it to someone is one button, always this one. */
export default function MyCard() {
  const { t } = useTranslation();
  const c = useColors();
  const { me } = useSession();
  const { data, error, loading, refreshing, reload, savedAt } = useApi<FullCard[]>('/cards');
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

  // "Make your first card", from elsewhere.
  const { new: wanted } = useLocalSearchParams<{ new?: string }>();
  useEffect(() => {
    if (!wanted) return;
    router.setParams({ new: undefined });
    void newCard();
    // Once for each time it is asked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  // Straight from making the account: the first card, a question at a time.
  useEffect(() => {
    if (!data || !takeFirstRun() || data.length) return;
    void newCard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // The person's own to leaf through; the rest of the workspace's, for whoever sees them, in a list.
  const all = data ?? [];
  const own = all.filter((x) => x.ownerId === me?.id);
  const cards = own.length ? own : all.slice(0, 1);
  const others = all.filter((x) => !cards.includes(x));
  const [whole, setWhole] = useState(false);
  const [at, setAt] = useState(0);
  const card = cards[Math.min(at, cards.length - 1)];

  return (
    <Screen contentStyle={{ paddingTop: 8, paddingBottom: TAB_ROOM, gap: 22 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Top title={t('tabs.cards')} action={card ? { icon: 'plus', label: t('cards.newAnother'), onPress: () => void newCard(), testID: 'cards-new' } : undefined} />
      <ConnectionBar savedAt={savedAt} />
      {error && !data ? <Notice tone="danger">{error}</Notice> : null}
      {loading && !data ? (
        <>
          <Ghost height={FACE_HEIGHT} style={{ borderRadius: radius.xl }} />
          <Ghost height={54} />
          <Ghost height={140} />
        </>
      ) : !card ? (
        <Card padded={false}>
          <Empty icon="card" title={t('cards.empty')} body={t('cards.emptyBody')} action={<Button label={t('cards.newFirst')} icon="plus" onPress={() => void newCard()} busy={creating} testID="cards-new" style={{ marginTop: 8 }} />} />
        </Card>
      ) : (
        <>
          <Rise style={{ gap: 12 }}>
            {/* As wide as the screen, so a card leaves by its edge and not through a margin. */}
            <Pager
              pages={cards}
              keyOf={(x) => x.id}
              onAt={setAt}
              testID="cards-deck"
              style={{ marginHorizontal: -18, minHeight: FACE_HEIGHT + 22, marginBottom: -22 }}
              render={(item, index, w) => (
                <View style={{ paddingHorizontal: 18, paddingBottom: 22 }}>
                  <CardFace card={item} width={w - 36} testID={index ? undefined : 'card-main'} onOpen={() => router.push(`/card/edit/${item.id}`)} />
                </View>
              )}
            />
            {cards.length > 1 && <Dots count={cards.length} at={at} />}
          </Rise>
          {card.isPublished ? (
            <Row gap={0} align="flex-start">
              <RoundAction main icon="qr" label={t('cards.shareShort')} onPress={() => router.push({ pathname: '/share', params: { cardId: card.id } })} testID="cards-share" />
              <RoundAction icon="pen" label={t('cards.editShort')} onPress={() => router.push(`/card/edit/${card.id}`)} testID="my-edit" />
              <RoundAction icon="eye" label={t('cards.viewShort')} onPress={() => router.push({ pathname: '/web', params: { path: `/preview/${card.id}`, title: t('cards.viewShort') } })} testID="my-view" />
              <RoundAction icon="scan" label={t('cards.scan')} onPress={() => router.push('/scan')} testID="my-scan" />
            </Row>
          ) : (
            <View style={{ gap: 12 }}>
              <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
                {t('cards.draftBody')}
              </Text>
              <Button label={t('home.finish')} onPress={() => router.push(`/card/edit/${card.id}`)} testID="my-edit" />
            </View>
          )}
          <Progress card={card} />
          <Elsewhere card={card} />
          {others.length > 0 && (
            <View style={{ gap: 10 }}>
              <SectionTitle>{t('cards.others')}</SectionTitle>
              <Card padded={false}>
                {others.slice(0, whole ? undefined : FIRST).map((x, i) => {
                  const who = identityOf(x);
                  return (
                    <View key={x.id}>
                      {i > 0 && <Divider />}
                      <ListItem testID="card-row" title={cardName(x)} subtitle={who.title || who.company || null} leading={<Face name={cardName(x)} photo={who.avatar} size={44} />} trailing={x.isPublished ? undefined : <Badge label={t('cards.draft')} tone="warning" />} onPress={() => router.push(`/card/${x.id}`)} />
                    </View>
                  );
                })}
              </Card>
              {!whole && others.length > FIRST && <Button label={t('cards.allOthers', { count: others.length })} kind="secondary" onPress={() => setWhole(true)} />}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

/** The next thing worth adding, and how much of the card is there. */
function Progress({ card }: { card: FullCard }) {
  const { t } = useTranslation();
  const c = useColors();
  const { percent, next } = progressOf(card);
  if (!next || !card.isPublished) return null;
  return (
    <Press onPress={() => router.push({ pathname: '/card/edit/[id]', params: { id: card.id, open: STEP_OPENS[next] } })} testID="card-next" style={{ backgroundColor: c.soft, borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 12 }}>
      <Row gap={13}>
        <Ring percent={percent} label={t('cards.progress')} />
        <Text weight="medium" style={{ flex: 1 }}>
          {t(`cards.steps.${next}.title`)}
        </Text>
        <Forward color={c.faint} size={14} />
      </Row>
    </Press>
  );
}

function Ring({ percent, label }: { percent: number; label: string }) {
  const c = useColors();
  const r = 18;
  const round = 2 * Math.PI * r;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ now: percent, min: 0, max: 100 }} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={42} height={42} style={{ position: 'absolute' }}>
        <Circle cx={21} cy={21} r={r} fill="none" stroke={c.elevated} strokeWidth={3} />
        <Circle cx={21} cy={21} r={r} fill="none" stroke={c.accent} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${(percent / 100) * round} ${round}`} transform="rotate(-90 21 21)" />
      </Svg>
      <Text weight="medium" allowFontScaling={false} style={{ fontSize: 10.5, lineHeight: 15, textAlign: 'center' }}>
        {percent}%
      </Text>
    </View>
  );
}

/** Where else a card can be put. */
function Elsewhere({ card }: { card: FullCard }) {
  const { t } = useTranslation();
  const rows: { key: string; icon: string; go: Href }[] = [
    { key: 'chip', icon: 'nfc', go: { pathname: '/chip', params: { cardId: card.id } } },
    { key: 'signature', icon: 'mail', go: `/card/signature/${card.id}` },
  ];
  return (
    <View>
      {rows.map((r) => (
        <ListItem key={r.key} testID={`my-${r.key}`} title={t(`cards.do.${r.key}.title`)} leading={<Mark icon={r.icon} />} onPress={() => router.push(r.go)} />
      ))}
    </View>
  );
}

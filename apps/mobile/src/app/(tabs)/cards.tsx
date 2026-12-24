import { useEffect, useState } from 'react';
import { Alert, FlatList, I18nManager, Platform, Pressable, RefreshControl, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CardFace } from '@/components/CardFace';
import { Face } from '@/components/Face';
import { Press, Rise } from '@/components/motion';
import { TAB_ROOM } from '@/components/TabBar';
import { Badge, Button, Card, Divider, Empty, Forward, Ghost, Icon, ListItem, Notice, PageTitle, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { identityOf, lookOf, type FullCard } from '@/lib/card-editor';
import { progressOf, STEP_OPENS } from '@/lib/card-progress';
import { cardName } from '@/lib/cards';
import { tick } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { useReturn } from '@/lib/leads';
import { useSession } from '@/lib/session';
import { ground } from '@/lib/tint';
import { radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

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

/** The person's cards, each whole: giving one, how complete it is, and what else to do with it. */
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

  // The person's own to leaf through; the rest of the workspace's, for whoever sees them, in a list.
  const all = data ?? [];
  const own = all.filter((x) => x.ownerId === me?.id);
  const cards = own.length ? own : all.slice(0, 1);
  const others = all.filter((x) => !cards.includes(x));
  const [whole, setWhole] = useState(false);
  const [at, setAt] = useState(0);
  const card = cards[Math.min(at, cards.length)];

  return (
    <Screen contentStyle={{ paddingTop: 14, paddingBottom: TAB_ROOM }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      <PageTitle
        title={t('tabs.cards')}
        action={
          cards.length ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('cards.new')} disabled={creating} onPress={() => void newCard()} testID="cards-new" style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 15, backgroundColor: pressed ? c.elevated : c.surface, alignItems: 'center', justifyContent: 'center', opacity: creating ? 0.5 : 1 })}>
              <Icon name="plus" size={22} />
            </Pressable>
          ) : null
        }
      />
      {error && !data ? <Notice tone="danger">{error}</Notice> : null}
      {loading && !data ? (
        <>
          <Ghost height={FACE_HEIGHT} style={{ borderRadius: radius.xl }} />
          <Ghost height={54} />
          <Ghost height={260} />
        </>
      ) : !cards.length ? (
        <Card padded={false}>
          <Empty icon="card" title={t('cards.empty')} body={t('cards.emptyBody')} action={<Button label={t('cards.newFirst')} icon="plus" onPress={() => void newCard()} busy={creating} testID="cards-new" style={{ marginTop: 8 }} />} />
        </Card>
      ) : (
        <>
          <Rise>
            <Deck cards={cards} at={Math.min(at, cards.length)} onAt={setAt} creating={creating} onNew={() => void newCard()} />
          </Rise>
          {card && (
            <>
              <Row gap={10}>
                <Button
                  label={t(card.isPublished ? 'cards.share' : 'home.finish')}
                  icon={card.isPublished ? 'qr' : 'pen'}
                  onPress={() => router.push(card.isPublished ? { pathname: '/share', params: { cardId: card.id } } : `/card/edit/${card.id}`)}
                  style={{ flex: 1.5, backgroundColor: ground(lookOf(card).accent, c.accent) }}
                  testID="cards-share"
                />
                {card.isPublished && <Button label={t('cards.edit')} icon="pen" kind="secondary" onPress={() => router.push(`/card/edit/${card.id}`)} style={{ flex: 1 }} testID="my-edit" />}
              </Row>
              <Progress card={card} />
              <Actions card={card} />
            </>
          )}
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

const FACE_HEIGHT = 482;
/** How many of the workspace's other cards are listed before the rest are asked for. */
const FIRST = 8;

/** The person's cards, one at a time under the finger; past the last, a new one. */
function Deck({ cards, at, onAt, creating, onNew }: { cards: FullCard[]; at: number; onAt: (i: number) => void; creating: boolean; onNew: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const [w, setW] = useState(0);
  const pages: (FullCard | null)[] = [...cards, null];
  const [now, setNow] = useState(0);
  // Where the finger has it, counted from the side the language starts at (the phone counts from the left, a browser backwards).
  const follow = ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const rtl = Platform.OS === 'web' ? currentLang() === 'ar' : I18nManager.isRTL;
    const x = !rtl ? e.contentOffset.x : Platform.OS === 'web' ? Math.abs(e.contentOffset.x) : e.contentSize.width - e.contentOffset.x - e.layoutMeasurement.width;
    const i = Math.max(0, Math.min(pages.length - 1, Math.round(x / w)));
    if (i === now) return;
    setNow(i);
    tick();
    onAt(i);
  };
  return (
    <View style={{ gap: 14 }}>
      {/* As wide as the screen, so a card leaves by its edge and not through a margin. */}
      <View style={{ marginHorizontal: -18, minHeight: FACE_HEIGHT + 30, marginBottom: -30 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <FlatList
            horizontal
            pagingEnabled
            data={pages}
            keyExtractor={(x) => x?.id ?? 'new'}
            showsHorizontalScrollIndicator={false}
            getItemLayout={(_, index) => ({ length: w, offset: w * index, index })}
            onScroll={follow}
            scrollEventThrottle={32}
            testID="cards-deck"
            renderItem={({ item, index }) => (
              <View style={{ width: w, paddingHorizontal: 18, paddingBottom: 30 }}>
                {item ? (
                  <CardFace card={item} width={w - 36} height={FACE_HEIGHT} testID={index ? undefined : 'card-main'} onOpen={() => router.push(`/card/${item.id}`)} onShare={() => router.push({ pathname: '/share', params: { cardId: item.id } })} />
                ) : (
                  <Press onPress={onNew} disabled={creating} testID="deck-new" style={{ height: FACE_HEIGHT, borderRadius: radius.xl, borderWidth: 2, borderStyle: 'dashed', borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 30, opacity: creating ? 0.5 : 1 }}>
                    <View style={{ width: 66, height: 66, borderRadius: 22, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="plus" size={30} color={c.accentText} />
                    </View>
                    <Text size="lg" weight="semibold">
                      {t('cards.new')}
                    </Text>
                    <Text tone="muted" style={{ textAlign: 'center' }}>
                      {t('cards.newBody')}
                    </Text>
                  </Press>
                )}
              </View>
            )}
          />
        )}
      </View>
      <Row gap={7} style={{ justifyContent: 'center' }}>
        {pages.length > 9 ? (
          <Text size="sm" tone="muted">
            {`${Math.min(at + 1, cards.length)} / ${cards.length}`}
          </Text>
        ) : (
          pages.map((x, i) => (
          <View key={x?.id ?? 'new'} style={{ width: i === at ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === at ? c.accent : c.faint, opacity: i === at ? 1 : 0.4 }} />
          ))
        )}
      </Row>
    </View>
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

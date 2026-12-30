import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, useColorScheme, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { CardTop } from '@/components/CardTop';
import { ConnectionBar } from '@/components/ConnectionBar';
import { Face } from '@/components/Face';
import { GlassButton, LightBar } from '@/components/hero';
import { Press } from '@/components/motion';
import { DeleteThis, MyCards } from '@/components/MyCards';
import { Dots, Pager } from '@/components/Pager';
import { Mark } from '@/components/Setting';
import { TAB_ROOM } from '@/components/TabBar';
import { Small } from '@/components/studio/CardPoster';
import { Top } from '@/components/Top';
import { Badge, Button, Card, Empty, Forward, Ghost, Icon, ListItem, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { identityOf, type FullCard } from '@/lib/card-editor';
import { faceOf } from '@/lib/card-face';
import { progressOf, STEP_OPENS } from '@/lib/card-progress';
import { cardName, inOrder, untouched } from '@/lib/cards';
import { cardOf, firstCard, firstCardNow, forgetFirstCard, keepFirstCard, makeFirstCard } from '@/lib/first-card';
import { takeFirstRun } from '@/lib/first-run';
import { number } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { useReturn } from '@/lib/leads';
import { useNumbers } from '@/lib/numbers';
import { useSession } from '@/lib/session';
import type { EditorOrg } from '@/lib/studio';
import { radius, useColors, useShadow } from '@/lib/theme';
import { freshen } from '@/lib/fresh';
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

/** Where the app opens: the person, in their card as whoever opens it sees it, and giving it to someone in one button. */
export default function MyCard() {
  const { t } = useTranslation();
  const c = useColors();
  const shadow = useShadow();
  const { me, workspace } = useSession();
  const { data, error, loading, refreshing, reload, refresh, savedAt } = useApi<FullCard[]>('/cards');
  const org = useApi<EditorOrg>('/orgs/current');
  const night = useColorScheme() === 'dark';
  const [creating, setCreating] = useState(false);
  const readyNow = useRef<() => void>(() => undefined);
  // A card made by mistake and left as it was made is not kept.
  const made = useRef<FullCard | null>(null);
  useReturn(async () => {
    const left = made.current;
    made.current = null;
    if (left)
      try {
        if (untouched(await api<FullCard>(`/cards/${left.id}`), left)) await api(`/cards/${left.id}`, { method: 'DELETE' });
      } catch {
        // It stays as a draft, to be finished or deleted by hand.
      }
    await refresh();
    readyNow.current();
  });

  async function newCard() {
    setCreating(true);
    try {
      const card = await createCard();
      made.current = card;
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

  // A card made on this phone before there was an account: now it can be saved. Else, straight from signing up, the first one.
  const [making, setMaking] = useState<'busy' | { failed: string } | null>(null);
  const saveFirst = async (): Promise<boolean> => {
    const waiting = await firstCard();
    if (!waiting?.ready) return false;
    setMaking('busy');
    try {
      const { id } = await makeFirstCard(waiting, currentLang(), undefined, keepFirstCard);
      forgetFirstCard();
      await refresh();
      router.push(`/card/made/${id}`);
      setTimeout(() => setMaking(null), 400);
    } catch (e) {
      setMaking({ failed: (e as Error).message });
    }
    return true;
  };
  const asked = useRef(false);
  useEffect(() => {
    if (!data || asked.current) return;
    asked.current = true;
    void saveFirst().then((had) => {
      if (!had && takeFirstRun() && !data.length) void newCard();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // The person's own to leaf through; the rest of the workspace's, for whoever sees them, in a list.
  const all = data ?? [];
  const own = all.filter((x) => x.ownerId === me?.id);
  const cards = own.length ? inOrder(own) : all.slice(0, 1);
  const others = all.filter((x) => !cards.includes(x));
  const [whole, setWhole] = useState(false);
  const [at, setAt] = useState(0);
  const [listed, setListed] = useState(false);
  const [go, setGo] = useState<{ to: number } | null>(null);
  const card = cards[Math.min(at, cards.length - 1)];

  // The card as its editor needs it, read ahead: it then opens on it at once.
  const here = card?.id;
  const inOrg = workspace?.org.id ?? null;
  const ready = () => void (here && freshen(inOrg, `/cards/${here}`).catch(() => undefined));
  readyNow.current = ready;
  useEffect(() => {
    if (!here) return;
    const timer = setTimeout(() => readyNow.current(), 1200);
    return () => clearTimeout(timer);
  }, [here, inOrg]);

  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const tall = Math.round(Math.max(420, Math.min(620, height * 0.64)));

  if (making)
    return (
      <Screen contentStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 18 }}>
        {making === 'busy' ? (
          <>
            <ActivityIndicator size="large" color={c.accent} />
            <Text weight="medium" style={{ textAlign: 'center' }}>
              {t('first.saving')}
            </Text>
          </>
        ) : (
          <>
            <View style={{ alignItems: 'center', gap: 16 }}>
              {firstCardNow() && <Small card={cardOf(firstCardNow()!, currentLang())} />}
              <Text size="xl" weight="semibold" accessibilityRole="header" style={{ textAlign: 'center' }}>
                {t('first.unsaved')}
              </Text>
            </View>
            <Notice tone="danger">{making.failed}</Notice>
            <Button label={t('crash.retry')} onPress={() => void saveFirst()} testID="first-retry" />
            <Button kind="ghost" label={t('first.drop')} onPress={() => (forgetFirstCard(), setMaking(null))} testID="first-drop" />
          </>
        )}
      </Screen>
    );
  if (!card)
    return (
      <Screen contentStyle={{ paddingTop: 10, paddingBottom: TAB_ROOM }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
        <Top title={t('tabs.cards')} />
        <ConnectionBar savedAt={savedAt} />
        {error && !data ? <Notice tone="danger">{error}</Notice> : null}
        {loading && !data ? (
          <>
            <Ghost height={tall - 120} style={{ borderRadius: radius.xl }} />
            <Ghost height={56} style={{ borderRadius: radius.pill }} />
            <Ghost height={86} />
          </>
        ) : !data ? null : (
          <Card>
            <Empty icon="id-card" title={t('cards.empty')} body={t('cards.emptyBody')} action={<Button label={t('cards.newFirst')} icon="plus" onPress={() => void newCard()} busy={creating} testID="cards-new" style={{ marginTop: 8 }} />} />
          </Card>
        )}
      </Screen>
    );

  // What stands over the card is written as the card's own top is: white, or ink on a pale one.
  const pale = faceOf(card, org.data, night).top !== '#FFFFFF';
  const inset = Math.max(top, 12) + 66;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <LightBar pale={pale} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: TAB_ROOM + 10 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={pale ? c.accent : '#FFFFFF'} progressViewOffset={top} colors={[c.accent]} />}>
        {/* As wide as the screen: a card leaves by its edge. */}
        <Pager pages={cards} keyOf={(x) => x.id} onAt={setAt} go={go} testID="cards-deck" style={{ height: tall, backgroundColor: c.page }} render={(item, index) => <CardTop card={item} org={org.data} dark={night} height={tall} inset={inset} lap={LAP} onPress={() => router.push(`/card/edit/${item.id}`)} testID={index ? undefined : 'card-main'} />} />
        <Row style={{ position: 'absolute', top: Math.max(top, 12) + 6, start: 16, end: 16, justifyContent: 'space-between' }}>
          <GlassButton pale={pale} icon="eye" word={t('cards.viewShort')} label={t('cards.do.view.title')} onPress={() => router.push({ pathname: '/web', params: { path: `/preview/${card.id}`, title: t('cards.viewShort') } })} testID="my-view" />
          <Bell pale={pale} />
        </Row>

        <View style={{ marginTop: -LAP, borderTopStartRadius: LAP, borderTopEndRadius: LAP, backgroundColor: c.page, paddingHorizontal: 16, paddingTop: cards.length > 1 ? 13 : 18, gap: 14 }}>
          {cards.length > 1 && (
            <Pressable accessibilityRole="button" accessibilityLabel={`${t('cards.which', { at: Math.min(at, cards.length - 1) + 1, total: cards.length })}، ${t('cards.all')}`} onPress={() => setListed(true)} testID="my-which" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, minHeight: 30 }}>
              <Text size="sm" weight="medium">
                {t('cards.which', { at: Math.min(at, cards.length - 1) + 1, total: cards.length })}
              </Text>
              {cards.length <= 6 ? <Dots count={cards.length} at={Math.min(at, cards.length - 1)} /> : null}
              <Text size="sm" weight="medium" tone="accent">
                {t('cards.all')}
              </Text>
            </Pressable>
          )}
          <ConnectionBar savedAt={savedAt} />
          {card.isPublished ? (
            <Row gap={10}>
              <Button style={{ flex: 1 }} label={t('cards.shareLong')} icon="send" onPress={() => router.push({ pathname: '/share', params: { cardId: card.id } })} testID="cards-share" />
              <Pressable accessibilityRole="button" accessibilityLabel={t('cards.edit')} onPress={() => router.push(`/card/edit/${card.id}`)} testID="my-edit" style={({ pressed }) => ({ width: 54, height: 54, borderRadius: 27, backgroundColor: pressed ? c.elevated : c.surface, boxShadow: shadow, alignItems: 'center', justifyContent: 'center' })}>
                <Icon name="pen" size={22} />
              </Pressable>
            </Row>
          ) : (
            <>
              <Button label={t('home.finish')} icon="pen" onPress={() => router.push(`/card/edit/${card.id}`)} testID="my-edit" />
              <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
                {t('cards.draftBody')}
              </Text>
              {own.length > 0 && <DeleteThis key={card.id} card={card} reload={refresh} />}
            </>
          )}
          {card.isPublished ? <Week /> : null}
          <Progress card={card} />
          <Card padded={false}>
            <ListItem testID="my-chip" title={t('cards.do.chip.title')} leading={<Mark icon="nfc" />} onPress={() => router.push({ pathname: '/chip', params: { cardId: card.id } })} />
            <ListItem testID="my-signature" title={t('cards.do.signature.title')} leading={<Mark icon="mail" />} onPress={() => router.push(`/card/signature/${card.id}`)} />
            <ListItem testID="my-backdrop" title={t('cards.do.backdrop.title')} leading={<Mark icon="monitor" />} onPress={() => router.push(`/card/backdrop/${card.id}`)} />
            <ListItem testID="my-scan" title={t('cards.scanRow')} leading={<Mark icon="scan" />} onPress={() => router.push('/scan')} />
            {own.length > 0 && <ListItem testID="my-cards" title={t('cards.mine')} leading={<Mark icon="id-card" />} trailing={creating ? <ActivityIndicator color={c.muted} /> : <Count n={cards.length} />} onPress={() => setListed(true)} />}
          </Card>
          {own.length > 0 && card.isPublished && <DeleteThis key={card.id} card={card} reload={refresh} />}
          {others.length > 0 && (
            <View style={{ gap: 10, marginTop: 6 }}>
              <SectionTitle>{t('cards.others')}</SectionTitle>
              <Card padded={false}>
                {others.slice(0, whole ? undefined : FIRST).map((x) => {
                  const who = identityOf(x);
                  return <ListItem key={x.id} testID="card-row" title={cardName(x)} subtitle={who.title || who.company || null} leading={<Face name={cardName(x)} photo={who.avatar} size={46} />} trailing={x.isPublished ? undefined : <Badge label={t('cards.draft')} tone="warning" />} onPress={() => router.push(`/card/${x.id}`)} />;
                })}
              </Card>
              {!whole && others.length > FIRST && <Button label={t('cards.allOthers', { count: others.length })} kind="secondary" small onPress={() => setWhole(true)} style={{ alignSelf: 'center' }} />}
            </View>
          )}
        </View>
      </ScrollView>
      <MyCards
        open={listed}
        cards={cards}
        onClose={() => setListed(false)}
        onPick={(to) => (setListed(false), setGo({ to }))}
        onNew={() => (setListed(false), void newCard())}
        reload={refresh}
      />
    </View>
  );
}

/** How many there are, before the way to them. */
function Count({ n }: { n: number }) {
  const c = useColors();
  return (
    <Row gap={10}>
      <Text weight="semibold" tone="muted">
        {number(n)}
      </Text>
      <Forward color={c.faint} size={14} />
    </Row>
  );
}

/** How far the sheet climbs over whoever fills the page's top. */
const LAP = 32;
function Bell({ pale }: { pale: boolean }) {
  const { t } = useTranslation();
  const unread = useApi<{ count: number }>('/notifications/unread-count');
  const n = unread.data?.count ?? 0;
  return <GlassButton pale={pale} icon="bell" label={n ? t('notifications.unread', { count: n }) : t('notifications.title')} badge={n} onPress={() => router.push('/notifications')} testID="open-notifications" />;
}

/** What the last seven days brought, in three numbers; each opens its days. */
function Week() {
  const { t } = useTranslation();
  const c = useColors();
  const numbers = useNumbers(7);
  if (!numbers.data) return null;
  return (
    <Card padded={false} style={{ flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 4 }}>
      {(['VIEW', 'SAVE', 'LEADS'] as const).map((m, i) => (
        <Pressable key={m} accessibilityRole="button" onPress={() => router.navigate({ pathname: '/stats', params: { metric: m } })} testID={`week-${m}`} style={{ flex: 1, alignItems: 'center', paddingVertical: 7, borderStartWidth: i ? 1 : 0, borderColor: c.line }}>
          <Text weight="bold" style={{ fontSize: 23, lineHeight: 33, textAlign: 'center', color: m === 'LEADS' ? c.accentText : c.ink }}>
            {number(numbers.of(m).total)}
          </Text>
          <Text size="xs" tone="muted" numberOfLines={1} style={{ textAlign: 'center' }}>
            {t(`cards.did.${m}`)}
          </Text>
        </Pressable>
      ))}
    </Card>
  );
}

/** The next thing worth adding, and how much of the card is there. */
function Progress({ card }: { card: FullCard }) {
  const { t } = useTranslation();
  const c = useColors();
  const shadow = useShadow();
  const { percent, next } = progressOf(card);
  if (!next || !card.isPublished) return null;
  return (
    <Press onPress={() => router.push({ pathname: '/card/edit/[id]', params: { id: card.id, open: STEP_OPENS[next] } })} testID="card-next" style={{ backgroundColor: c.surface, boxShadow: shadow, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 13 }}>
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

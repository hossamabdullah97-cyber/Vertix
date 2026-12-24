import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { ConnectionBar } from '@/components/ConnectionBar';
import { Face } from '@/components/Face';
import { GlassButton, LightBar } from '@/components/hero';
import { Press } from '@/components/motion';
import { Dots, Pager } from '@/components/Pager';
import { Mark } from '@/components/Setting';
import { Stage } from '@/components/Stage';
import { TAB_ROOM } from '@/components/TabBar';
import { Top } from '@/components/Top';
import { Badge, Button, Card, Empty, Forward, Ghost, Icon, initialsOf, ListItem, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { identityOf, lookOf, type FullCard } from '@/lib/card-editor';
import { progressOf, STEP_OPENS } from '@/lib/card-progress';
import { cardName } from '@/lib/cards';
import { takeFirstRun } from '@/lib/first-run';
import { number } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { useReturn } from '@/lib/leads';
import { useNumbers } from '@/lib/numbers';
import { useSession } from '@/lib/session';
import { radius, useColors, useShadow } from '@/lib/theme';
import { ground } from '@/lib/tint';
import { useApi } from '@/lib/use-api';
import { isUnfinished, kindOf } from '@/web/link-kinds';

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

/** Where the app opens: the person, filling its top as their card does, and giving it to someone in one button. */
export default function MyCard() {
  const { t } = useTranslation();
  const c = useColors();
  const shadow = useShadow();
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

  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const tall = Math.round(Math.max(420, Math.min(620, height * 0.64)));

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
        ) : error && !data ? null : (
          <Card>
            <Empty icon="id-card" title={t('cards.empty')} body={t('cards.emptyBody')} action={<Button label={t('cards.newFirst')} icon="plus" onPress={() => void newCard()} busy={creating} testID="cards-new" style={{ marginTop: 8 }} />} />
          </Card>
        )}
      </Screen>
    );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <LightBar />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: TAB_ROOM + 10 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor="#FFFFFF" progressViewOffset={top} colors={[c.accent]} />}>
        {/* As wide as the screen: a card leaves by its edge. */}
        <Pager pages={cards} keyOf={(x) => x.id} onAt={setAt} testID="cards-deck" style={{ height: tall, backgroundColor: c.brand }} render={(item, index) => <Person card={item} height={tall} testID={index ? undefined : 'card-main'} />} />
        <Row style={{ position: 'absolute', top: Math.max(top, 12) + 6, start: 16, end: 16, justifyContent: 'space-between' }}>
          <GlassButton icon="eye" word={t('cards.viewShort')} label={t('cards.do.view.title')} onPress={() => router.push({ pathname: '/web', params: { path: `/preview/${card.id}`, title: t('cards.viewShort') } })} testID="my-view" />
          <Bell />
        </Row>

        <View style={{ marginTop: -LAP, borderTopStartRadius: LAP, borderTopEndRadius: LAP, backgroundColor: c.page, paddingHorizontal: 16, paddingTop: cards.length > 1 ? 13 : 18, gap: 14 }}>
          {cards.length > 1 && <Dots count={cards.length} at={at} />}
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
            </>
          )}
          {card.isPublished ? <Week /> : null}
          <Progress card={card} />
          <Card padded={false}>
            <ListItem testID="my-chip" title={t('cards.do.chip.title')} leading={<Mark icon="nfc" />} onPress={() => router.push({ pathname: '/chip', params: { cardId: card.id } })} />
            <ListItem testID="my-signature" title={t('cards.do.signature.title')} leading={<Mark icon="mail" />} onPress={() => router.push(`/card/signature/${card.id}`)} />
            <ListItem testID="my-scan" title={t('cards.scanRow')} leading={<Mark icon="scan" />} onPress={() => router.push('/scan')} />
            <ListItem testID="cards-new" title={t('cards.anotherRow')} leading={<Mark icon="plus" />} trailing={creating ? <ActivityIndicator color={c.muted} /> : undefined} onPress={creating ? undefined : () => void newCard()} />
          </Card>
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
    </View>
  );
}

/** How far the sheet climbs over whoever fills the page's top. */
const LAP = 32;
/** How many of its ways of contact are shown before the rest are counted. */
const WAYS = 5;

/** The card as its person: their photo, or its colour, filling the page's top. */
function Person({ card, height, testID }: { card: FullCard; height: number; testID?: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const who = identityOf(card);
  const color = ground(lookOf(card).accent, c.brand);
  const name = who.fullName.trim() || t('editor.yourName');
  const role = [who.title.trim(), who.company.trim()].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', ');
  const ways = (card.actions ?? []).filter((a) => a.isActive && !isUnfinished(a) && a.type !== 'SAVE_CONTACT').sort((a, b) => a.order - b.order);
  // One mark for each kind: three WhatsApp numbers are WhatsApp.
  const marks = [...new Map(ways.map((x) => [kindOf(x).key, kindOf(x)])).values()];
  const round = { width: 46, height: 46, borderRadius: 23, borderWidth: 0.5, borderColor: 'rgba(255, 255, 255, 0.3)', backgroundColor: 'rgba(255, 255, 255, 0.2)', alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={[name, role].filter(Boolean).join(', ')} onPress={() => router.push(`/card/edit/${card.id}`)}>
      <Stage photo={who.avatar} cover={who.coverImage} color={color} initials={initialsOf(who.fullName || '؟')} height={height} lift={LAP}>
        <View style={{ position: 'absolute', start: 22, end: 22, bottom: LAP + 20 }}>
          {!card.isPublished && (
            <View style={{ marginBottom: 6 }}>
              <Badge label={t('cards.draft')} tone="warning" />
            </View>
          )}
          <Text weight="bold" numberOfLines={2} style={{ color: '#FFFFFF', fontSize: 29, lineHeight: 43 }}>
            {name}
          </Text>
          {role ? (
            <Text numberOfLines={1} style={{ color: '#FFFFFF', opacity: 0.92, fontSize: 16, lineHeight: 25 }}>
              {role}
            </Text>
          ) : null}
          {marks.length ? (
            <Row gap={9} style={{ marginTop: 14 }}>
              {marks.slice(0, marks.length > WAYS + 1 ? WAYS : WAYS + 1).map((k) => (
                <View key={k.key} style={round}>
                  <Icon name={k.icon} size={22} color="#FFFFFF" />
                </View>
              ))}
              {marks.length > WAYS + 1 && (
                <View style={round}>
                  <Text weight="semibold" style={{ color: '#FFFFFF', fontSize: 14 }}>{`+${marks.length - WAYS}`}</Text>
                </View>
              )}
            </Row>
          ) : null}
        </View>
      </Stage>
    </Pressable>
  );
}

function Bell() {
  const { t } = useTranslation();
  const unread = useApi<{ count: number }>('/notifications/unread-count');
  const n = unread.data?.count ?? 0;
  return <GlassButton icon="bell" label={n ? t('notifications.unread', { count: n }) : t('notifications.title')} badge={n} onPress={() => router.push('/notifications')} testID="open-notifications" />;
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

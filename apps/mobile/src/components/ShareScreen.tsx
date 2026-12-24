import { useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { identityOf, lookOf, type FullCard } from '@/lib/card-editor';
import { cardName, cardUrl } from '@/lib/cards';
import { tick } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { saveCode } from '@/lib/save-code';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { ground } from '@/lib/tint';
import { useApi } from '@/lib/use-api';
import { Blue } from './Blue';
import { CardCode, useCodeOf } from './CardCode';
import { ChipFlow } from './ChipFlow';
import { CodeLook } from './CodeLook';
import { Rise } from './motion';
import { RoundAction } from './people';
import { toast } from './Toast';
import { Avatar, Button, Icon, Loading, Notice, Row, Text } from './ui';

export type Way = 'qr' | 'nfc';

/** Giving one's card to whoever is in front: a code to scan, or an NFC card that opens it. */
export function ShareScreen({ way: start = 'qr', cardId }: { way?: Way; cardId?: string }) {
  const { t } = useTranslation();
  const { me } = useSession();
  const cards = useApi<FullCard[]>('/cards');
  const [way, setWay] = useState<Way>(start);
  const [picked, setPicked] = useState(cardId ?? null);

  // The person's own card first, then the others they may give.
  const all = [...(cards.data ?? [])].sort((a, b) => Number(b.ownerId === me?.id) - Number(a.ownerId === me?.id));
  // A code needs a card that opens; a chip can be linked before its card is live.
  const list = way === 'qr' ? all.filter((x) => x.isPublished) : all;
  const card = list.find((x) => x.id === picked) ?? list.find((x) => x.ownerId === me?.id) ?? list[0];
  const url = card ? cardUrl(card.slug) : '';
  const c = useColors();
  // Held up in the card's own colour.
  const color = card ? ground(lookOf(card).accent, c.brand) : c.brand;

  return (
    <Blue color={color} title={t('share.title')}>
      <Row gap={0} style={{ backgroundColor: 'rgba(255, 255, 255, 0.16)', borderRadius: 17, padding: 4 }}>
        {(['qr', 'nfc'] as const).map((w) => {
          const on = w === way;
          return (
            <Pressable
              key={w}
              testID={`share-${w}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                tick();
                setWay(w);
              }}
              style={{ flex: 1, minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#FFFFFF' : 'transparent' }}
            >
              <Text weight={on ? 'semibold' : 'medium'} style={{ color: on ? '#0B0F19' : '#FFFFFF' }}>
                {t(`share.${w}`)}
              </Text>
            </Pressable>
          );
        })}
      </Row>

      {cards.loading && !cards.data ? (
        <Loading />
      ) : cards.error && !cards.data ? (
        <Notice tone="danger">{cards.error}</Notice>
      ) : !card ? (
        <Rise style={{ alignItems: 'center', gap: 10, paddingVertical: 48 }}>
          <Icon name="qr" size={54} color="#FFFFFF" />
          <Text size="xl" weight="semibold" style={{ color: '#FFFFFF', textAlign: 'center' }}>
            {t(all.length ? 'share.draftTitle' : 'share.noneTitle')}
          </Text>
          <Text style={{ color: '#FFFFFF', opacity: 0.9, textAlign: 'center' }}>{t('share.noneBody')}</Text>
          <Button label={t(all.length ? 'home.finish' : 'cards.newFirst')} kind="white" onPress={() => router.replace(all.length ? `/card/edit/${all[0]!.id}` : '/?new=1')} style={{ marginTop: 12, minWidth: 200 }} />
        </Rise>
      ) : way === 'qr' ? (
        <>
          <Code key={card.id} card={card} url={url} onCard={(next) => cards.setData((all) => all && all.map((x) => (x.id === next.id ? next : x)))} />
          <Picker cards={list} at={card.id} onPick={setPicked} />
        </>
      ) : (
        <>
          <ChipFlow key={card.id} card={card.id}>
            <Picker cards={list} at={card.id} onPick={setPicked} />
          </ChipFlow>
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" onPress={() => router.push('/chip')} style={{ minHeight: 48, justifyContent: 'center' }}>
            <Text weight="medium" style={{ color: '#FFFFFF', textAlign: 'center', textDecorationLine: 'underline' }}>
              {t('chip.read')}
            </Text>
          </Pressable>
        </>
      )}
    </Blue>
  );
}

/** Which card is given, when there are several. */
function Picker({ cards, at, onPick }: { cards: FullCard[]; at: string; onPick: (id: string) => void }) {
  if (cards.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
      {cards.map((x) => {
        const on = x.id === at;
        return (
          <Pressable key={x.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onPick(x.id)} style={{ paddingHorizontal: 16, minHeight: 42, justifyContent: 'center', borderRadius: 21, backgroundColor: on ? '#FFFFFF' : 'rgba(255, 255, 255, 0.16)' }}>
            <Text weight="medium" style={{ color: on ? '#0B0F19' : '#FFFFFF', fontSize: 14 }}>
              {cardName(x)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** The card's code on white, large enough to scan across a table, under whose it is. */
function Code({ card, url, onCard }: { card: FullCard; url: string; onCard: (card: FullCard) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const [copied, setCopied] = useState(false);
  const who = identityOf(card);
  const name = cardName(card);
  const role = [who.title.trim(), who.company.trim()].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', ');
  const face = useCodeOf(card)!;
  const [styling, setStyling] = useState(false);
  const words = `${t('card.shareText', { name })} ${url}`;
  const size = Math.max(180, Math.min(width - 130, height * 0.33, 280));
  const open = (to: string) => void Linking.openURL(to).catch(() => Share.share({ message: words }));
  const ways = [
    { key: 'sms', icon: 'message', go: () => open(`sms:${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(words)}`) },
    { key: 'mail', icon: 'mail', go: () => open(`mailto:?subject=${encodeURIComponent(name)}&body=${encodeURIComponent(words)}`) },
    { key: 'linkedin', icon: 'linkedin', go: () => open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`) },
    { key: 'more', icon: 'share', go: () => void Share.share({ message: words }) },
  ];
  return (
    <Rise style={{ gap: 14 }}>
      <View style={{ marginTop: 44, backgroundColor: '#FFFFFF', borderRadius: 32, paddingHorizontal: 20, paddingTop: 50, paddingBottom: 20, alignItems: 'center' }}>
        <View style={{ position: 'absolute', top: -42, borderRadius: 46, borderWidth: 4, borderColor: '#FFFFFF' }}>
          {who.avatar ? <Image source={{ uri: who.avatar }} style={{ width: 84, height: 84, borderRadius: 42 }} accessibilityIgnoresInvertColors /> : <Avatar name={name} size={84} />}
        </View>
        <Text weight="bold" numberOfLines={1} style={{ color: '#0B0F19', fontSize: 20, lineHeight: 30, textAlign: 'center' }}>
          {name}
        </Text>
        {role ? (
          <Text size="sm" numberOfLines={1} style={{ color: '#5A6270', textAlign: 'center' }}>
            {role}
          </Text>
        ) : null}
        <View style={{ paddingVertical: 16 }}>
          <CardCode value={`${url}?via=qr`} code={face.code} size={size} testID="meet-qr" />
        </View>
        <Text weight="medium" style={{ color: '#0B0F19', textAlign: 'center' }}>
          {t('share.qrHint')}
        </Text>
        <Row gap={8} style={{ marginTop: 12, alignSelf: 'stretch' }}>
          <Pill icon="palette" label={t('share.look')} onPress={() => setStyling(true)} testID="code-style" />
          <Pill icon="download" label={t('share.save')} onPress={() => void saveCode(card.slug).catch(() => toast(t('lead.cannotOpen')))} testID="code-save" />
        </Row>
      </View>
      <Row gap={10}>
        <Button label={t('card.whatsapp')} icon="whatsapp" kind="whatsapp" onPress={() => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(words)}`)} style={{ flex: 1, backgroundColor: c.whatsapp }} />
        <Button
          label={copied ? t('card.copied') : t('card.copy')}
          icon={copied ? 'check' : 'link'}
          kind="white"
          testID="share-copy"
          onPress={async () => {
            await Clipboard.setStringAsync(url);
            tick();
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          style={{ flex: 1 }}
        />
      </Row>
      <Row align="flex-start" gap={6} style={{ paddingTop: 4 }}>
        {ways.map((w) => (
          <RoundAction key={w.key} glass icon={w.icon} label={t(`share.ways.${w.key}`)} onPress={w.go} testID={`share-by-${w.key}`} />
        ))}
      </Row>
      <CodeLook open={styling} onClose={() => setStyling(false)} card={card} face={face} url={`${url}?via=qr`} onCard={onCard} />
    </Rise>
  );
}

/** A small button on the code's white. */
function Pill({ icon, label, onPress, testID }: { icon: string; label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} testID={testID} style={({ pressed }) => ({ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: pressed ? '#E4E9F1' : '#F1F4F9', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 10 })}>
      <Icon name={icon} size={18} color="#0B0F19" />
      <Text weight="medium" numberOfLines={1} style={{ color: '#0B0F19', fontSize: 14, flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

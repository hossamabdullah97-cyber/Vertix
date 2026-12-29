import { useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { ltr, type FullCard } from '@/lib/card-editor';
import { cardUrl } from '@/lib/cards';
import { radius, useColors } from '@/lib/theme';
import { CardCode, useCodeOf } from './CardCode';
import { Button, Card, Divider, Icon, ListItem, Row, Sheet, Text } from './ui';

/** A live card ready to give: its QR code, its link, and sending it on. */
export function ShareCard({ card, name }: { card: FullCard; name: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const [copied, setCopied] = useState(false);
  const url = cardUrl(card.slug);
  const code = useCodeOf(card)!.code;
  return (
    <Card style={{ alignItems: 'center', gap: 12 }}>
      <View style={{ backgroundColor: '#FFFFFF', padding: 14, borderRadius: 18 }}>
        <CardCode value={`${url}?via=qr`} code={code} size={196} testID="card-qr" />
      </View>
      <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
        {t('card.qrHint')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('card.copy')}
        onPress={async () => {
          await Clipboard.setStringAsync(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
        style={{ alignSelf: 'stretch', minHeight: 52, borderRadius: radius.md, backgroundColor: c.canvas, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}
      >
        <Text numberOfLines={1} style={{ flex: 1 }}>
          {copied ? t('card.copied') : ltr(url.replace(/^https?:\/\//, ''))}
        </Text>
        <Icon name={copied ? 'check' : 'copy'} size={19} color={c.accentText} />
      </Pressable>
      <Row gap={10} style={{ alignSelf: 'stretch' }}>
        <Button label={t('card.whatsapp')} icon="whatsapp" kind="whatsapp" onPress={() => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`${t('card.shareText', { name })} ${url}`)}`)} style={{ flex: 1 }} />
        <Button label={t('card.more')} icon="share" kind="secondary" onPress={() => void Share.share({ message: url, url })} style={{ flex: 1 }} testID="card-share" />
      </Row>
    </Card>
  );
}

/** Where else a card goes from here: onto an NFC card, under every email, and behind its owner in calls. */
export function MoreWays({ id, onGo }: { id: string; onGo?: () => void }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const go = (then: () => void) => () => {
    onGo?.();
    then();
  };
  return (
    <Card padded={false}>
      <ListItem title={t('nfc.link')} subtitle={t('nfc.linkHint')} leading={<Icon name="nfc" size={22} color={c.accentText} />} onPress={go(() => router.push({ pathname: '/chip', params: { cardId: id } }))} />
      <Divider />
      <ListItem title={t('signature.open')} subtitle={t('signature.linkHint')} subtitleLines={2} leading={<Icon name="mail" size={22} color={c.accentText} />} onPress={go(() => router.push(`/card/signature/${id}`))} testID="card-signature" />
      <Divider />
      <ListItem title={t('backdrop.open')} subtitle={t('backdrop.linkHint')} subtitleLines={2} leading={<Icon name="monitor" size={22} color={c.accentText} />} onPress={go(() => router.push(`/card/backdrop/${id}`))} testID="card-backdrop" />
    </Card>
  );
}

/** Shown once a card goes live, and by Share: its link in hand, ready to send. */
export function ShareSheet({ open, onClose, card, name }: { open: boolean; onClose: () => void; card: FullCard; name: string }) {
  const { t } = useTranslation('cardEditor');
  return (
    <Sheet visible={open} title={t('published.title')} onClose={onClose} closeLabel={t('published.done')}>
      <Text tone="muted">{t('published.subtitle')}</Text>
      <ShareCard card={card} name={name} />
      <MoreWays id={card.id} onGo={onClose} />
    </Sheet>
  );
}

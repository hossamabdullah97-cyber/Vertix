import { useCallback, useRef, useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import { useTranslation } from 'react-i18next';
import { LivePreview } from '@/components/LivePreview';
import { Button, Card, Divider, Icon, ListItem, Loading, Notice, Row, Screen, Text } from '@/components/ui';
import { ltr, type FullCard } from '@/lib/card-editor';
import { radius, useColors } from '@/lib/theme';
import { cardName, cardUrl } from '@/lib/cards';
import { useApi } from '@/lib/use-api';
import { useWorkspaceFromLink } from '@/lib/session';

/** One card: how it looks, editing it, its QR code to show across a table, its link to send, and a chip to program. */
export default function CardScreen() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const { t } = useTranslation();
  const c = useColors();
  const { data: card, error, loading, reload } = useApi<FullCard>(`/cards/${id}`);
  // Back from the editor, the card is drawn again with what was saved there.
  const [reloads, setReloads] = useState(0);
  const [copied, setCopied] = useState(false);
  // Back from the editor: show what was saved there (the first showing has just loaded it).
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else {
        void reloadRef.current();
        setReloads((n) => n + 1);
      }
    }, []),
  );

  if (!inWorkspace || (loading && !card)) return <Loading />;
  if (!card) return <Notice tone="danger">{error ?? t('card.notFound')}</Notice>;
  const url = cardUrl(card.slug);
  const name = cardName(card);

  const share = () => void Share.share({ message: url, url });
  const actions = [
    { key: 'edit', icon: 'edit', title: t('card.edit'), body: t('card.editBody'), go: () => router.push(`/card/edit/${card.id}`), testID: 'card-edit' },
    { key: 'chip', icon: 'nfc', title: t('chip.program'), body: t('card.chipBody'), go: () => router.push({ pathname: '/chip', params: { cardId: card.id } }) },
    { key: 'view', icon: 'eye', title: t('editor.preview'), body: t('card.viewBody'), go: () => router.push({ pathname: '/web', params: { path: `/preview/${card.id}`, title: t('editor.preview') } }) },
    { key: 'signature', icon: 'mail', title: t('card.signature'), body: t('card.signatureBody'), go: () => router.push({ pathname: '/web', params: { path: `/cards/${card.id}/signature`, title: t('card.signature') } }) },
  ];

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: name }} />
      {!card.isPublished && <Notice tone="warning">{t('card.unpublished')}</Notice>}
      <Pressable onPress={() => router.push(`/card/edit/${card.id}`)} accessibilityRole="button" accessibilityLabel={t('card.edit')}>
        <LivePreview key={reloads} cardId={card.id} style={{ height: 340, borderRadius: radius.xl }} />
      </Pressable>
      <Card style={{ alignItems: 'center', gap: 12 }}>
        <View style={{ backgroundColor: '#fff', padding: 14, borderRadius: 18 }} testID="card-qr">
          <QRCode value={url} size={196} color="#14171C" backgroundColor="#FFFFFF" ecl="M" />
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
          <Button label={t('card.more')} icon="share" kind="secondary" onPress={share} style={{ flex: 1 }} testID="card-share" />
        </Row>
      </Card>
      <Card padded={false}>
        {actions.map((a, i) => (
          <View key={a.key}>
            {i > 0 && <Divider />}
            <ListItem testID={a.testID} title={a.title} subtitle={a.body} leading={<Icon name={a.icon} size={22} color={c.accentText} />} onPress={a.go} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

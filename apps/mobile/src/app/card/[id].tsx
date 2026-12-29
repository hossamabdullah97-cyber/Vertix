import { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { LivePreview } from '@/components/LivePreview';
import { ShareCard } from '@/components/ShareCard';
import { Card, Divider, Icon, ListItem, LoadingPage, Notice, Screen } from '@/components/ui';
import type { FullCard } from '@/lib/card-editor';
import { radius, useColors } from '@/lib/theme';
import { cardName } from '@/lib/cards';
import { look } from '@/lib/cache';
import { useApi } from '@/lib/use-api';
import { useWorkspaceFromLink } from '@/lib/session';

/** One card: how it looks, editing it, its QR code to show across a table, its link to send, and a chip to program. */
export default function CardScreen() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const { t } = useTranslation();
  const c = useColors();
  const { data: card, error, loading, refresh } = useApi<FullCard>(`/cards/${id}`, (org) => look<FullCard[]>(org, '/cards')?.data.find((x) => x.id === id));
  // Back from the editor, the card is drawn again with what was saved there.
  const [reloads, setReloads] = useState(0);
  // Back from the editor: show what was saved there (the first showing has just loaded it).
  const reloadRef = useRef(refresh);
  reloadRef.current = refresh;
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

  if (!inWorkspace || (loading && !card)) return <LoadingPage />;
  if (!card) return <Notice tone="danger">{error ?? t('card.notFound')}</Notice>;
  const name = cardName(card);

  const actions = [
    { key: 'edit', icon: 'edit', title: t('card.edit'), body: t('card.editBody'), go: () => router.push(`/card/edit/${card.id}`), testID: 'card-edit' },
    { key: 'chip', icon: 'nfc', title: t('chip.program'), body: t('card.chipBody'), go: () => router.push({ pathname: '/chip', params: { cardId: card.id } }) },
    { key: 'view', icon: 'eye', title: t('editor.preview'), body: t('card.viewBody'), go: () => router.push({ pathname: '/web', params: { path: `/preview/${card.id}`, title: t('editor.preview') } }) },
    { key: 'signature', icon: 'mail', title: t('card.signature'), body: t('card.signatureBody'), go: () => router.push(`/card/signature/${card.id}`) },
    { key: 'backdrop', icon: 'monitor', title: t('card.backdrop'), body: t('card.backdropBody'), go: () => router.push(`/card/backdrop/${card.id}`), testID: 'card-backdrop' },
  ];

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: name }} />
      {!card.isPublished && <Notice tone="warning">{t('card.unpublished')}</Notice>}
      <Pressable onPress={() => router.push(`/card/edit/${card.id}`)} accessibilityRole="button" accessibilityLabel={t('card.edit')}>
        <LivePreview key={reloads} cardId={card.id} style={{ height: 340, borderRadius: radius.xl }} />
      </Pressable>
      <ShareCard card={card} name={name} />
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

import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { identityOf, type FullCard } from '@/lib/card-editor';
import { useColors } from '@/lib/theme';
import { Face } from './Face';
import { Mark } from './Setting';
import { Quiet } from '@/components/studio/parts';
import { confirm } from './studio/Versions';
import { toast } from './Toast';
import { Badge, Button, Card, Icon, ListItem, Notice, Sheet, Text } from './ui';

/** The name a card goes by among its owner's own; one that has none yet says so. */
export const ownName = (card: FullCard, unnamed: string) => identityOf(card).fullName.trim() || unnamed;

/**
 * Deleting a card, asked first and undone for a moment after. `reload` reads
 * the cards again, `before` leaves whatever stands over the page.
 */
export function useDeleteCard(reload: () => unknown, before?: () => void) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const remove = async (card: FullCard) => {
    setBusy(card.id);
    setError('');
    try {
      await api(`/cards/${card.id}`, { method: 'DELETE' });
      before?.();
      await reload();
      toast(t('cards.deleted'), async () => {
        await api(`/cards/${card.id}/restore`, { method: 'POST' });
        await reload();
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const ask = (card: FullCard) => confirm(t('cards.deleteTitle', { name: ownName(card, t('cards.unnamed')) }), t(card.isPublished ? 'cards.deleteBody' : 'cards.deleteDraftBody'), t('cards.delete'), t('common.cancel'), () => void remove(card));
  return { ask, busy, error };
}

/** All of one's own cards in a list: which there are, going to one, making another, and deleting. */
export function MyCards({ open, cards, onClose, onPick, onNew, reload }: { open: boolean; cards: FullCard[]; onClose: () => void; onPick: (index: number) => void; onNew: () => void; reload: () => unknown }) {
  const { t } = useTranslation();
  const c = useColors();
  const { ask, busy, error } = useDeleteCard(reload, onClose);
  return (
    <Sheet visible={open} title={`${t('cards.mine')} (${cards.length})`} onClose={onClose} closeLabel={t('common.close')}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Card padded={false}>
        {cards.map((x, i) => {
          const who = identityOf(x);
          const name = ownName(x, t('cards.unnamed'));
          return (
            <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', opacity: busy === x.id ? 0.45 : 1 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <ListItem testID={`mine-${i}`} title={name} subtitle={x.isPublished ? [who.title, who.company].filter(Boolean).join(' · ') || null : t('cards.draftLine')} leading={who.avatar || who.fullName ? <Face name={name} photo={who.avatar} size={46} /> : <Mark icon="user" size={46} />} trailing={x.isPublished ? <View /> : <Badge label={t('cards.draft')} tone="warning" />} onPress={() => onPick(i)} />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`${t('cards.delete')}: ${name}`} disabled={!!busy} onPress={() => ask(x)} testID={`mine-delete-${i}`} style={({ pressed }) => ({ width: 48, height: 48, marginEnd: 8, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.dangerSoft : 'transparent' })}>
                <Icon name="trash" size={20} color={c.danger} />
              </Pressable>
            </View>
          );
        })}
      </Card>
      <Button label={t('cards.new')} icon="plus" kind="secondary" onPress={onNew} testID="cards-new" />
      <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
        {t('cards.newBody')}
      </Text>
    </Sheet>
  );
}

/** Deleting the card on show. */
export function DeleteThis({ card, reload }: { card: FullCard; reload: () => unknown }) {
  const { t } = useTranslation();
  const { ask, busy, error } = useDeleteCard(reload);
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <View>
        <Quiet label={t(card.isPublished ? 'cards.deleteThis' : 'cards.deleteDraft')} tone="danger" onPress={() => busy || ask(card)} testID="my-delete" />
      </View>
    </View>
  );
}

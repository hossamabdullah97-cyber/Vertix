import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, RefreshControl } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CardTile } from '@/components/CardTile';
import { TopBar } from '@/components/TopBar';
import { Badge, Button, Card, Empty, Loading, Notice, PageTitle, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import { useColors } from '@/lib/theme';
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

/** The cards the person may use, as they look: open one to share it, edit it, or program a chip. */
export default function Cards() {
  const { t } = useTranslation();
  const c = useColors();
  const { data, error, loading, refreshing, reload } = useApi<FullCard[]>('/cards');
  const [creating, setCreating] = useState(false);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void reloadRef.current();
    }, []),
  );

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
  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} />}>
      <TopBar />
      <PageTitle title={t('cards.title')} action={cards.length > 0 ? <Button label={t('cards.new')} icon="plus" small onPress={() => void newCard()} busy={creating} testID="cards-new" /> : null} />
      {error && !data ? <Notice tone="danger">{error}</Notice> : null}
      {loading && !data ? (
        <Loading />
      ) : cards.length === 0 ? (
        <Card padded={false}>
          <Empty icon="card" title={t('cards.empty')} body={t('cards.emptyBody')} action={<Button label={t('cards.newFirst')} icon="plus" onPress={() => void newCard()} busy={creating} testID="cards-new" style={{ marginTop: 8 }} />} />
        </Card>
      ) : (
        cards.map((card) => <CardTile key={card.id} testID="card-row" card={card} height={172} onPress={() => router.push(`/card/${card.id}`)} badge={card.isPublished ? null : <Badge label={t('cards.draft')} tone="warning" />} />)
      )}
      <Button label={t('chip.read')} kind="secondary" icon="nfc" onPress={() => router.push('/chip')} />
    </Screen>
  );
}

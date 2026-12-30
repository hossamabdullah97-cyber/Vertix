import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ShareCard } from '@/components/ShareCard';
import { Button, Loading, Notice, Text } from '@/components/ui';
import type { FullCard } from '@/lib/card-editor';
import { cardName } from '@/lib/cards';
import { useApi } from '@/lib/use-api';

/** A card made a moment ago: it is live, and this is how it is given. */
export default function Made() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: card, error } = useApi<FullCard>(`/cards/${id}`);
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 34, gap: 20 }}>
        <View>
          <Text size="xxl" weight="semibold" accessibilityRole="header" style={{ textAlign: 'center' }}>
            {t('first.made.title')}
          </Text>
          <Text tone="muted" style={{ textAlign: 'center' }}>
            {t('first.made.body')}
          </Text>
        </View>
        {card ? <ShareCard card={card} name={cardName(card)} /> : error ? <Notice tone="danger">{error}</Notice> : <Loading />}
        <View style={{ gap: 10 }}>
          <Button label={t('first.made.more')} onPress={() => router.replace(`/card/edit/${id}`)} testID="quickstart-edit" />
          <Button kind="ghost" label={t('first.made.home')} onPress={() => router.replace('/')} testID="made-home" />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

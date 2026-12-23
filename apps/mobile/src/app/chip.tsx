import { useLocalSearchParams } from 'expo-router';
import { ShareScreen } from '@/components/ShareScreen';
import { ChipFlow } from '@/components/ChipFlow';
import { Blue } from '@/components/Blue';
import { useTranslation } from 'react-i18next';

/** Links a physical card to a digital one (`?cardId=`), or reads which card a chip opens. */
export default function ChipScreen() {
  const { cardId } = useLocalSearchParams<{ cardId?: string }>();
  const { t } = useTranslation();
  if (cardId) return <ShareScreen way="nfc" cardId={cardId} />;
  return (
    <Blue title={t('chip.readTitle')}>
      <ChipFlow />
    </Blue>
  );
}

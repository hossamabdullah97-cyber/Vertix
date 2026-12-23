import { useLocalSearchParams } from 'expo-router';
import { ShareScreen, type Way } from '@/components/ShareScreen';

export default function Share() {
  const { way, cardId } = useLocalSearchParams<{ way?: Way; cardId?: string }>();
  return <ShareScreen way={way === 'nfc' ? 'nfc' : 'qr'} cardId={cardId} />;
}

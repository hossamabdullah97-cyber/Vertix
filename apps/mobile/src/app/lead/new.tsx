import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { leave } from '@/components/Blue';
import { Moment } from '@/components/lead/Moment';
import { Button } from '@/components/ui';
import { NOBODY } from '@/lib/meeting';

/** Someone met just now, typed in; their paper card is read instead when they have one. */
export default function NewLead() {
  const { t } = useTranslation();
  const [nth, setNth] = useState(0);
  return <Moment key={nth} start={NOBODY} source="in_person" typing over={<Button label={t('moment.scanInstead')} icon="scan" kind="soft" small onPress={() => router.replace('/scan')} testID="new-scan" />} onLeave={leave} onNext={() => setNth((n) => n + 1)} />;
}

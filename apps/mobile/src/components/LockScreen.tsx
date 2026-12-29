import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { unlock } from '@/lib/lock';
import { useColors } from '@/lib/theme';
import { LightBar } from './hero';
import { Glow } from './Stage';
import { Button, Text, VMark } from './ui';

/** Over everything while the app is locked; asks for the face or finger at once. */
export function LockScreen({ onUnlocked, onSignOut }: { onUnlocked: () => void; onSignOut: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    try {
      if (await unlock(t('lock.prompt'))) onUnlocked();
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void ask();
    // Once, as the lock shows.
  }, []);

  return (
    <View style={{ position: 'absolute', inset: 0, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16, zIndex: 100 }} testID="lock-screen">
      <Glow color={c.brand} />
      <LightBar />
      <View>
        <VMark size={72} color="#FFFFFF" />
      </View>
      <Text size="lg" weight="semibold" style={{ color: '#FFFFFF' }}>
        {t('lock.title')}
      </Text>
      <Button label={t('lock.unlock')} icon="lock" kind="white" onPress={ask} busy={busy} style={{ alignSelf: 'stretch' }} />
      <Button label={t('more.signOut')} kind="glass" onPress={onSignOut} />
    </View>
  );
}

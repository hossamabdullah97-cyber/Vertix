import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, Divider, Icon, ListItem, Notice, Screen, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';

/** Every workspace the person is in: the same ones as on the website. */
export default function Workspaces() {
  const { t } = useTranslation();
  const c = useColors();
  const { workspaces, workspace, switchTo, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** One's own, for whoever has only a company's. */
  async function makeOwn() {
    setBusy(true);
    setError(null);
    try {
      const made = await api<{ id: string }>('/orgs/personal', { method: 'POST' });
      await refresh();
      await switchTo(made.id);
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen edges={[]}>
      <Text tone="muted">{t('workspaces.body')}</Text>
      <Card padded={false}>
        {workspaces.map((w, i) => {
          const on = w.org.id === workspace?.org.id;
          const name = w.org.kind === 'PERSONAL' ? t('workspaces.personal') : w.org.name;
          return (
            <View key={w.org.id}>
              {i > 0 && <Divider />}
              <ListItem
                testID="workspace-option"
                title={name}
                subtitle={t(`roles.${w.role}`)}
                leading={<Avatar name={name} size={36} />}
                trailing={on ? <Icon name="check" size={18} color={c.accentText} /> : <View />}
                onPress={async () => {
                  if (!on) await switchTo(w.org.id);
                  router.back();
                }}
              />
            </View>
          );
        })}
      </Card>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {workspaces.some((w) => w.org.kind === 'PERSONAL' && w.role === 'OWNER') ? null : <Button kind="secondary" icon="user-plus" label={t('nav:switcher.createPersonal')} busy={busy} onPress={() => void makeOwn()} testID="workspace-own" />}
    </Screen>
  );
}

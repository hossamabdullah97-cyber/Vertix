import { Alert, Platform } from 'react-native';
import i18next from 'i18next';

/** Asks before something that cannot be taken back; true when they mean it. */
export function sure(title: string, yes: string, body?: string): Promise<boolean> {
  // eslint-disable-next-line no-alert
  if (Platform.OS === 'web') return Promise.resolve(window.confirm([title, body].filter(Boolean).join('\n')));
  return new Promise((done) =>
    Alert.alert(title, body, [
      { text: i18next.t('common.cancel'), style: 'cancel', onPress: () => done(false) },
      { text: yes, style: 'destructive', onPress: () => done(true) },
    ], { onDismiss: () => done(false) }),
  );
}

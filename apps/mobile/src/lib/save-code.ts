import { Platform, Share } from 'react-native';
import { WEB_BASE } from './config';

/**
 * A live card's code as a large picture, to print or send. The website draws
 * it: an iPhone shares the file itself; elsewhere the browser keeps it with the
 * phone's downloads, as this build has nothing that writes to them.
 */
export async function saveCode(slug: string): Promise<void> {
  const url = `${WEB_BASE}/c/${encodeURIComponent(slug)}/qr?save=1`;
  if (Platform.OS === 'ios') {
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const file = await File.downloadFileAsync(url, new File(Paths.cache, `qr-${slug}.png`), { idempotent: true });
    await Share.share({ url: file.uri });
    return;
  }
  const { openBrowserAsync } = require('expo-web-browser') as typeof import('expo-web-browser');
  await openBrowserAsync(url);
}

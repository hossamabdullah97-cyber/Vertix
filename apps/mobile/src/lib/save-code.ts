import { Platform, Share } from 'react-native';
import { WEB_BASE } from './config';

/**
 * A picture the website draws, kept: an iPhone shares the file itself;
 * elsewhere the browser keeps it with the phone's downloads, as this build has
 * nothing that writes to them. `path` asks for a file (`save=1`).
 */
export async function savePicture(path: string, name: string): Promise<void> {
  const url = `${WEB_BASE}${path}`;
  if (Platform.OS === 'ios') {
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const file = await File.downloadFileAsync(url, new File(Paths.cache, `${name}.png`), { idempotent: true });
    await Share.share({ url: file.uri });
    return;
  }
  const { openBrowserAsync } = require('expo-web-browser') as typeof import('expo-web-browser');
  await openBrowserAsync(url);
}

/** A live card's code as a large picture, to print or send. */
export const saveCode = (slug: string): Promise<void> => savePicture(`/c/${encodeURIComponent(slug)}/qr?save=1`, `qr-${slug}`);

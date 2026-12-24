import { Platform, Share } from 'react-native';

/**
 * A file made in the app, kept where the person says: the share sheet on an
 * iPhone, a folder of their choice on Android, the downloads in a browser.
 * False when they changed their mind.
 */
export async function saveFile(name: string, text: string, mime: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
  const { Directory, File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  if (Platform.OS === 'ios') {
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    file.write(text);
    return (await Share.share({ url: file.uri })).action !== Share.dismissedAction;
  }
  let folder;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (/cancel/i.test((e as Error).message)) return false;
    throw e;
  }
  folder.createFile(name, mime).write(text);
  return true;
}

import { Platform } from 'react-native';
import NfcManager, { Ndef, NfcTech, type TagEvent } from 'react-native-nfc-manager';

let started = false;

/** Whether this phone can read and write chips at all. */
export async function nfcSupported(): Promise<boolean> {
  try {
    return await NfcManager.isSupported();
  } catch {
    return false;
  }
}

/** Turned on in the phone's settings (an iPhone has no switch: always on). */
export async function nfcOn(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return await NfcManager.isEnabled();
  } catch {
    return true;
  }
}

/** Android's NFC settings, to turn it on there. */
export const openNfcSettings = () => NfcManager.goToNfcSetting().catch(() => false);

export interface Chip {
  uid: string;
  url: string | null;
}

/** What went wrong, told apart so the screen can say what to do about it. */
export type ChipProblem = 'cancelled' | 'read' | 'write';
export class ChipError extends Error {
  constructor(readonly problem: ChipProblem) {
    super(problem);
  }
}

function urlOf(tag: TagEvent): string | null {
  const payload = tag.ndefMessage?.[0]?.payload;
  if (!payload?.length) return null;
  try {
    return Ndef.uri.decodePayload(Uint8Array.from(payload));
  } catch {
    return null;
  }
}

/**
 * Waits for one chip and works on it while it stays at the phone: `work` gets
 * what was read and a way to write an address on it. `say` changes the words
 * on the iPhone's own NFC sheet, which covers the app meanwhile; `closing` is
 * what the sheet leaves with.
 */
export async function withChip<T>(alert: string, work: (chip: Chip, write: (url: string) => Promise<void>, say: (text: string) => void) => Promise<T>, closing?: string): Promise<T> {
  if (!started) {
    await NfcManager.start();
    started = true;
  }
  let seen = false;
  try {
    // A brand-new chip may never have been formatted; Android then offers only the second.
    const tech = await NfcManager.requestTechnology(Platform.OS === 'android' ? [NfcTech.Ndef, NfcTech.NdefFormatable] : NfcTech.Ndef, { alertMessage: alert });
    seen = true;
    const tag = await NfcManager.getTag();
    if (!tag?.id) throw new ChipError('read');
    const write = async (url: string) => {
      const bytes = Ndef.encodeMessage([Ndef.uriRecord(url)]);
      try {
        if (tech === NfcTech.NdefFormatable) await NfcManager.ndefFormatableHandlerAndroid.formatNdef(bytes);
        else await NfcManager.ndefHandler.writeNdefMessage(bytes);
      } catch {
        throw new ChipError('write');
      }
    };
    const say = (text: string) => {
      if (Platform.OS === 'ios') void NfcManager.setAlertMessageIOS(text).catch(() => undefined);
    };
    const done = await work({ uid: tag.id, url: urlOf(tag) }, write, say);
    if (closing) say(closing);
    return done;
  } catch (e) {
    // The library's own errors carry no words worth showing.
    if (e instanceof ChipError || (e as { status?: number }).status !== undefined) throw e;
    throw new ChipError(seen ? 'read' : 'cancelled');
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => undefined);
  }
}

export async function cancelNfc() {
  await NfcManager.cancelTechnologyRequest().catch(() => undefined);
}

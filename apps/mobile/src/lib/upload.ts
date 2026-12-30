import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import i18next from 'i18next';
import { api } from './api';
import { cropPhoto } from './crop';

export type ImageSource = 'camera' | 'library';
export interface Picked {
  uri: string;
  name: string;
  type: string;
  /** The part of it to keep, for the server to cut ("x,y,w,h", apps/api uploads/cut.ts). */
  crop?: string;
  /** The picture itself, when it was asked for: to show before it is sent. */
  data?: string;
}

/** The phone's own photo picker hands over only what is chosen, so it needs no permission; the camera does. */
const allowed = async (source: ImageSource) => source === 'library' || (await ImagePicker.requestCameraPermissionsAsync()).granted;
const pickedOf = (a: ImagePicker.ImagePickerAsset): Picked => {
  const type = a.mimeType ?? 'image/jpeg';
  return { uri: a.uri, type, name: a.fileName ?? `photo.${type === 'image/png' ? 'png' : 'jpg'}` };
};

/** A file on this phone sent as the website sends one. React Native's FormData takes it as its address; a browser needs the file itself. */
export async function sendFile(path: string, f: Picked): Promise<{ url: string }> {
  const form = new FormData();
  if (Platform.OS === 'web') form.append('file', await (await fetch(f.uri)).blob(), f.name);
  else form.append('file', { uri: f.uri, name: f.name, type: f.type } as unknown as Blob);
  return api<{ url: string }>(path, { method: 'POST', body: form });
}
/** Whether a picture chosen earlier is still where it was: the phone may clear its cache. */
export async function stillHere(f: Picked): Promise<boolean> {
  if (Platform.OS === 'web') return fetch(f.uri).then((r) => r.ok, () => false);
  if (!f.uri.startsWith('file:') || !requireOptionalNativeModule('FileSystem')) return true;
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(f.uri).exists;
}
export const uploadImage = async (f: Picked) => (await sendFile(f.crop ? `/uploads?crop=${f.crop}` : '/uploads', f)).url;

/**
 * A photo the person picks (or takes), cropped to the shape it goes in; null
 * when they changed their mind or refused access. An iPhone frames it itself;
 * on Android the app does (components/Cropper), where the phone's own way has
 * no more to say "done" with than a small word in a corner.
 */
export async function pickPhoto(source: ImageSource, aspect?: [number, number], withData = false): Promise<Picked | null> {
  if (!(await allowed(source))) return null;
  const frames = Platform.OS === 'android' && !!aspect;
  // Edited and below full quality, so iOS hands over a JPEG rather than HEIC (which the server does not take).
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: Platform.OS !== 'android', aspect, quality: withData ? 0.5 : 0.8, base64: frames || withData };
  const got = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  const a = got.canceled ? null : got.assets[0];
  if (!a) return null;
  const data = a.base64 ? `data:${a.mimeType ?? 'image/jpeg'};base64,${a.base64.replace(/^data:[^,]*,/, '')}` : undefined;
  if (!frames || !data) return { ...pickedOf(a), ...(withData ? { data } : {}) };
  const framed = await cropPhoto({ uri: a.uri, data, ratio: aspect[0] / aspect[1] });
  if (!framed) return null;
  const { cut, part } = framed;
  if (cut) return { ...fileFromData(cut, `photo-${Date.now()}.jpg`), ...(withData ? { data: cut } : {}) };
  return { ...pickedOf(a), ...(withData ? { data } : {}), crop: [part.x, part.y, part.w, part.h].map((v) => Math.max(0, Math.min(1, v)).toFixed(5)).join(',') };
}

export async function pickAndUpload(source: ImageSource, aspect: [number, number]): Promise<string | null> {
  const f = await pickPhoto(source, aspect);
  return f && uploadImage(f);
}

/** Photos from the phone, as many at once as are chosen, in that order. */
export async function pickPhotos(): Promise<Picked[]> {
  if (!(await allowed('library'))) return [];
  const got = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    quality: 0.7,
    // A JPEG on iOS, not HEIC.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return got.canceled ? [] : got.assets.map(pickedOf);
}

/** A logo as it is: not cropped, and a PNG stays one, so what is see-through in it stays so. */
export async function pickLogo(): Promise<(Picked & { data: string }) | null> {
  if (!(await allowed('library'))) return null;
  const got = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, base64: true, preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible });
  const a = got.canceled ? null : got.assets[0];
  if (!a) return null;
  const f = pickedOf(a);
  if ((a.fileSize ?? 0) > MAX_FILE) throw new Error(i18next.t('cardEditor:upload.tooLarge'));
  return { ...f, data: a.base64 ? `data:${f.type};base64,${a.base64.replace(/^data:[^,]*,/, '')}` : a.uri };
}

const MAX_FILE = 5 * 1024 * 1024;

/**
 * Whether this build can open the phone's files. Builds made before it was
 * added get the same code by update, and offer the file's link alone.
 */
export const canPickFiles = Platform.OS === 'web' || !!requireOptionalNativeModule('ExpoDocumentPicker');

/** A PDF from the phone's files, uploaded: where it is, and its own name. */
export async function pickAndUploadPdf(onStart?: () => void): Promise<{ url: string; name: string } | null> {
  // Loaded only where it is there: loading it is what fails on an older build.
  const DocumentPicker = require('expo-document-picker') as typeof import('expo-document-picker');
  const got = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  const f = got.canceled ? null : got.assets[0];
  if (!f) return null;
  if (f.mimeType && f.mimeType !== 'application/pdf') throw new Error(i18next.t('cardEditor:work.notPdf'));
  if ((f.size ?? 0) > MAX_FILE) throw new Error(i18next.t('cardEditor:work.pdfTooLarge'));
  onStart?.();
  const { url } = await sendFile('/uploads/files', { uri: f.uri, name: f.name, type: 'application/pdf' });
  return { url, name: f.name };
}

/** Something made on this phone (a data: address) as a file that can be sent. */
export function fileFromData(data: string, name: string): Picked {
  const type = /^data:([^;,]+)/.exec(data)?.[1] ?? 'image/png';
  if (Platform.OS === 'web' || !data.startsWith('data:') || !requireOptionalNativeModule('FileSystem')) return { uri: data, name, type };
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(data.slice(data.indexOf(',') + 1), { encoding: 'base64' });
  return { uri: file.uri, name, type };
}

const SHEETS = ['text/csv', 'text/comma-separated-values', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
/** An Excel or CSV file from the phone: its name, and ways to read it. Null when they changed their mind. */
export async function pickSheet(): Promise<{ name: string; bytes: () => Promise<ArrayBuffer>; text: () => Promise<string> } | null> {
  // Loaded only where it is there: loading it is what fails on an older build.
  const DocumentPicker = require('expo-document-picker') as typeof import('expo-document-picker');
  const got = await DocumentPicker.getDocumentAsync({ type: Platform.OS === 'web' ? ['.xlsx', '.csv'] : SHEETS, copyToCacheDirectory: true });
  const f = got.canceled ? null : got.assets[0];
  if (!f) return null;
  const { File } = f.file ? { File: null } : (require('expo-file-system') as typeof import('expo-file-system'));
  const file = f.file ?? new File!(f.uri);
  return { name: f.name, bytes: () => file.arrayBuffer(), text: () => file.text() };
}

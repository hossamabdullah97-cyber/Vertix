import { useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Image, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { pickPhoto, uploadImage, type ImageSource, type Picked } from '@/lib/upload';
import { useColors } from '@/lib/theme';
import { askWhere } from '../Sources';
import { Icon, Text, useFill } from '../ui';

/** Asks where a photo comes from: the camera, or the phone's photos. */
export function askSource(title: string, words: { camera: string; library: string; cancel: string }, then: (s: ImageSource) => void) {
  // A computer's browser has only files to offer.
  if (Platform.OS === 'web') return then('library');
  if (Platform.OS === 'ios') return ActionSheetIOS.showActionSheetWithOptions({ title, options: [words.camera, words.library, words.cancel], cancelButtonIndex: 2 }, (i) => i < 2 && then(i ? 'library' : 'camera'));
  askWhere(title, then);
}

/**
 * Picks a photo for a place on the card, uploads it, and hands back its address
 * (and where it is on this phone, for its colours). With `later` it is not sent
 * anywhere yet: the picture itself is handed back, with the file to send.
 */
export function usePhoto(title: string, aspect: [number, number] | undefined, onChange: (url: string, local: string, file?: Picked) => void, later = false) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const from = async (source: ImageSource) => {
    setProblem('');
    try {
      const f = await pickPhoto(source, aspect, later);
      if (!f) return;
      if (later) {
        const { data, ...file } = f;
        return onChange(data ?? f.uri, data ?? f.uri, file);
      }
      setBusy(true);
      onChange(await uploadImage(f), f.uri);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const open = () => !busy && askSource(title, { camera: t('editor.takePhoto'), library: t('editor.choosePhoto'), cancel: t('common.cancel') }, (s) => void from(s));
  /** Straight to the phone's photos, or to its camera, for a button that says which. */
  const library = () => void (!busy && from('library'));
  const camera = () => void (!busy && from('camera'));
  return { busy, problem, open, library, camera };
}

/** One picture of an entry: tapped to choose it, or to change it. */
export function PictureField({ label, value, onChange, size = 92 }: { label: string; value: string; onChange: (url: string) => void; size?: number }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const fill = useFill();
  const { busy, problem, open } = usePhoto(label, undefined, onChange);
  return (
    <View style={{ width: size }}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={value ? t('work.changePicture', { name: label }) : label} testID="work-picture" style={{ height: size, borderRadius: size < 60 ? 13 : 15, backgroundColor: fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        {busy ? <ActivityIndicator color={c.muted} /> : value ? <Image source={{ uri: value }} style={{ width: '100%', height: '100%' }} /> : <Icon name="camera" size={size < 60 ? 18 : 21} color={c.muted} />}
        {!value && !busy && size > 60 ? (
          <Text size="xs" tone="muted">
            {label}
          </Text>
        ) : null}
      </Pressable>
      {problem ? (
        <Text size="xs" tone="danger" style={{ marginTop: 4 }}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

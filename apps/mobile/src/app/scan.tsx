import { useEffect, useRef, useState } from 'react';
import { Animated, Image, KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { leave } from '@/components/Blue';
import { FullTop, GlassButton, LightBar } from '@/components/hero';
import { Rise, useLoop } from '@/components/motion';
import { SitePart, type CardReading } from '@/components/SitePart';
import { Avatar, Badge, Button, Field, Icon, Notice, OnTile, Row, Text } from '@/components/ui';
import { buzz } from '@/lib/haptic';
import { useConnection, write } from '@/lib/outbox';
import { useColors } from '@/lib/theme';

type State = { at: 'rest'; problem?: string } | { at: 'reading'; phase: 'loading' | 'reading' } | { at: 'found' } | { at: 'failed'; title: string; body: string };
const EMPTY = { name: '', title: '', company: '', phone: '', email: '', website: '' };
/** Longer than the slowest first reading, which fetches what it reads with. */
const TOO_LONG = 90_000;

/**
 * Someone's paper card, photographed and read into their details, then kept
 * as a lead. The website's own reader does the reading, on a page out of
 * sight: the card's QR code, then the server when it can, then the phone.
 */
export default function Scan() {
  const { t } = useTranslation();
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const [state, setState] = useState<State>({ at: 'rest' });
  const [photo, setPhoto] = useState<{ uri: string; data: string } | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [extra, setExtra] = useState('');
  const { online } = useConnection();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const enough = !!(form.name.trim() || form.phone.trim() || form.email.trim());

  async function take(from: 'camera' | 'library') {
    setError(null);
    // The photo picker hands over only what is chosen, and needs no permission.
    if (from === 'camera' && Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setState({ at: 'rest', problem: t('add.noPermission') });
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, base64: true };
    const got = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const asset = got.canceled ? null : got.assets[0];
    if (!asset?.base64) return;
    setPhoto({ uri: asset.uri, data: `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` });
    setState(online ? { at: 'reading', phase: 'loading' } : { at: 'failed', title: t('scan.failed'), body: t('scan.offline') });
  }

  // The camera is what this screen is for: it opens by itself, once.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || Platform.OS === 'web') return;
    opened.current = true;
    void take('camera');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reading = state.at === 'reading';
  useEffect(() => {
    if (!reading) return;
    const late = setTimeout(() => setState({ at: 'failed', title: t('scan.failed'), body: t('scan.offline') }), TOO_LONG);
    return () => clearTimeout(late);
  }, [reading, photo, t]);

  function done(r: CardReading) {
    if (!r.ok) {
      buzz('bad');
      return setState({ at: 'failed', title: t(r.error === 'notCard' ? 'scan.notCard' : 'scan.failed'), body: t('scan.failedBody') });
    }
    const x = r.contact;
    if (!x.name && !x.company && !x.phones.length && !x.emails.length) {
      buzz('bad');
      return setState({ at: 'failed', title: t('scan.failed'), body: t('scan.failedBody') });
    }
    buzz('done');
    setForm({ name: x.name ?? x.nameAlt ?? '', title: x.title ?? '', company: x.company ?? '', phone: x.phones[0] ?? '', email: x.emails[0] ?? '', website: x.website ?? '' });
    // What a lead has no place for goes in its note, so nothing on the card is lost.
    setExtra([x.name && x.nameAlt, ...x.phones.slice(1), ...x.emails.slice(1), x.address].filter(Boolean).join('\n'));
    setState({ at: 'found' });
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const { website, ...rest } = form;
      const note = [website.trim(), extra].filter(Boolean).join('\n');
      const body: Record<string, string> = { source: 'card_scan', ...(note ? { note } : {}) };
      for (const [k, v] of Object.entries(rest)) if (v.trim()) body[k] = v.trim();
      const res = await write<{ id: string }>('/leads', { method: 'POST', json: body });
      buzz('done');
      if (res.queued) {
        setForm(EMPTY);
        setPhoto(null);
        setState({ at: 'rest', problem: t('offline.leadKept') });
      } else router.replace(`/lead/${res.data.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const frame = { width: Math.min(width - 56, 360), height: Math.min(width - 56, 360) / 1.62 };
  const found = state.at === 'found';
  const who = form.name || form.company || form.email || form.phone;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: '#101216' }}>
      <LightBar />
      <FullTop title={t('scan.title')} onClose={leave} closeLabel={t('common.close')} action={state.at === 'reading' ? undefined : <GlassButton icon="image" label={t('scan.library')} onPress={() => void take('library')} testID="scan-library" />} />
      {/* Opened with the screen, so the reader is ready by the time there is a photo. */}
      <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SitePart
          path="/preview/reader"
          live={photo ? { photo: photo.data } : undefined}
          onMessage={(m) => {
            if (m.type === 'reading') setState((s) => (s.at === 'reading' ? { at: 'reading', phase: m.phase } : s));
            else if (m.type === 'read' && reading) done(m.result);
          }}
          style={{ width: 1, height: 1 }}
        />
      </View>

      <View style={{ flex: found ? undefined : 1, height: found ? Math.max(150, height * 0.3) : undefined, alignItems: 'center', justifyContent: 'center' }}>
        <Frame {...frame} scale={found ? Math.min(1, (Math.max(150, height * 0.3) - 40) / (frame.height + 36)) : 1} photo={photo?.uri} moving={reading} />
      </View>

      {found ? (
        <Rise style={{ flex: 1 }}>
          <OnTile.Provider value>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: c.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30 }} contentContainerStyle={{ padding: 20, paddingBottom: Math.max(bottom, 16) + 8, gap: 13 }}>
              <Row gap={13}>
                <Avatar name={who} size={54} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text size="lg" weight="semibold" numberOfLines={1}>
                    {who}
                  </Text>
                  <Text size="sm" tone="muted" numberOfLines={1}>
                    {t('scan.check')}
                  </Text>
                </View>
                <Badge label={t('scan.done')} tone="success" />
              </Row>
              {error ? <Notice tone="danger">{error}</Notice> : null}
              <Field label={t('add.name')} value={form.name} onChangeText={set('name')} testID="scan-name" />
              <Field label={t('add.phone')} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" testID="scan-phone" />
              <Field label={t('add.email')} value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" testID="scan-email" />
              <Field label={t('add.company')} value={form.company} onChangeText={set('company')} testID="scan-company" />
              <Field label={t('add.jobTitle')} value={form.title} onChangeText={set('title')} />
              {form.website ? <Field label={t('scan.website')} value={form.website} onChangeText={set('website')} autoCapitalize="none" style={{ textAlign: 'left' }} /> : null}
              <Row gap={10} style={{ marginTop: 4 }}>
                <Button label={t('scan.save')} onPress={save} busy={busy} disabled={!enough} style={{ flex: 1 }} testID="scan-save" />
                <Button label={t('scan.again')} kind="secondary" onPress={() => void take('camera')} testID="scan-again" />
              </Row>
            </ScrollView>
          </OnTile.Provider>
        </Rise>
      ) : (
        <View style={{ paddingHorizontal: 24, paddingBottom: Math.max(bottom, 18) + 14, gap: 10, minHeight: 230, justifyContent: 'flex-end' }}>
          <Text size="lg" weight="semibold" style={{ color: '#FFFFFF', textAlign: 'center' }} accessibilityLiveRegion="polite">
            {state.at === 'failed' ? state.title : reading ? t(`scan.${state.phase}`) : t('scan.hint')}
          </Text>
          <Text style={{ color: '#FFFFFF', opacity: 0.8, textAlign: 'center' }}>{state.at === 'failed' ? state.body : state.at === 'rest' && state.problem ? state.problem : t('scan.langs')}</Text>
          {!reading && (
            <View style={{ gap: 10, marginTop: 10 }}>
              <Button label={t(photo ? 'scan.again' : 'scan.take')} icon="camera" kind="white" onPress={() => void take('camera')} testID="scan-take" />
              <Button label={t('scan.type')} kind="glass" onPress={() => router.replace('/lead/new')} testID="scan-type" />
            </View>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** Four corners around where the card is, and a line of light going over it while it is read. */
function Frame({ width, height, scale, photo, moving }: { width: number; height: number; scale: number; photo?: string; moving: boolean }) {
  const corner = { position: 'absolute', width: 42, height: 42, borderColor: '#FFFFFF' } as const;
  return (
    <View style={{ width, height, transform: [{ scale }] }}>
      {photo ? (
        <Image source={{ uri: photo }} style={{ width, height, borderRadius: 12 }} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <View style={{ width, height, borderRadius: 12, backgroundColor: 'rgba(255, 255, 255, 0.06)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="id-card" size={64} color="rgba(255, 255, 255, 0.35)" />
        </View>
      )}
      <View style={[corner, { top: -16, start: -16, borderTopWidth: 4, borderStartWidth: 4, borderTopStartRadius: 22 }]} />
      <View style={[corner, { top: -16, end: -16, borderTopWidth: 4, borderEndWidth: 4, borderTopEndRadius: 22 }]} />
      <View style={[corner, { bottom: -16, start: -16, borderBottomWidth: 4, borderStartWidth: 4, borderBottomStartRadius: 22 }]} />
      <View style={[corner, { bottom: -16, end: -16, borderBottomWidth: 4, borderEndWidth: 4, borderBottomEndRadius: 22 }]} />
      {moving && <Beam travel={height - 4} />}
    </View>
  );
}

function Beam({ travel }: { travel: number }) {
  const at = useLoop(1300, { back: true, rest: 0.5 });
  return <Animated.View style={{ position: 'absolute', start: -10, end: -10, height: 3, borderRadius: 2, backgroundColor: '#5C8DFF', boxShadow: '0 0 18px 4px rgba(92, 141, 255, 0.7)', transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [2, travel] }) }] }} />;
}

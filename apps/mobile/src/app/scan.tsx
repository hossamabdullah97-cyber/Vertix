import { useEffect, useRef, useState } from 'react';
import { Animated, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { leave } from '@/components/Blue';
import { FullTop, GlassButton, LightBar } from '@/components/hero';
import { Rise, useLoop } from '@/components/motion';
import { cameraAllowed, LiveCamera, type Camera } from '@/components/LiveCamera';
import { SitePart, type CardReading } from '@/components/SitePart';
import { Avatar, Badge, Button, Field, Icon, Notice, OnTile, Row, Text } from '@/components/ui';
import { buzz, tick } from '@/lib/haptic';
import { useConnection, write } from '@/lib/outbox';
import { hasCamera } from '@/lib/phone';
import { personFromCode } from '@/lib/scan-code';
import { useColors } from '@/lib/theme';

type State = { at: 'rest'; problem?: string } | { at: 'reading'; phase: 'loading' | 'reading' } | { at: 'found' } | { at: 'failed'; title: string; body: string };
const EMPTY = { name: '', title: '', company: '', phone: '', email: '', website: '' };
/** Longer than the slowest first reading, which fetches what it reads with. */
const TOO_LONG = 90_000;

type Mode = 'paper' | 'code';

/**
 * Someone's details without typing them: the code on their phone or their
 * card, read as soon as it is seen, or their paper card, photographed and read, then kept as a lead. The website's own reader does the reading, on a page out of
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
    if (!hasCamera) return void take('camera');
    void cameraAllowed().then((ok) => (ok ? setLive(true) : setState({ at: 'rest', problem: t('add.noPermission') })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The camera inside the app, in builds that have it; else the phone's own.
  const [live, setLive] = useState(false);
  const { mode: asked } = useLocalSearchParams<{ mode?: Mode }>();
  const [mode, setMode] = useState<Mode>(asked === 'code' ? 'code' : 'paper');
  const [torch, setTorch] = useState(false);
  const [snapping, setSnapping] = useState(false);
  const camera = useRef<Camera>(null);
  const focused = useIsFocused();
  const seeing = live && focused && !photo && state.at === 'rest';
  const seen = useRef(false);

  async function snap() {
    if (snapping) return;
    setSnapping(true);
    try {
      const shot = await camera.current?.snap();
      if (!shot) return;
      setTorch(false);
      setPhoto(shot);
      setState(online ? { at: 'reading', phase: 'loading' } : { at: 'failed', title: t('scan.failed'), body: t('scan.offline') });
    } catch {
      setLive(false);
    } finally {
      setSnapping(false);
    }
  }

  async function code(text: string) {
    // The same code is seen many times a second.
    if (seen.current) return;
    seen.current = true;
    buzz('read');
    const contact = await personFromCode(text);
    setTorch(false);
    if (contact) done({ ok: true, contact }, true);
    else {
      setState({ at: 'rest', problem: t('scan.codeUnknown') });
      setTimeout(() => (seen.current = false), 1500);
    }
  }

  const again = () => {
    if (!hasCamera || !live) return void take('camera');
    seen.current = false;
    setPhoto(null);
    setForm(EMPTY);
    setExtra('');
    setError(null);
    setState({ at: 'rest' });
  };

  const reading = state.at === 'reading';
  useEffect(() => {
    if (!reading) return;
    const late = setTimeout(() => setState({ at: 'failed', title: t('scan.failed'), body: t('scan.offline') }), TOO_LONG);
    return () => clearTimeout(late);
  }, [reading, photo, t]);

  function done(r: CardReading, fromCode = false) {
    if (!r.ok) {
      buzz('bad');
      return setState({ at: 'failed', title: t(r.error === 'notCard' ? 'scan.notCard' : 'scan.failed'), body: t('scan.failedBody') });
    }
    const x = r.contact;
    if (!x.name && !x.company && !x.phones.length && !x.emails.length && !(fromCode && x.website)) {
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
      {seeing && <LiveCamera ref={camera} torch={torch} onCode={mode === 'code' ? (x) => void code(x) : undefined} onProblem={() => setLive(false)} />}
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
        <Frame {...frame} height={seeing && mode === 'code' ? frame.width * 0.78 : frame.height} width={seeing && mode === 'code' ? frame.width * 0.78 : frame.width} see={seeing} scale={found ? Math.min(1, (Math.max(150, height * 0.3) - 40) / (frame.height + 36)) : 1} photo={photo?.uri} moving={reading || (seeing && mode === 'code')} />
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
                <Button label={t('scan.again')} kind="secondary" onPress={again} testID="scan-again" />
              </Row>
            </ScrollView>
          </OnTile.Provider>
        </Rise>
      ) : (
        <View style={{ paddingHorizontal: 24, paddingBottom: Math.max(bottom, 18) + 14, gap: 10, minHeight: 230, justifyContent: 'flex-end' }}>
          {seeing && <Modes value={mode} onChange={setMode} />}
          <Text size="lg" weight="semibold" style={{ color: '#FFFFFF', textAlign: 'center' }} accessibilityLiveRegion="polite">
            {seeing && mode === 'code' ? t('scan.codeHint') : state.at === 'failed' ? state.title : reading ? t(`scan.${state.phase}`) : t('scan.hint')}
          </Text>
          <Text style={{ color: '#FFFFFF', opacity: 0.8, textAlign: 'center' }}>{state.at === 'failed' ? state.body : state.at === 'rest' && state.problem ? state.problem : t(seeing && mode === 'code' ? 'scan.codeBody' : 'scan.langs')}</Text>
          {seeing ? (
            <Row style={{ justifyContent: 'space-between', marginTop: 12, minHeight: 78 }}>
              <GlassButton icon="pen" label={t('scan.type')} onPress={() => router.replace('/lead/new')} testID="scan-type" />
              {mode === 'paper' ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('scan.snap')} onPress={() => void snap()} disabled={snapping} testID="scan-snap" style={({ pressed }) => ({ width: 78, height: 78, borderRadius: 39, borderWidth: 5, borderColor: '#FFFFFF', padding: 5, opacity: snapping ? 0.5 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
                  <View style={{ flex: 1, borderRadius: 30, backgroundColor: '#FFFFFF' }} />
                </Pressable>
              ) : null}
              <GlassButton icon="bolt" label={t(torch ? 'scan.torchOff' : 'scan.torchOn')} onPress={() => setTorch(!torch)} testID="scan-torch" />
            </Row>
          ) : !reading ? (
            <View style={{ gap: 10, marginTop: 10 }}>
              <Button label={t(photo ? 'scan.again' : 'scan.take')} icon="camera" kind="white" onPress={again} testID="scan-take" />
              <Button label={t('scan.type')} kind="glass" onPress={() => router.replace('/lead/new')} testID="scan-type" />
            </View>
          ) : null}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** What the camera is looking for. */
function Modes({ value, onChange }: { value: Mode; onChange: (m: Mode) => void }) {
  const { t } = useTranslation();
  return (
    <Row gap={0} style={{ alignSelf: 'center', backgroundColor: 'rgba(16, 18, 22, 0.55)', borderRadius: 17, padding: 4, marginBottom: 6 }}>
      {(['paper', 'code'] as const).map((m) => {
        const on = m === value;
        return (
          <Pressable
            key={m}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            testID={`scan-mode-${m}`}
            onPress={() => {
              tick();
              onChange(m);
            }}
            style={{ minHeight: 44, minWidth: 128, paddingHorizontal: 16, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#FFFFFF' : 'transparent' }}
          >
            <Text size="sm" weight={on ? 'semibold' : 'medium'} style={{ color: on ? '#10141C' : '#FFFFFF' }}>
              {t(`scan.mode.${m}`)}
            </Text>
          </Pressable>
        );
      })}
    </Row>
  );
}

/** Four corners around where the card is, and a line of light going over it while it is read. */
function Frame({ width, height, scale, photo, moving, see = false }: { width: number; height: number; scale: number; photo?: string; moving: boolean; /** The camera shows through it. */ see?: boolean }) {
  const corner = { position: 'absolute', width: 42, height: 42, borderColor: '#FFFFFF' } as const;
  return (
    <View style={{ width, height, transform: [{ scale }] }}>
      {photo ? (
        <Image source={{ uri: photo }} style={{ width, height, borderRadius: 12 }} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : see ? null : (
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

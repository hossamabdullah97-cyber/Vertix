import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import QRCode from 'react-native-qrcode-svg';
import { useTranslation } from 'react-i18next';
import { ConnectionBar } from '@/components/ConnectionBar';
import { Button, Card, Empty, Field, Icon, Loading, Notice, PageTitle, Row, Text } from '@/components/ui';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import { ltr } from '@/lib/card-editor';
import { cardName, cardUrl } from '@/lib/cards';
import { useConnection, write } from '@/lib/outbox';
import { useSession } from '@/lib/session';
import { fonts, radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

interface Scanned {
  name: string | null;
  title: string | null;
  company: string | null;
  emails: string[];
  phones: string[];
  website: string | null;
}

type Mode = 'qr' | 'number';
const EMPTY = { name: '', phone: '', email: '', company: '', title: '', note: '' };

/**
 * Meeting someone: one's own code for them to scan, their paper card read by
 * the camera, or their details typed in. The code comes first, since the
 * phone is usually already in the hand.
 */
export default function Meet() {
  const { t } = useTranslation();
  const c = useColors();
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'number' ? 'number' : 'qr');
  useEffect(() => {
    if (params.mode) setMode(params.mode === 'number' ? 'number' : 'qr');
  }, [params.mode]);
  const scan = useApi<{ available: boolean }>('/leads/scan');
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState<'save' | 'scan' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [read, setRead] = useState(false);
  /** The last lead was kept on the phone, to be sent once there is a connection. */
  const [kept, setKept] = useState(false);
  const { pending } = useConnection();
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const enough = !!(form.name.trim() || form.phone.trim() || form.email.trim());

  async function readCard(source: 'camera' | 'library') {
    setError(null);
    setMode('number');
    const ask = source === 'camera' ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
    if (Platform.OS !== 'web' && !(await ask()).granted) {
      setError(t('add.noPermission'));
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
    const picked = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    setBusy('scan');
    try {
      const body = new FormData();
      if (Platform.OS === 'web') body.append('file', await (await fetch(asset.uri)).blob(), 'card.jpg');
      else body.append('file', { uri: asset.uri, name: asset.fileName ?? 'card.jpg', type: asset.mimeType ?? 'image/jpeg' } as unknown as Blob);
      const found = await api<Scanned>('/leads/scan', { method: 'POST', body });
      setForm((f) => ({
        ...f,
        name: found.name ?? f.name,
        company: found.company ?? f.company,
        title: found.title ?? f.title,
        email: found.emails[0] ?? f.email,
        phone: found.phones[0] ?? f.phone,
      }));
      setRead(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!enough) return;
    setBusy('save');
    setError(null);
    setKept(false);
    try {
      const body: Record<string, string> = { source: read ? 'card_scan' : 'in_person' };
      for (const [k, v] of Object.entries(form)) if (v.trim()) body[k] = v.trim();
      const res = await write<{ id: string }>('/leads', { method: 'POST', json: body });
      setForm(EMPTY);
      setRead(false);
      // No connection: ready for the next person, the lead goes out later.
      if (res.queued) setKept(true);
      else router.push(`/lead/${res.data.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const ways = [
    { key: 'qr', icon: 'qr', label: t('add.modes.qr'), on: mode === 'qr', go: () => setMode('qr') },
    ...(scan.data?.available ? [{ key: 'card', icon: 'camera', label: t('add.modes.card'), on: false, go: () => void readCard('camera') }] : []),
    { key: 'number', icon: 'user-plus', label: t('add.modes.number'), on: mode === 'number', go: () => setMode('number') },
  ];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.canvas }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 28, gap: 18, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <PageTitle title={t('add.title')} />
          <ConnectionBar />
          {mode === 'qr' ? (
            <MyCode />
          ) : (
            <>
              <Text tone="muted" style={{ marginTop: -10 }}>
                {read ? t('add.scanned') : t('add.subtitle')}
              </Text>
              {kept ? <Notice tone="success">{pending ? t('offline.leadKept') : t('offline.leadSent')}</Notice> : null}
              {error ? <Notice tone="danger">{error}</Notice> : null}
              {busy === 'scan' ? (
                <Card style={{ alignItems: 'center', gap: 8 }}>
                  <Loading />
                  <Text>{t('add.reading')}</Text>
                </Card>
              ) : null}
              <View style={{ gap: 14 }}>
                <Field label={t('add.name')} value={form.name} onChangeText={set('name')} autoComplete="name" testID="add-name" />
                <Field label={t('add.phone')} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" testID="add-phone" />
                <Field label={t('add.email')} value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" testID="add-email" />
                <Field label={t('add.company')} value={form.company} onChangeText={set('company')} testID="add-company" />
                <Field label={t('add.jobTitle')} value={form.title} onChangeText={set('title')} />
                <Field label={t('add.note')} value={form.note} onChangeText={set('note')} multiline style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: 14 }} hint={t('add.noteHint')} />
              </View>
              <Button label={t('add.save')} icon="user-plus" onPress={save} busy={busy === 'save'} disabled={!enough} testID="add-save" />
              {scan.data?.available && <Button label={t('add.choosePhoto')} kind="ghost" icon="image" onPress={() => readCard('library')} disabled={busy === 'scan'} />}
            </>
          )}
        </ScrollView>
        <Row gap={10} style={{ paddingHorizontal: 18, paddingVertical: 12 }}>
          {ways.map((x) => (
            <Pressable
              key={x.key}
              testID={x.key === 'card' ? 'add-scan' : `add-mode-${x.key}`}
              accessibilityRole="button"
              accessibilityState={{ selected: x.on }}
              onPress={x.go}
              style={({ pressed }) => ({ flex: 1, minHeight: 66, borderRadius: 18, backgroundColor: x.on ? c.accent : c.surface, alignItems: 'center', justifyContent: 'center', gap: 4, opacity: pressed ? 0.8 : 1 })}
            >
              <Icon name={x.icon} size={21} color={x.on ? c.onAccent : c.ink} />
              <Text size="sm" weight="medium" tone={x.on ? 'onAccent' : 'ink'} numberOfLines={1}>
                {x.label}
              </Text>
            </Pressable>
          ))}
        </Row>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** One's own card as a code, large enough to scan across a table; the last card shown is the one it opens on. */
function MyCode() {
  const { t } = useTranslation();
  const c = useColors();
  const { me } = useSession();
  const cards = useApi<FullCard[]>('/cards');
  const [picked, setPicked] = useState<string | null>(null);
  const live = (cards.data ?? []).filter((x) => x.isPublished);
  const card = live.find((x) => x.id === picked) ?? live.find((x) => x.ownerId === me?.id) ?? live[0];

  if (cards.loading && !cards.data) return <Loading />;
  if (!card)
    return (
      <Card padded={false}>
        <Empty icon="qr" title={t('add.noCardTitle')} body={t('add.noCardBody')} action={<Button label={t('cards.title')} onPress={() => router.push('/cards')} style={{ marginTop: 8 }} />} />
      </Card>
    );
  const url = cardUrl(card.slug);
  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <Text tone="muted" style={{ textAlign: 'center' }}>
        {t('add.qrHint')}
      </Text>
      <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: 22 }}>
        <View style={{ backgroundColor: '#fff', padding: 16, borderRadius: 20 }} testID="meet-qr">
          <QRCode value={`${url}?via=qr`} size={236} color="#14171C" backgroundColor="#FFFFFF" ecl="M" />
        </View>
      </View>
      <Text size="xl" weight="semibold" style={{ textAlign: 'center' }}>
        {cardName(card)}
      </Text>
      <Text size="sm" tone="muted" numberOfLines={1} style={{ marginTop: -10 }}>
        {ltr(url.replace(/^https?:\/\//, ''))}
      </Text>
      {live.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ alignSelf: 'stretch', flexGrow: 0 }}>
          {live.map((x) => {
            const on = x.id === card.id;
            return (
              <Pressable key={x.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPicked(x.id)} style={{ paddingHorizontal: 15, minHeight: 42, justifyContent: 'center', borderRadius: 13, backgroundColor: on ? c.ink : c.surface }}>
                <Text style={{ color: on ? c.canvas : c.ink, fontFamily: on ? fonts.medium : fonts.regular, fontSize: 14 }}>{cardName(x)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <Button label={t('card.share')} icon="send" kind="secondary" onPress={() => void Share.share({ message: url, url })} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}

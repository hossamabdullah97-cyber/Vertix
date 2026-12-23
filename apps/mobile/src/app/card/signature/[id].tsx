import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { SignaturePreview } from '@/components/SignaturePreview';
import { Button, Card, Loading, Notice, Row, Screen, Segmented, Text, Toggle } from '@/components/ui';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import { WEB_BASE } from '@/lib/config';
import { useWorkspaceFromLink } from '@/lib/session';
import type { EditorOrg } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { previewVersion } from '@/web/card-preview';
import { brandOf, buildProfile } from '@/web/profile';
import { teamLookOf, withTeamLook } from '@/web/shared';
import { readSignatureOptions, SIGNATURE_DEFAULT, SIGNATURE_LAYOUTS, SIGNATURE_PARTS, signatureData, signatureHas, signatureHtml, signatureText, type SignatureLayout, type SignatureOptions, type SignaturePart, type SignaturePicture } from '@/web/signature';

const APPS = ['gmail', 'outlook', 'iphone'] as const;
type MailApp = (typeof APPS)[number];
const KEPT = 'vertex_signature';
/** The parts the short shape has no room for. */
const WITH_PICTURES: SignaturePart[] = ['photo', 'logo', 'socials'];

/** The first of these addresses that opens as a picture, with its size. */
async function firstPicture(...addresses: string[]): Promise<SignaturePicture | null> {
  for (const src of addresses.filter(Boolean)) {
    const got = await new Promise<SignaturePicture | null>((done) => Image.getSize(src, (width, height) => done({ src, width: width || 1, height: height || 1 }), () => done(null)));
    if (got) return got;
  }
  return null;
}

/** A card as a signature for its owner's email: how it looks, what it shows, and where to paste it (apps/web/app/cards/[id]/signature). */
export default function Signature() {
  const { id, org: link } = useLocalSearchParams<{ id: string; org?: string }>();
  const inWorkspace = useWorkspaceFromLink(link);
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const [card, setCard] = useState<FullCard | null>(null);
  const [org, setOrg] = useState<EditorOrg | null>(null);
  const [error, setError] = useState('');
  const [lang, setLang] = useState<'ar' | 'en' | null>(null);
  const [options, setOptions] = useState<SignatureOptions>(SIGNATURE_DEFAULT);
  const [pictures, setPictures] = useState<{ photo: string; logo: SignaturePicture | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [app, setApp] = useState<MailApp>('gmail');

  useEffect(() => {
    void AsyncStorage.getItem(KEPT).then((v) => setOptions(readSignatureOptions(v)), () => undefined);
  }, []);
  useEffect(() => {
    if (!inWorkspace) return;
    // Together: a signature shown before the company's look arrives would be another one.
    void Promise.all([api<FullCard>(`/cards/${id}`), api<EditorOrg>('/orgs/current').catch(() => null)]).then(
      ([x, o]) => {
        setOrg(o);
        setCard(x);
      },
      (e: Error) => setError(e.message),
    );
  }, [id, inWorkspace]);

  const profile = useMemo(() => {
    if (!card) return null;
    const shown = withTeamLook<Record<string, unknown> | null, Record<string, unknown> | null>({ theme: card.theme, vcardData: card.vcardData }, org && org.kind !== 'PERSONAL' ? org.branding : null);
    return buildProfile({ slug: card.slug, ...shown, sections: card.sections ?? [], actions: (card.actions ?? []).filter((a) => a.isActive), paymentLinks: [], brand: org ? brandOf(org) : null, viewLang: lang ?? undefined });
  }, [card, org, lang]);
  const live = card?.isPublished === true;
  const version = profile ? `${previewVersion(profile)}-${profile.lang}-${live}` : '';
  useEffect(() => {
    if (!profile || !version) return;
    let on = true;
    const face = `${WEB_BASE}/c/${encodeURIComponent(profile.slug)}/face?v=${version}`;
    // From the card's own address; where it can't give them (a draft, a passcode), the files themselves.
    void Promise.all([firstPicture(live ? `${face}&lang=${profile.lang}` : '', profile.avatar), firstPicture(live && profile.brand?.logo ? `${face}&of=logo` : '', profile.brand?.logo ?? '')]).then(([photo, logo]) => on && setPictures({ photo: photo?.src ?? '', logo }));
    return () => {
      on = false;
    };
  }, [profile, version, live]);

  const data = useMemo(() => (profile && pictures ? signatureData(profile, card?.vcardData ?? {}, WEB_BASE, pictures) : null), [profile, pictures, card]);
  const html = data ? signatureHtml(data, options) : '';
  const has = data ? signatureHas(data) : null;
  const locks = teamLookOf(org?.kind === 'PERSONAL' ? null : org?.branding)?.locks;
  const choose = (next: SignatureOptions) => {
    setOptions(next);
    setCopied(false);
    void AsyncStorage.setItem(KEPT, JSON.stringify(next)).catch(() => undefined);
  };
  const copy = async () => {
    if (!data) return;
    // With its looks where the phone's clipboard takes them, else its words.
    const ok = await Clipboard.setStringAsync(html, { inputFormat: Clipboard.StringFormat.HTML }).catch(() => false);
    if (ok === false) await Clipboard.setStringAsync(signatureText(data, options));
    setCopied(true);
  };
  const publish = async () => {
    setPublishing(true);
    setError('');
    try {
      const next = await api<FullCard>(`/cards/${id}`, { method: 'PATCH', json: { isPublished: true } });
      setCard((x) => x && { ...x, isPublished: next.isPublished, slug: next.slug });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPublishing(false);
    }
  };
  const head = (words: string) => (
    <Text size="lg" weight="semibold" accessibilityRole="header">
      {words}
    </Text>
  );

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('signature.title') }} />
      <Text tone="muted">{t('signature.intro')}</Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <View style={{ borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: '#FFFFFF', overflow: 'hidden', minHeight: 220 }} testID="signature-preview">
        {data && profile ? <SignaturePreview html={html} lang={profile.lang} /> : error ? null : <Loading />}
      </View>
      {card && !live ? (
        <Card style={{ gap: 12 }}>
          <Text weight="semibold">{t('signature.draftTitle')}</Text>
          <Text tone="muted">{t('signature.draftBody')}</Text>
          <Button busy={publishing} label={t('signature.publish')} onPress={() => void publish()} />
        </Card>
      ) : (
        <Button icon={copied ? 'check' : 'copy'} label={t(copied ? 'signature.copied' : 'signature.copy')} disabled={!data} onPress={() => void copy()} testID="signature-copy" />
      )}

      <Card style={{ gap: 16 }}>
        {head(t('signature.layout'))}
        <Row gap={8}>
          {SIGNATURE_LAYOUTS.map((l) => (
            <Pressable key={l} onPress={() => choose({ ...options, layout: l })} accessibilityRole="radio" accessibilityState={{ checked: options.layout === l }} testID={`signature-${l}`} style={{ flex: 1, borderRadius: 16, backgroundColor: c.canvas, borderWidth: 2, borderColor: options.layout === l ? c.accent : c.canvas, alignItems: 'center', gap: 8, paddingTop: 12, paddingBottom: 10 }}>
              <Shape layout={l} />
              <Text size="sm" weight={options.layout === l ? 'semibold' : 'regular'}>
                {t(`signature.layouts.${l}`)}
              </Text>
            </Pressable>
          ))}
        </Row>
        {profile && profile.langs.length > 1 && (
          <>
            {head(t('signature.language'))}
            <Segmented value={profile.lang} options={profile.langs.map((l) => ({ value: l, label: t(`signature.languages.${l}`) }))} onChange={(l) => (setLang(l), setCopied(false))} />
          </>
        )}
        {head(t('signature.show'))}
        <View>
          {SIGNATURE_PARTS.filter((p) => has?.[p] && !(options.layout === 'line' && WITH_PICTURES.includes(p))).map((p) => (
            <Row key={p} style={{ minHeight: 54, justifyContent: 'space-between' }}>
              <Text style={{ flex: 1 }}>{t(`signature.parts.${p}`)}</Text>
              <Toggle value={options.show[p]} label={t(`signature.parts.${p}`)} onChange={(on) => choose({ ...options, show: { ...options.show, [p]: on } })} />
            </Row>
          ))}
        </View>
        {has && !has.phone && !has.email && (
          <Pressable onPress={() => router.push({ pathname: '/card/edit/[id]', params: { id, open: 'apps' } })} accessibilityRole="button">
            <Text tone="accent">{t('signature.addContacts')}</Text>
          </Pressable>
        )}
        {(locks?.logo || locks?.colors) && (
          <Text size="sm" tone="muted">
            {t('signature.team')}
          </Text>
        )}
      </Card>

      <Card style={{ gap: 16 }}>
        {head(t('signature.how'))}
        <Segmented value={app} options={APPS.map((a) => ({ value: a, label: t(`signature.apps.${a}`) }))} onChange={setApp} />
        {(['1', '2', '3', '4'] as const).map((n) => (
          <Row key={`${app}${n}`} gap={12} align="flex-start">
            <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text size="sm" weight="semibold" tone="onAccent">
                {n}
              </Text>
            </View>
            <Text style={{ flex: 1 }}>{t(`signature.steps.${app}.${n}`)}</Text>
          </Row>
        ))}
        {app !== 'iphone' && (
          <>
            <Text size="sm" tone="muted">
              {t('signature.phoneBody')}
            </Text>
            <Button kind="secondary" icon="send" label={t('signature.send')} onPress={() => void Linking.openURL(`mailto:?subject=${encodeURIComponent(t('signature.title'))}&body=${encodeURIComponent(`${WEB_BASE}/cards/${id}/signature`)}`)} />
          </>
        )}
        <Text size="sm" tone="muted">
          {t('signature.changes')}
        </Text>
      </Card>
    </Screen>
  );
}

/** Each shape in small. */
function Shape({ layout }: { layout: SignatureLayout }) {
  const c = useColors();
  const line = (width: `${number}%`, strong = false) => <View style={{ width, height: 4, borderRadius: 2, backgroundColor: strong ? c.muted : c.lineStrong }} />;
  const face = (size: number) => <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.accent }} />;
  const box = { height: 44, width: 72, justifyContent: 'center', gap: 6 } as const;
  if (layout === 'line')
    return (
      <View style={box}>
        {line('80%', true)}
        {line('100%')}
      </View>
    );
  if (layout === 'side')
    return (
      <Row gap={8} style={{ height: 44, width: 72 }}>
        {face(24)}
        <View style={{ flex: 1, gap: 6, borderStartWidth: 2, borderStartColor: c.accent, paddingStart: 6 }}>
          {line('90%', true)}
          {line('70%')}
          {line('80%')}
        </View>
      </Row>
    );
  return (
    <View style={box}>
      <Row gap={6}>
        {face(16)}
        <View style={{ flex: 1 }}>{line('80%', true)}</View>
      </Row>
      {line('100%')}
      {line('60%')}
    </View>
  );
}

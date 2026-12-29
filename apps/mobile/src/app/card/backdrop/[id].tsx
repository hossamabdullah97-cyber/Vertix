import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, Share, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/Toast';
import { Button, Card, Loading, Notice, Row, Screen, Segmented, Text, Toggle } from '@/components/ui';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import { WEB_BASE } from '@/lib/config';
import { savePicture } from '@/lib/save-code';
import { useWorkspaceFromLink } from '@/lib/session';
import type { EditorOrg } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { BACKDROP_DEFAULT, BACKDROP_PARTS, BACKDROP_PERSON, backdropPath, backdropStyles, backdropVersion, readBackdropOptions, type BackdropOptions, type BackdropPart, type BackdropStyle } from '@/web/backdrop';
import { brandOf, buildProfile } from '@/web/profile';
import { teamLookOf, withTeamLook } from '@/web/shared';

const APPS = ['zoom', 'meet', 'teams'] as const;
type CallApp = (typeof APPS)[number];
const KEPT = 'vertex_backdrop';

/** A card as what stands behind its owner in video calls: made here, mostly used on a computer (apps/web/app/cards/[id]/backdrop). */
export default function Backdrop() {
  const { id, org: link } = useLocalSearchParams<{ id: string; org?: string }>();
  const inWorkspace = useWorkspaceFromLink(link);
  const { t } = useTranslation('cardEditor');
  const [card, setCard] = useState<FullCard | null>(null);
  const [org, setOrg] = useState<EditorOrg | null>(null);
  const [error, setError] = useState('');
  const [lang, setLang] = useState<'ar' | 'en' | null>(null);
  const [options, setOptions] = useState<BackdropOptions>(BACKDROP_DEFAULT);
  const [publishing, setPublishing] = useState(false);
  const [app, setApp] = useState<CallApp>('zoom');

  useEffect(() => {
    void AsyncStorage.getItem(KEPT).then((v) => setOptions(readBackdropOptions(v)), () => undefined);
  }, []);
  useEffect(() => {
    if (!inWorkspace) return;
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
  const styles = profile ? backdropStyles(profile) : [];
  const chosen: BackdropOptions = styles.includes(options.style) ? options : { ...options, style: BACKDROP_DEFAULT.style };
  const as = profile ? { lang: profile.lang, v: backdropVersion(profile) } : {};
  const file = profile ? backdropPath(profile.slug, chosen, { ...as, save: true }) : '';
  const has: Record<BackdropPart, boolean> = { logo: !!profile?.brand?.logo, job: !!(profile?.title || profile?.company || profile?.brand?.name), link: true };
  const locks = teamLookOf(org?.kind === 'PERSONAL' ? null : org?.branding)?.locks;

  const choose = (next: BackdropOptions) => {
    setOptions(next);
    void AsyncStorage.setItem(KEPT, JSON.stringify(next)).catch(() => undefined);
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
      <Stack.Screen options={{ title: t('backdrop.title') }} />
      <Text tone="muted">{t('backdrop.intro')}</Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {!error && <InCall key={live ? 'live' : 'draft'} src={profile && live ? `${WEB_BASE}${backdropPath(profile.slug, chosen, { ...as, width: 1080 })}` : ''} alt={t('backdrop.alt', { name: profile?.name ?? '' })} color={profile?.accent} waiting={!card} />}
      {profile && (
        <Row gap={8} align="stretch">
          {styles.map((s) => (
            <Look key={s} style={s} label={t(`backdrop.styles.${s}`)} on={chosen.style === s} color={profile.accent} photo={profile.coverImage} rtl={(profile.lang === 'ar') !== options.swap} onPress={() => choose({ ...options, style: s })} />
          ))}
        </Row>
      )}
      {card && !live ? (
        <Card style={{ gap: 12 }}>
          <Text weight="semibold">{t('signature.draftTitle')}</Text>
          <Text tone="muted">{t('backdrop.draftBody')}</Text>
          <Button busy={publishing} label={t('signature.publish')} onPress={() => void publish()} testID="backdrop-publish" />
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          <Button icon="monitor" label={t('backdrop.toComputer')} disabled={!profile} onPress={() => void Share.share({ message: `${WEB_BASE}${file}`, url: `${WEB_BASE}${file}` }).catch(() => undefined)} testID="backdrop-send" />
          <Button kind="secondary" icon="download" label={t('backdrop.save')} disabled={!profile} onPress={() => void savePicture(file, `background-${card?.slug}`).catch(() => toast(t('backdrop.failed')))} testID="backdrop-save" />
        </View>
      )}

      <Card style={{ gap: 16 }}>
        {profile && profile.langs.length > 1 && (
          <>
            {head(t('signature.language'))}
            <Segmented value={profile.lang} options={profile.langs.map((l) => ({ value: l, label: t(`signature.languages.${l}`) }))} onChange={setLang} />
          </>
        )}
        {head(t('backdrop.show'))}
        <View>
          {BACKDROP_PARTS.filter((p) => has[p]).map((p) => (
            <Row key={p} style={{ minHeight: 54, justifyContent: 'space-between' }}>
              <Text style={{ flex: 1 }}>{t(`backdrop.parts.${p}`)}</Text>
              <Toggle value={!options.hide.includes(p)} label={t(`backdrop.parts.${p}`)} onChange={(on) => choose({ ...options, hide: on ? options.hide.filter((x) => x !== p) : [...options.hide, p] })} testID={`backdrop-part-${p}`} />
            </Row>
          ))}
          <Row style={{ minHeight: 54, justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text>{t('backdrop.swap')}</Text>
              <Text size="sm" tone="muted">
                {t('backdrop.swapHint')}
              </Text>
            </View>
            <Toggle value={options.swap} label={t('backdrop.swap')} onChange={(swap) => choose({ ...options, swap })} testID="backdrop-swap" />
          </Row>
        </View>
        {(locks?.logo || locks?.colors) && (
          <Text size="sm" tone="muted">
            {t('signature.team')}
          </Text>
        )}
      </Card>

      <Card style={{ gap: 16 }}>
        {head(t('backdrop.how'))}
        <Segmented value={app} options={APPS.map((a) => ({ value: a, label: t(`backdrop.apps.${a}`) }))} onChange={setApp} />
        {(['1', '2', '3', '4'] as const).map((n) => (
          <Step key={`${app}${n}`} n={n} words={t(`backdrop.steps.${app}.${n}`)} />
        ))}
        <Text size="sm" tone="muted">
          {t('backdrop.mirrored')}
        </Text>
        <Text size="sm" tone="muted">
          {t('backdrop.changes')}
        </Text>
      </Card>
    </Screen>
  );
}

function Step({ n, words }: { n: string; words: string }) {
  const c = useColors();
  return (
    <Row gap={12} align="flex-start">
      <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Text size="sm" weight="semibold" tone="onAccent">
          {n}
        </Text>
      </View>
      <Text style={{ flex: 1 }}>{words}</Text>
    </Row>
  );
}

/** The picture with someone in front of it. The one before stays until the next has arrived. */
function InCall({ src, alt, color, waiting }: { src: string; alt: string; color?: string; waiting: boolean }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const [shown, setShown] = useState('');
  const [failed, setFailed] = useState('');
  const [again, setAgain] = useState(0);
  const missing = !!src && failed === src;
  const busy = waiting || (!!src && !shown && !missing);
  return (
    <View accessible={!missing} accessibilityRole={missing ? undefined : 'image'} accessibilityLabel={missing ? undefined : alt} style={{ aspectRatio: 16 / 9, borderRadius: 20, overflow: 'hidden', backgroundColor: busy || missing ? c.surface : color }} testID="backdrop-preview">
      {[...new Set([shown, missing ? '' : src])].filter(Boolean).map((uri) => (
        <Image key={`${uri}${again}`} source={{ uri }} onLoad={() => setShown(uri)} onError={() => setFailed(uri)} fadeDuration={0} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: uri === shown ? 1 : 0 }]} />
      ))}
      {!missing && (
        <Svg width="100%" height="100%" viewBox="0 0 1920 1080" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="person" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#C3CAD6" />
              <Stop offset="1" stopColor="#8F99AA" />
            </LinearGradient>
          </Defs>
          <Path d={BACKDROP_PERSON} fill="url(#person)" />
        </Svg>
      )}
      {busy && (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'flex-start', paddingTop: 12 }]}>
          <Loading />
        </View>
      )}
      {missing && (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: 12 }]}>
          <Text>{t('backdrop.failed')}</Text>
          <Button kind="secondary" label={t('backdrop.retry')} onPress={() => (setFailed(''), setAgain((n) => n + 1))} />
        </View>
      )}
    </View>
  );
}

/** Each look in small: the name's lines on one side, the code on the other. */
function Look({ style, label, on, color, photo, rtl, onPress }: { style: BackdropStyle; label: string; on: boolean; color: string; photo: string; rtl: boolean; onPress: () => void }) {
  const c = useColors();
  const ink = style === 'light' ? '#10141C' : '#FFFFFF';
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} testID={`backdrop-${style}`} style={{ flex: 1, borderRadius: 16, backgroundColor: c.surface, borderWidth: 2, borderColor: on ? c.accent : c.surface, alignItems: 'center', gap: 8, padding: 6, paddingBottom: 10 }}>
      <View style={{ alignSelf: 'stretch', aspectRatio: 16 / 10, borderRadius: 10, borderWidth: 1, borderColor: c.line, overflow: 'hidden', backgroundColor: { color, light: '#EDF0F5', dark: '#141822', photo: '#3A4252' }[style] }}>
        {style === 'photo' && <Image source={{ uri: photo }} blurRadius={3} style={[StyleSheet.absoluteFill, { opacity: 0.6 }]} />}
        <Row align="flex-start" style={{ justifyContent: 'space-between', padding: 7, direction: rtl ? 'rtl' : 'ltr' }}>
          <View style={{ gap: 4 }}>
            <View style={{ width: 24, height: 4, borderRadius: 2, backgroundColor: ink }} />
            <View style={{ width: 16, height: 3, borderRadius: 2, backgroundColor: ink, opacity: 0.6 }} />
          </View>
          <View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: '#FFFFFF', padding: 3 }}>
            <View style={{ flex: 1, borderRadius: 2, backgroundColor: color }} />
          </View>
        </Row>
      </View>
      <Text size="sm" weight={on ? 'semibold' : 'regular'} style={{ textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

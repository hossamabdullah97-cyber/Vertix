import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import type { CardAction, FullCard } from '@/lib/card-editor';
import { WEB_BASE } from '@/lib/config';
import { currentLang } from '@/lib/i18n';
import { useKeepInSight } from '@/lib/keep-in-sight';
import { useSession } from '@/lib/session';
import { useStudio } from '@/lib/studio';
import { radius, useColors } from '@/lib/theme';
import { CARD_COLORS, READY_COVERS, readyCoverOf, readyCoverThumb, readyCoverUrl, sameColor, withCover } from '@/web/covers';
import { configFor, FIRST_APPS, kindByKey, quickByDefault, shortName, valueProblem, type LinkKind } from '@/web/link-kinds';
import { BrandTile } from '../BrandTile';
import { LivePreview } from '../LivePreview';
import { useLogoReader } from '../LogoReader';
import { ShareCard } from '../ShareCard';
import { Button, Field, Icon, Notice, Row, Segmented, Text } from '../ui';
import { Composer } from './AppsPane';
import { CheckRow, Colors, RoundButton, Swipe, useRing } from './parts';
import { usePhoto } from './PhotoField';

/** The apps to pick from here; the number above them makes the call and WhatsApp, and the address is for later. */
const APPS = FIRST_APPS.filter((key) => !['CALL', 'WHATSAPP', 'MAPS'].includes(key));
const STEPS = ['identity', 'cover', 'channels'] as const;
type Stage = (typeof STEPS)[number] | 'done';
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * The quickest path to a usable card, in three short steps with the card in
 * sight all along: who you are, a photo or a colour, and where people find
 * you. Finishing publishes it, so the last screen is its QR code and link
 * (apps/web/components/cards/QuickStart.tsx).
 */
export function QuickStart({ onSkip, onDone }: { onSkip: () => void; onDone: () => void }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const ring = useRing();
  const { height } = useWindowDimensions();
  const { card, id } = useStudio();
  const { me } = useSession();
  const { read, reader } = useLogoReader();
  const lang = currentLang();
  // The owner's own card starts with what the account already knows; a card for someone else does not.
  const mine = me?.id === card.ownerId;
  const existing = useMemo(() => (card.vcardData ?? {}) as Record<string, unknown>, [card]);
  const theme = card.theme ?? {};

  const [stage, setStage] = useState<Stage>('identity');
  const step = STEPS.indexOf(stage as 'identity');
  const [fullName, setName] = useState(() => str(existing.fullName) || (mine ? (me?.name ?? '') : ''));
  const [title, setTitle] = useState(() => str(existing.title));
  const [company, setCompany] = useState(() => str(existing.company));
  const [avatar, setAvatar] = useState(() => str(existing.avatar));
  const [cover, setCover] = useState<Record<string, unknown>>({});
  const [accent, setAccent] = useState(() => str(theme.accent) || CARD_COLORS[4]);
  const [offered, setOffered] = useState<string[]>([]);
  const [mobile, setMobile] = useState(() => str(existing.phone));
  const [whatsapp, setWhatsapp] = useState('');
  const [waSame, setWaSame] = useState(true);
  const [left, setLeft] = useState(false);
  const [apps, setApps] = useState<Record<string, string>>(() => (mine && me?.email ? { EMAIL: me.email } : ({} as Record<string, string>)));
  const [asking, setAsking] = useState<LinkKind | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [live, setLive] = useState<FullCard | null>(null);
  const colorsOf = (local: string) => void read(local).then((r) => r.colors.length && setOffered((had) => [...new Set([...r.colors.slice(0, 3), ...had])].slice(0, 5)));
  const photo = usePhoto(t('infoPart.photo'), [1, 1], (url) => (setAvatar(url), colorsOf(url)));
  const coverPhoto = usePhoto(t('profile.coverLabel'), [4, 3], (url) => (setCover((v) => withCover(v, url)), colorsOf(url)));

  const scroll = useRef<ScrollView>(null);
  const at = useRef(0);
  useKeepInSight(scroll, at);

  const image = str(cover.coverImage);
  const [asPhoto, setAsPhoto] = useState(false);
  // The workspace's language when it has one; otherwise the script the name is written in, then the app's.
  const cardLang = theme.lang === 'ar' || theme.lang === 'en' ? theme.lang : /[؀-ۿ]/.test(fullName) ? 'ar' : /[A-Za-z]/.test(fullName) ? 'en' : lang;
  const actions = useMemo<CardAction[]>(() => {
    const list: [string, string][] = [['WHATSAPP', (waSame ? mobile : whatsapp).trim()], ['CALL', mobile.trim()], ...APPS.map((key): [string, string] => [key, (apps[key] ?? '').trim()])];
    return list
      .filter(([key, v]) => v && !valueProblem(kindByKey(key)!, v))
      .map(([key, v], order) => {
        const kind = kindByKey(key)!;
        return { id: key, type: kind.type, order, isActive: true, config: { ...configFor(kind, v), isQuick: quickByDefault(kind) } };
      });
  }, [mobile, whatsapp, waSame, apps]);
  const look = { ...theme, accent, mode: 'light', cover: 'solid', lang: cardLang, font: 'modern' };
  const vcardData = { ...existing, ...cover, fullName: fullName.trim(), title: title.trim(), company: company.trim(), avatar };
  const draft = { card: { ...card, theme: look, vcardData, sections: [], actions } as FullCard, paymentLinks: [], part: stage === 'channels' && actions[0] ? `action:${actions[0].id}` : null, asIs: true };

  const numberProblem = (v: string) => (v.trim() && valueProblem(kindByKey('CALL')!, v) ? t('composer.problems.phone') : null);
  const go = (next: Stage) => {
    setStage(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const back = () => (step > 0 ? go(STEPS[step - 1]!) : router.canGoBack() ? router.back() : router.replace('/cards'));
  const publish = async () => {
    setSaving(true);
    setError('');
    try {
      setLive(await api<FullCard>(`/cards/${id}`, { method: 'PATCH', json: { isPublished: true } }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  /** The card and its apps are made at once, at the end, so stepping back never leaves it half saved; then it goes live. */
  const made = useRef(0);
  const finish = async () => {
    setLeft(true);
    if (numberProblem(mobile) || (!waSame && numberProblem(whatsapp))) return;
    setSaving(true);
    setError('');
    const contact = Object.fromEntries(Object.entries({ phone: mobile.trim() || whatsapp.trim(), email: (apps.EMAIL ?? '').trim(), website: (apps.WEBSITE ?? '').trim() }).filter(([, v]) => v));
    try {
      await api(`/cards/${id}`, { method: 'PATCH', json: { theme: { accent, mode: 'light', cover: 'solid', lang: cardLang, font: 'modern' }, vcardData: { ...vcardData, ...contact } } });
      // One after another, in the order shown; tried again, those already made are not made twice.
      for (const a of actions.slice(made.current)) {
        await api(`/cards/${id}/actions`, { method: 'POST', json: { type: a.type, config: a.config } });
        made.current += 1;
      }
      void api('/account/onboarding', { method: 'PATCH', json: { welcomed: true } }).catch(() => undefined);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
      return;
    }
    go('done');
    await publish();
  };

  const tile = { width: 72, height: 72, backgroundColor: c.surface } as const;
  const strip = Math.round(Math.max(200, Math.min(330, height * 0.34)));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
      {reader}
      <Row gap={8} style={{ height: 56, paddingHorizontal: 14 }}>
        {stage !== 'done' && <RoundButton icon="arrow-left" flip label={t('quickStart.back')} onPress={back} testID="quickstart-back" />}
        <Text weight="semibold" style={{ flex: 1, fontSize: 17 }}>
          {t('quickStart.bar')}
        </Text>
        {step >= 0 && (
          <Text size="sm" tone="muted" testID="quickstart-step">
            {t('quickStart.count', { step: step + 1, total: STEPS.length })}
          </Text>
        )}
      </Row>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" onScroll={(e) => void (at.current = e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={{ padding: 18, paddingTop: 4, gap: 22 }}>
          {stage !== 'done' && (
            <View style={{ alignItems: 'center', borderRadius: 24, backgroundColor: c.surface, paddingTop: 16, overflow: 'hidden' }} pointerEvents="none">
              <LivePreview cardId={id} live={draft} scale={0.62} style={{ width: 390 * 0.62, height: strip, borderTopLeftRadius: 22, borderTopRightRadius: 22 }} />
            </View>
          )}
          {stage === 'identity' && (
            <View style={{ gap: 16 }}>
              <Text size="xl" weight="semibold">
                {t('quickStart.identity.title')}
              </Text>
              <Field label={t('profile.fullName')} value={fullName} onChangeText={setName} placeholder={t('profile.fullNamePlaceholder')} autoComplete="name" testID="quickstart-name" />
              <Row gap={10} align="flex-start">
                <View style={{ flex: 1 }}>
                  <Field label={t('profile.jobTitle')} value={title} onChangeText={setTitle} placeholder={t('profile.jobTitlePlaceholder')} testID="quickstart-title" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label={t('profile.company')} value={company} onChangeText={setCompany} placeholder={t('profile.companyPlaceholder')} />
                </View>
              </Row>
              <Pressable onPress={photo.open} accessibilityRole="button" testID="quickstart-avatar">
                <Row gap={12} style={{ minHeight: 60, borderRadius: radius.md, backgroundColor: c.surface, paddingHorizontal: 14 }}>
                  {photo.busy ? <ActivityIndicator color={c.muted} /> : avatar ? <Image source={{ uri: avatar }} style={{ width: 38, height: 38, borderRadius: 11 }} /> : <Icon name="image" size={22} color={c.muted} />}
                  <Text style={{ flex: 1 }}>{t('infoPart.photo')}</Text>
                </Row>
              </Pressable>
              {photo.problem ? <Notice tone="danger">{photo.problem}</Notice> : null}
            </View>
          )}
          {stage === 'cover' && (
            <View style={{ gap: 18 }}>
              <Text size="xl" weight="semibold">
                {t('quickStart.cover.title')}
              </Text>
              <Segmented
                value={image || asPhoto ? 'photo' : 'colour'}
                options={[{ value: 'photo', label: t('coverPart.photo') }, { value: 'colour', label: t('coverPart.colour') }]}
                onChange={(v) => {
                  setAsPhoto(v === 'photo');
                  setCover((had) => withCover(had, v === 'photo' ? str(had.coverPhoto) : ''));
                }}
              />
              {(image || asPhoto) && (
                <Swipe label={t('coverPart.photo')}>
                  <Pressable onPress={coverPhoto.open} accessibilityRole="button" accessibilityLabel={t('coverPart.upload')} style={[tile, { borderRadius: 16, alignItems: 'center', justifyContent: 'center' }]}>
                    {coverPhoto.busy ? <ActivityIndicator color={c.muted} /> : <Icon name="camera" size={23} />}
                  </Pressable>
                  {READY_COVERS.map((k) => (
                    <Pressable key={k} onPress={() => setCover((v) => withCover(v, readyCoverUrl(k)))} accessibilityRole="button" accessibilityLabel={t(`coverPart.ready.${k}`)} accessibilityState={{ selected: readyCoverOf(image) === k }} testID={`cover-${k}`} style={[tile, ring(readyCoverOf(image) === k, 16)]}>
                      <Image source={{ uri: `${WEB_BASE}${readyCoverThumb(k)}` }} style={{ width: 72, height: 72, borderRadius: 16 }} />
                    </Pressable>
                  ))}
                </Swipe>
              )}
              {coverPhoto.problem ? <Notice tone="danger">{coverPhoto.problem}</Notice> : null}
              <View>
                <Text size="sm" tone="muted" style={{ marginBottom: 6 }}>
                  {t(image ? 'coverPart.buttonColour' : 'coverPart.cardColour')}
                </Text>
                <Colors name={t('coverPart.cardColour')} value={accent} offered={[...offered, ...CARD_COLORS, ...(CARD_COLORS.some((x) => sameColor(x, accent)) ? [] : [accent])]} onPick={setAccent} />
              </View>
            </View>
          )}
          {stage === 'channels' && (
            <View style={{ gap: 16 }}>
              <View>
                <Text size="xl" weight="semibold">
                  {t('quickStart.channels.title')}
                </Text>
                <Text tone="muted">{t('quickStart.channels.subtitle')}</Text>
              </View>
              <View>
                <Field label={t('quickStart.channels.mobile')} value={mobile} onChangeText={setMobile} onBlur={() => setLeft(true)} keyboardType="phone-pad" autoComplete="tel" placeholder={t('infoPart.mobilePlaceholder')} style={{ textAlign: 'left' }} error={left ? numberProblem(mobile) : null} testID="quickstart-mobile" />
                <CheckRow on={waSame} onChange={setWaSame} testID="quickstart-wa-same">
                  {t('quickStart.channels.waSame')}
                </CheckRow>
                {!waSame && <Field label={t('quickStart.channels.whatsappOther')} value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" placeholder={t('quickStart.channels.whatsappOtherPlaceholder')} style={{ textAlign: 'left' }} error={left ? numberProblem(whatsapp) : null} />}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }}>
                {APPS.map((key) => {
                  const kind = kindByKey(key)!;
                  const on = !!apps[key]?.trim();
                  return (
                    <Pressable key={key} onPress={() => setAsking(kind)} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`quickstart-app-${key}`} style={{ width: '25%', alignItems: 'center', gap: 6 }}>
                      <View>
                        <BrandTile icon={kind.icon} color={kind.color} size={56} />
                        {on && (
                          <View style={{ position: 'absolute', top: -7, end: -7, width: 24, height: 24, borderRadius: 12, borderWidth: 3, borderColor: c.canvas, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}>
                            <Icon name="check" size={12} color={c.canvas} />
                          </View>
                        )}
                      </View>
                      <Text size="sm" numberOfLines={1}>
                        {shortName(kind, lang)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
          {stage === 'done' && (
            <View style={{ gap: 18, paddingTop: 16 }}>
              <View>
                <Text size="xxl" weight="semibold" style={{ textAlign: 'center' }}>
                  {t(live ? 'quickStart.done.liveTitle' : 'quickStart.done.title')}
                </Text>
                <Text tone="muted" style={{ textAlign: 'center' }}>
                  {t(live ? 'quickStart.done.liveSubtitle' : 'quickStart.done.subtitle')}
                </Text>
              </View>
              {live ? <ShareCard slug={live.slug} name={fullName.trim()} /> : <Button busy={saving} label={t('quickStart.done.publish')} onPress={() => void publish()} testID="quickstart-publish" />}
              <Button kind="secondary" label={t('quickStart.done.edit')} onPress={onDone} testID="quickstart-edit" />
            </View>
          )}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {step === 0 && (
            <Pressable onPress={onSkip} accessibilityRole="button" testID="quickstart-skip" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
                {t('quickStart.skip')}
              </Text>
            </Pressable>
          )}
        </ScrollView>
        {step >= 0 && (
          <Row gap={8} style={{ paddingHorizontal: 18, paddingVertical: 10 }}>
            {step > 0 && <Button kind="secondary" label={t('quickStart.back')} onPress={back} />}
            {step < 2 ? <Button style={{ flex: 1 }} label={t('quickStart.next')} disabled={!fullName.trim()} onPress={() => go(STEPS[step + 1]!)} testID="quickstart-next" /> : <Button style={{ flex: 1 }} busy={saving} label={saving ? t('quickStart.saving') : t('quickStart.finish')} onPress={() => void finish()} testID="quickstart-finish" />}
          </Row>
        )}
      </KeyboardAvoidingView>
      <Composer
        plain
        open={asking && { kind: asking, initial: apps[asking.key], action: apps[asking.key] ? { id: asking.key, type: asking.type as CardAction['type'], order: 0, isActive: true, config: configFor(asking, apps[asking.key]!) } : undefined }}
        onClose={() => setAsking(null)}
        onSubmit={(kind, value) => {
          setApps((v) => ({ ...v, [kind.key]: value }));
          setAsking(null);
        }}
      />
    </SafeAreaView>
  );
}

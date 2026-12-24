import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View, type TextInputProps, type TextStyle } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import type { CardAction, FullCard } from '@/lib/card-editor';
import { WEB_BASE } from '@/lib/config';
import { currentLang } from '@/lib/i18n';
import { useKeepInSight } from '@/lib/keep-in-sight';
import { useSession } from '@/lib/session';
import { useStudio } from '@/lib/studio';
import { fonts, useColors } from '@/lib/theme';
import { CARD_COLORS, READY_COVERS, readyCoverOf, readyCoverThumb, readyCoverUrl, sameColor, withCover } from '@/web/covers';
import { configFor, FIRST_APPS, kindByKey, quickByDefault, shortName, valueProblem, type LinkKind } from '@/web/link-kinds';
import { BrandTile } from '../BrandTile';
import { LivePreview } from '../LivePreview';
import { useLogoReader } from '../LogoReader';
import { ShareCard } from '../ShareCard';
import { Button, Field, Icon, Notice, Row, Segmented, startSide, Text } from '../ui';
import { Composer } from './AppsPane';
import { CheckRow, Colors, RoundButton, Swipe, useRing } from './parts';
import { usePhoto } from './PhotoField';

/** The apps to pick from here; the number above them makes the call and WhatsApp, and the address is for later. */
const APPS = FIRST_APPS.filter((key) => !['CALL', 'WHATSAPP', 'MAPS'].includes(key));
const STEPS = ['name', 'job', 'company', 'mobile', 'photo', 'links', 'look'] as const;
type Stage = (typeof STEPS)[number] | 'done';
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * The first card, one question to a page: nothing else to look at, how far
 * along it is, and a way past whatever one would rather not say. The card is
 * seen, large and one's own, when its look is chosen; finishing publishes it,
 * so the last page is its QR code and link.
 */
export function QuickStart({ onSkip, onDone }: { onSkip: () => void; onDone: () => void }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const ring = useRing();
  const { height } = useWindowDimensions();
  const { card, id } = useStudio();
  const { me, workspace } = useSession();
  const navigation = useNavigation();
  const { read, reader } = useLogoReader();
  const lang = currentLang();
  // The owner's own card starts with what the account already knows; a card for someone else does not.
  const mine = me?.id === card.ownerId;
  const existing = useMemo(() => (card.vcardData ?? {}) as Record<string, unknown>, [card]);
  const theme = card.theme ?? {};

  const [stage, setStage] = useState<Stage>('name');
  const step = STEPS.indexOf(stage as 'name');
  const [fullName, setName] = useState(() => str(existing.fullName) || (mine ? (me?.name ?? '') : ''));
  const [title, setTitle] = useState(() => str(existing.title));
  const [company, setCompany] = useState(() => str(existing.company) || (mine && workspace && workspace.org.kind !== 'PERSONAL' ? workspace.org.name : ''));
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
  const draft = { card: { ...card, theme: look, vcardData, sections: [], actions } as FullCard, paymentLinks: [], part: null, asIs: true };

  const numberProblem = (v: string) => (v.trim() && valueProblem(kindByKey('CALL')!, v) ? t('composer.problems.phone') : null);
  const go = (next: Stage) => {
    setStage(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const back = () => (step > 0 ? go(STEPS[step - 1]!) : leave());
  // The phone's own back goes to the question before, as the arrow does; it never throws the answers away.
  const inside = step > 0;
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !inside });
    if (!inside) return;
    const on = BackHandler.addEventListener('hardwareBackPress', () => (saving || setStage(STEPS[step - 1]!), true));
    return () => on.remove();
  }, [navigation, inside, step, saving]);
  useEffect(() => () => navigation.setOptions({ gestureEnabled: true }), [navigation]);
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

  /** Whether the question on show has its answer. */
  const answered = { name: !!fullName.trim(), job: !!title.trim(), company: !!company.trim(), mobile: !!(mobile.trim() || (!waSame && whatsapp.trim())), photo: !!avatar, links: APPS.some((k) => apps[k]?.trim()), look: true, done: true }[stage];
  const next = () => {
    if (!answered) return;
    if (stage === 'mobile') {
      setLeft(true);
      if (numberProblem(mobile) || (!waSame && numberProblem(whatsapp))) return;
    }
    go(STEPS[step + 1]!);
  };
  /** Past a question: what was half written in it is left out. */
  const skip = () => {
    if (stage === 'job') setTitle('');
    if (stage === 'company') setCompany('');
    if (stage === 'mobile') (setMobile(''), setWhatsapp(''));
    if (stage === 'photo') setAvatar('');
    go(STEPS[step + 1]!);
  };

  const tile = { width: 72, height: 72, backgroundColor: c.canvas } as const;
  const strip = Math.round(Math.max(240, Math.min(460, height * 0.44)));
  const typing = { returnKeyType: 'next' as const, onSubmitEditing: next, submitBehavior: 'submit' as const, autoFocus: true };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      {reader}
      {step >= 0 && (
        <Row gap={14} style={{ height: 60, paddingHorizontal: 14 }}>
          <RoundButton icon="arrow-left" flip label={t('quickStart.back')} onPress={back} testID="quickstart-back" />
          <View accessibilityRole="progressbar" accessibilityLabel={t('quickStart.count', { step: step + 1, total: STEPS.length })} testID="quickstart-step" style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.elevated, overflow: 'hidden' }}>
            <View style={{ width: `${((step + 1) / STEPS.length) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: c.accent }} />
          </View>
          <Pressable onPress={stage === 'name' ? leave : skip} disabled={stage === 'look'} accessibilityRole="button" testID="quickstart-pass" style={{ minWidth: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center', opacity: stage === 'look' ? 0 : 1 }}>
            <Text weight="medium" tone="muted">
              {t(stage === 'name' ? 'translation:first.later' : 'translation:first.skip')}
            </Text>
          </Pressable>
        </Row>
      )}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" onScroll={(e) => void (at.current = e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 18, paddingBottom: 24, gap: 30 }}>
          {step >= 0 && (
            <View style={{ gap: 6 }}>
              <Text weight="semibold" accessibilityRole="header" style={{ fontSize: 22, lineHeight: 34 }}>
                {t(`translation:first.${stage}.title`)}
              </Text>
              <Text tone="muted">{t(`translation:first.${stage}.body`)}</Text>
            </View>
          )}
          {stage === 'name' && <Answer {...typing} autoFocus={!fullName} label={t('profile.fullName')} value={fullName} onChangeText={setName} placeholder={t('profile.fullNamePlaceholder')} autoComplete="name" testID="quickstart-name" />}
          {stage === 'job' && <Answer key="job" {...typing} label={t('profile.jobTitle')} value={title} onChangeText={setTitle} placeholder={t('profile.jobTitlePlaceholder')} testID="quickstart-title" />}
          {stage === 'company' && <Answer key="company" {...typing} label={t('profile.company')} value={company} onChangeText={setCompany} placeholder={t('profile.companyPlaceholder')} testID="quickstart-company" />}
          {stage === 'mobile' && (
            <View>
              <Answer key="mobile" autoFocus label={t('quickStart.channels.mobile')} value={mobile} onChangeText={setMobile} onBlur={() => setLeft(true)} keyboardType="phone-pad" autoComplete="tel" placeholder={t('infoPart.mobilePlaceholder')} style={{ textAlign: 'left' }} error={left ? numberProblem(mobile) : null} testID="quickstart-mobile" />
              <CheckRow on={waSame} onChange={setWaSame} testID="quickstart-wa-same">
                {t('quickStart.channels.waSame')}
              </CheckRow>
              {!waSame && <Field label={t('quickStart.channels.whatsappOther')} value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" placeholder={t('quickStart.channels.whatsappOtherPlaceholder')} style={{ textAlign: 'left' }} error={left ? numberProblem(whatsapp) : null} />}
            </View>
          )}
          {stage === 'photo' && (
            <View style={{ alignItems: 'center', gap: 18, paddingTop: 10 }}>
              <Pressable onPress={photo.library} accessibilityRole="button" accessibilityLabel={t('infoPart.photo')} testID="quickstart-avatar" style={({ pressed }) => ({ width: 132, height: 132, borderRadius: 66, backgroundColor: pressed ? c.elevated : c.canvas, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' })}>
                {photo.busy ? <ActivityIndicator color={c.muted} /> : avatar ? <Image source={{ uri: avatar }} style={{ width: 132, height: 132 }} /> : <Icon name="camera" size={30} color={c.muted} />}
              </Pressable>
              <Row gap={10}>
                <Button small kind="secondary" icon="image" label={t(avatar ? 'translation:first.photo.change' : 'translation:first.photo.pick')} onPress={photo.library} busy={photo.busy} testID="quickstart-library" />
                {Platform.OS === 'web' ? null : <Button small kind="secondary" icon="camera" label={t('translation:editor.takePhoto')} onPress={photo.camera} disabled={photo.busy} testID="quickstart-camera" />}
              </Row>
              {photo.problem ? <Notice tone="danger">{photo.problem}</Notice> : null}
            </View>
          )}
          {stage === 'links' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 22 }}>
              {APPS.map((key) => {
                const kind = kindByKey(key)!;
                const on = !!apps[key]?.trim();
                return (
                  <Pressable key={key} onPress={() => setAsking(kind)} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`quickstart-app-${key}`} style={{ width: '25%', alignItems: 'center', gap: 6 }}>
                    <View>
                      <BrandTile icon={kind.icon} color={kind.color} size={50} />
                      {on && (
                        <View style={{ position: 'absolute', top: -7, end: -7, width: 24, height: 24, borderRadius: 12, borderWidth: 3, borderColor: c.surface, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                          <Icon name="check" size={12} color={c.onAccent} />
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
          )}
          {/* Read in a page early, so the card is there the moment its look is asked for. */}
          {step >= STEPS.indexOf('links') && (
            <View pointerEvents="none" accessibilityElementsHidden={stage !== 'look'} importantForAccessibility={stage === 'look' ? 'auto' : 'no-hide-descendants'} style={[{ alignItems: 'center', borderRadius: 24, backgroundColor: c.canvas, paddingTop: 18, overflow: 'hidden' }, stage !== 'look' && { position: 'absolute', top: 0, start: 22, opacity: 0 }]}>
              <LivePreview cardId={id} live={draft} scale={0.68} style={{ width: 390 * 0.68, height: strip, borderTopLeftRadius: 22, borderTopRightRadius: 22 }} />
            </View>
          )}
          {stage === 'look' && (
            <View style={{ gap: 18 }}>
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
          {stage === 'name' && (
            <Pressable onPress={onSkip} accessibilityRole="button" testID="quickstart-skip" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
                {t('quickStart.skip')}
              </Text>
            </Pressable>
          )}
        </ScrollView>
        {step >= 0 && (
          <View style={{ paddingHorizontal: 22, paddingVertical: 12 }}>
            {stage === 'look' ? <Button busy={saving} label={saving ? t('quickStart.saving') : t('quickStart.finish')} onPress={() => void finish()} testID="quickstart-finish" /> : <Button style={{ alignSelf: 'flex-end', minWidth: 132 }} label={t('quickStart.next')} disabled={!answered} onPress={next} testID="quickstart-next" />}
          </View>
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

/** An answer on the page itself: large words on a line, with no box to fill in. */
function Answer({ label, error, style, ...rest }: TextInputProps & { label: string; error?: string | null }) {
  const c = useColors();
  const [here, setHere] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={`${c.faint}99`}
        {...rest}
        onFocus={(e) => (setHere(true), rest.onFocus?.(e))}
        onBlur={(e) => (setHere(false), rest.onBlur?.(e))}
        style={[{ minHeight: 48, paddingHorizontal: 0, paddingVertical: 6, borderBottomWidth: 1.5, borderBottomColor: error ? c.danger : here ? c.accent : c.line, color: c.ink, fontFamily: fonts.regular, fontSize: 19, textAlign: startSide(), ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) } as TextStyle, style]}
      />
      {error ? (
        <Text size="sm" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

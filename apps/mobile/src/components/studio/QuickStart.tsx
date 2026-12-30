import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, KeyboardAvoidingView, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { CardAction, FullCard } from '@/lib/card-editor';
import { WEB_BASE } from '@/lib/config';
import { cardOf, emptyCard, firstCard, firstCardNow, keepFirstCard, makeFirstCard, PICKED_APPS, type FirstCard, type Shot } from '@/lib/first-card';
import { currentLang } from '@/lib/i18n';
import { useKeepInSight } from '@/lib/keep-in-sight';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import type { Picked } from '@/lib/upload';
import { CARD_COLORS, READY_COVERS, readyCoverOf, readyCoverThumb, readyCoverUrl, sameColor } from '@/web/covers';
import { configFor, kindByKey, shortName, valueProblem, type LinkKind } from '@/web/link-kinds';
import { BrandTile } from '../BrandTile';
import { LivePreview } from '../LivePreview';
import { useLogoReader } from '../LogoReader';
import { Button, Field, Icon, Notice, OnTile, Row, Segmented, Text } from '../ui';
import { Composer } from './AppsPane';
import { Poster } from './CardPoster';
import { CheckRow, Colors, RoundButton, Swipe, useRing } from './parts';
import { usePhoto } from './PhotoField';

const STEPS = ['who', 'reach', 'look'] as const;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * The first card, on three pages: who, where to be reached, how it looks. With
 * an account it is made and published at the end; before there is one it is
 * kept on this phone, whole, and signing up is what saves it.
 */
export function QuickStart({ card, onSkip }: { /** The empty card to fill in; none before there is an account. */ card?: FullCard; /** Straight to the editor. */ onSkip?: () => void }) {
  const { t } = useTranslation('cardEditor');
  const { t: app } = useTranslation();
  const c = useColors();
  const ring = useRing();
  const { height } = useWindowDimensions();
  const { me, workspace } = useSession();
  const navigation = useNavigation();
  const { read, reader } = useLogoReader();
  const lang = currentLang();
  const before = !card;

  const [draft, setDraft] = useState<FirstCard>(() => {
    const d = emptyCard(str(card?.theme?.accent) || CARD_COLORS[4]!);
    // The owner's own card starts with what the account already knows; a card for someone else does not.
    if (!card || me?.id !== card.ownerId) return d;
    return { ...d, fullName: me?.name ?? '', company: workspace && workspace.org.kind !== 'PERSONAL' ? workspace.org.name : '', apps: me?.email ? { EMAIL: me.email } : {} };
  });
  const put = useCallback((next: Partial<FirstCard>) => setDraft((d) => ({ ...d, ...next })), []);
  // One begun here before, and left.
  useEffect(() => {
    if (before) void firstCard().then((had) => had && setDraft({ ...had, ready: false }));
  }, [before]);
  /** Finished, and on the way to signing up: what is still being kept by then must not undo that. */
  const finished = useRef(false);
  // What is written is still there if the app is closed.
  useEffect(() => {
    if (!before || !(draft.fullName || draft.title || draft.mobile)) return;
    const timer = setTimeout(() => keepFirstCard({ ...draft, ready: finished.current }), 500);
    return () => clearTimeout(timer);
  }, [before, draft]);

  const [step, setStep] = useState(0);
  const stage = STEPS[step]!;
  const [left, setLeft] = useState(false);
  const [asking, setAsking] = useState<LinkKind | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [offered, setOffered] = useState<string[]>([]);
  const colorsOf = (local: string) => void read(local).then((r) => r.colors.length && setOffered((had) => [...new Set([...r.colors.slice(0, 3), ...had])].slice(0, 5)));
  const shot = (src: string, file?: Picked): Shot => ({ src, ...(file ? { file } : {}) });
  const photo = usePhoto(t('infoPart.photo'), [1, 1], (url, local, file) => (put({ photo: shot(url, file) }), colorsOf(before ? local : url)), before);
  const cover = usePhoto(t('profile.coverLabel'), [4, 3], (url, local, file) => (put({ cover: shot(url, file) }), colorsOf(before ? local : url)), before);

  const scroll = useRef<ScrollView>(null);
  const at = useRef(0);
  useKeepInSight(scroll, at, 78);

  const drawn = useMemo(() => cardOf(draft, lang, card), [draft, lang, card]);
  const live = useMemo(() => ({ card: drawn, paymentLinks: [], part: null, asIs: true, bare: true }), [drawn]);
  // As it is now: on a slow connection it is what stands there for a while.
  const poster = useMemo(() => <Poster card={drawn} />, [drawn]);

  const go = (to: number) => {
    setStep(to);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace(before ? '/login' : '/'));
  const back = () => (step ? go(step - 1) : leave());
  // The phone's own back goes to the page before, as the arrow does; it never throws the answers away.
  const inside = step > 0;
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !inside });
    return () => navigation.setOptions({ gestureEnabled: true });
  }, [navigation, inside]);
  useFocusEffect(
    useCallback(() => {
      if (!inside) return;
      const on = BackHandler.addEventListener('hardwareBackPress', () => (saving || setStep((s) => Math.max(0, s - 1)), true));
      return () => on.remove();
    }, [inside, saving]),
  );

  // Back here from signing up: not finished after all, until its button is pressed again.
  useFocusEffect(
    useCallback(() => {
      finished.current = false;
      const had = firstCardNow();
      if (before && had?.ready) keepFirstCard({ ...had, ready: false });
    }, [before]),
  );

  const numberProblem = (v: string) => (v.trim() && valueProblem(kindByKey('CALL')!, v) ? t('composer.problems.phone') : null);
  const finish = async () => {
    if (before) {
      finished.current = true;
      keepFirstCard({ ...draft, ready: true });
      return router.push('/register');
    }
    setSaving(true);
    setError('');
    try {
      await makeFirstCard(draft, lang, card.id, setDraft);
      router.replace(`/card/made/${card.id}`);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };
  const next = () => {
    if (stage === 'reach') {
      setLeft(true);
      if (numberProblem(draft.mobile) || (draft.whatsapp !== null && numberProblem(draft.whatsapp))) return;
    }
    if (step === STEPS.length - 1) return void finish();
    go(step + 1);
  };

  const image = draft.cover?.src ?? '';
  const [asPhoto, setAsPhoto] = useState(false);
  const [had, setHad] = useState<Shot | null>(null);
  const tile = { width: 72, height: 72, backgroundColor: c.canvas } as const;
  const strip = Math.round(Math.max(240, Math.min(430, height * 0.42)));
  const label = stage === 'look' ? app(before ? 'first.keep' : 'first.finish') : app('first.next', { what: app(`first.${STEPS[step + 1]!}.short`) });
  return (
    <OnTile.Provider value>
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.surface }}>
        {reader}
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <Row gap={14} style={{ height: 60, paddingHorizontal: 14 }}>
            <RoundButton icon="arrow-left" flip label={t('quickStart.back')} onPress={back} testID="quickstart-back" />
            <View accessibilityRole="progressbar" accessibilityLabel={t('quickStart.count', { step: step + 1, total: STEPS.length })} testID="quickstart-step" style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
              {STEPS.map((x, i) => (
                <View key={x} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? c.accent : c.elevated }} />
              ))}
            </View>
            <Text size="sm" weight="medium" tone="muted" style={{ minWidth: 44, textAlign: 'center' }}>
              {t('quickStart.count', { step: step + 1, total: STEPS.length })}
            </Text>
          </Row>
          <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" onScroll={(e) => void (at.current = e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 22 }}>
            <View style={{ gap: 4 }}>
              <Text weight="semibold" accessibilityRole="header" style={{ fontSize: 23, lineHeight: 35 }}>
                {app(`first.${stage}.title`)}
              </Text>
              <Text tone="muted">{app(`first.${stage}.body`)}</Text>
            </View>
            {stage === 'who' && (
              <View style={{ gap: 14 }}>
                <Row gap={16}>
                  <Pressable onPress={photo.open} accessibilityRole="button" accessibilityLabel={t('infoPart.photo')} testID="quickstart-avatar" style={({ pressed }) => ({ width: 84, height: 84, borderRadius: 26, backgroundColor: pressed ? c.elevated : c.canvas, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' })}>
                    {photo.busy ? <ActivityIndicator color={c.muted} /> : draft.photo ? <Image source={{ uri: draft.photo.src }} style={{ width: 84, height: 84 }} /> : <Icon name="camera" size={27} color={c.muted} />}
                  </Pressable>
                  <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
                    <Button small kind="secondary" label={app(draft.photo ? 'first.photo.change' : 'first.photo.pick')} onPress={photo.open} busy={photo.busy} testID="quickstart-library" />
                    <Text size="sm" tone="muted">
                      {app('first.photo.optional')}
                    </Text>
                  </View>
                </Row>
                {photo.problem ? <Notice tone="danger">{photo.problem}</Notice> : null}
                <Field label={t('profile.fullName')} value={draft.fullName} onChangeText={(fullName) => put({ fullName })} placeholder={t('profile.fullNamePlaceholder')} autoComplete="name" testID="quickstart-name" />
                <Field label={t('profile.jobTitle')} value={draft.title} onChangeText={(title) => put({ title })} placeholder={t('profile.jobTitlePlaceholder')} testID="quickstart-title" />
                <Field label={app('first.company')} value={draft.company} onChangeText={(company) => put({ company })} placeholder={t('profile.companyPlaceholder')} testID="quickstart-company" />
              </View>
            )}
            {stage === 'reach' && (
              <View style={{ gap: 18 }}>
                <View>
                  <Field label={t('quickStart.channels.mobile')} value={draft.mobile} onChangeText={(mobile) => put({ mobile })} onBlur={() => setLeft(true)} keyboardType="phone-pad" autoComplete="tel" placeholder={t('infoPart.mobilePlaceholder')} style={{ textAlign: 'left' }} error={left ? numberProblem(draft.mobile) : null} testID="quickstart-mobile" />
                  <CheckRow on={draft.whatsapp === null} onChange={(same) => put({ whatsapp: same ? null : '' })} testID="quickstart-wa-same">
                    {t('quickStart.channels.waSame')}
                  </CheckRow>
                  {draft.whatsapp !== null && <Field label={t('quickStart.channels.whatsappOther')} value={draft.whatsapp} onChangeText={(whatsapp) => put({ whatsapp })} keyboardType="phone-pad" placeholder={t('quickStart.channels.whatsappOtherPlaceholder')} style={{ textAlign: 'left' }} error={left ? numberProblem(draft.whatsapp) : null} />}
                </View>
                <View style={{ gap: 14 }}>
                  <Text weight="medium">{app('first.reach.apps')}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }}>
                    {PICKED_APPS.map((key) => {
                      const kind = kindByKey(key)!;
                      const on = !!draft.apps[key]?.trim();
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
                </View>
              </View>
            )}
            {/* Read in a page early, so the card is there the moment its look is asked for. */}
            {step > 0 && (
              <View pointerEvents="none" accessibilityElementsHidden={stage !== 'look'} importantForAccessibility={stage === 'look' ? 'auto' : 'no-hide-descendants'} style={[{ alignItems: 'center', borderRadius: 24, backgroundColor: c.canvas, paddingTop: 18, overflow: 'hidden' }, stage !== 'look' && { position: 'absolute', top: 0, start: 20, opacity: 0 }]}>
                <LivePreview cardId={card?.id ?? 'new'} live={live} fit poster={poster} style={{ width: 390 * 0.68, height: strip, borderTopLeftRadius: 22, borderTopRightRadius: 22 }} />
              </View>
            )}
            {stage === 'look' && (
              <View style={{ gap: 18 }}>
                <Segmented
                  value={image || asPhoto ? 'photo' : 'colour'}
                  options={[{ value: 'photo', label: t('coverPart.photo') }, { value: 'colour', label: t('coverPart.colour') }]}
                  onChange={(v) => {
                    setAsPhoto(v === 'photo');
                    if (v === 'colour') setHad(draft.cover);
                    put({ cover: v === 'photo' ? had : null });
                  }}
                />
                {(image || asPhoto) && (
                  <Swipe label={t('coverPart.photo')}>
                    <Pressable onPress={cover.open} accessibilityRole="button" accessibilityLabel={t('coverPart.upload')} style={[tile, { borderRadius: 16, alignItems: 'center', justifyContent: 'center' }]}>
                      {cover.busy ? <ActivityIndicator color={c.muted} /> : <Icon name="camera" size={23} />}
                    </Pressable>
                    {READY_COVERS.map((k) => (
                      <Pressable key={k} onPress={() => put({ cover: { src: readyCoverUrl(k) } })} accessibilityRole="button" accessibilityLabel={t(`coverPart.ready.${k}`)} accessibilityState={{ selected: readyCoverOf(image) === k }} testID={`cover-${k}`} style={[tile, ring(readyCoverOf(image) === k, 16)]}>
                        <Image source={{ uri: `${WEB_BASE}${readyCoverThumb(k)}` }} style={{ width: 72, height: 72, borderRadius: 16 }} />
                      </Pressable>
                    ))}
                  </Swipe>
                )}
                {cover.problem ? <Notice tone="danger">{cover.problem}</Notice> : null}
                <View>
                  <Text size="sm" tone="muted" style={{ marginBottom: 6 }}>
                    {t(image ? 'coverPart.buttonColour' : 'coverPart.cardColour')}
                  </Text>
                  <Colors name={t('coverPart.cardColour')} value={draft.accent} offered={[...offered, ...CARD_COLORS, ...(CARD_COLORS.some((x) => sameColor(x, draft.accent)) ? [] : [draft.accent])]} onPick={(accent) => put({ accent })} />
                </View>
              </View>
            )}
            {error ? <Notice tone="danger">{error}</Notice> : null}
            {onSkip && !step ? (
              <Pressable onPress={onSkip} accessibilityRole="button" testID="quickstart-skip" style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
                  {t('quickStart.skip')}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingVertical: 11, borderTopWidth: 1, borderColor: c.line }}>
            <Button busy={saving} label={label} disabled={stage === 'who' && !draft.fullName.trim()} onPress={next} testID={stage === 'look' ? 'quickstart-finish' : 'quickstart-next'} />
          </View>
        </KeyboardAvoidingView>
        {/* A page of its own, and grey: its fields are white. */}
        <OnTile.Provider value={false}>
          <Composer
            plain
            open={asking && { kind: asking, initial: draft.apps[asking.key], action: draft.apps[asking.key] ? { id: asking.key, type: asking.type as CardAction['type'], order: 0, isActive: true, config: configFor(asking, draft.apps[asking.key]!) } : undefined }}
            onClose={() => setAsking(null)}
            onSubmit={(kind, value) => {
              put({ apps: { ...draft.apps, [kind.key]: value } });
              setAsking(null);
            }}
          />
        </OnTile.Provider>
      </SafeAreaView>
    </OnTile.Provider>
  );
}

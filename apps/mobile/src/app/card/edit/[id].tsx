import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { LivePreview } from '@/components/LivePreview';
import { useLogoReader } from '@/components/LogoReader';
import { ShareSheet } from '@/components/ShareCard';
import { AppsPane, Composer } from '@/components/studio/AppsPane';
import { BrandPane } from '@/components/studio/BrandPane';
import { InfoPane } from '@/components/studio/InfoPane';
import { ColorsAndFont, Details, LOOK_GROUPS, ReadyDesigns, type LookDetail, type LookGroup } from '@/components/studio/LookPane';
import { Meetings } from '@/components/studio/Meetings';
import { Presence } from '@/components/studio/Presence';
import { Menu } from '@/components/studio/Menu';
import { Fold, RoundButton } from '@/components/studio/parts';
import { Payments } from '@/components/studio/Payments';
import { QuickStart } from '@/components/studio/QuickStart';
import { SettingsPane } from '@/components/studio/SettingsPane';
import { WorkPane } from '@/components/studio/WorkPane';
import { Button, Icon, Loading, Notice, OnTile, Row, Text } from '@/components/ui';
import { api } from '@/lib/api';
import type { CardAction, FullCard } from '@/lib/card-editor';
import { cardName } from '@/lib/cards';
import { useKeepInSight } from '@/lib/keep-in-sight';
import { useWorkspaceFromLink } from '@/lib/session';
import { StudioProvider, useStudio } from '@/lib/studio';
import { fonts, useColors } from '@/lib/theme';
import { kindOf, type LinkKind } from '@/web/link-kinds';
import { surprise, lookOf } from '@/web/look';
import { teamLookFrom } from '@/web/shared';

type Page = 'data' | 'look';
type PartOf = 'info' | 'apps' | 'content';
type Place = { page: Page; part?: PartOf; group?: LookGroup; settings?: boolean };
/** Where in the editor an address opens (`?open=`), under the names the website and older links use. */
const PLACES: Record<string, Place> = {
  profile: { page: 'data', part: 'info' },
  links: { page: 'data', part: 'apps' },
  apps: { page: 'data', part: 'apps' },
  content: { page: 'data', part: 'content' },
  design: { page: 'look' },
  look: { page: 'look' },
  brand: { page: 'look', group: 'brand' },
  colors: { page: 'look', group: 'colors' },
  details: { page: 'look', group: 'details' },
  settings: { page: 'data', settings: true },
};
/** The small card over the form, and as tall as a phone's screen shows it. */
const SMALL = 280;
const CARD_HEIGHT = 780;
const GROUPS = 52;

/**
 * The card editor: what the card says on one page, how it looks on the other,
 * with the card itself in sight, as the website's Studio is on a phone
 * (apps/web/components/studio/EditorFrame.tsx).
 */
function Editor({ start }: { start: Place }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const s = useStudio();
  const { height: windowHeight } = useWindowDimensions();
  const [page, setPage] = useState<Page>(start.page);
  const [group, setGroup] = useState<LookGroup>(start.group ?? 'ready');
  const [detail, setDetail] = useState<LookDetail | null>(null);
  const [settings, setSettings] = useState(!!start.settings);
  const [composer, setComposer] = useState<{ kind: LinkKind; action?: CardAction; initial?: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  const [payments, setPayments] = useState(false);
  const { read, reader } = useLogoReader();
  const look = page === 'look' && !settings;
  const name = cardName(s.card);

  // ---------------------------------------------------------------- scrolling

  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const at = useRef(0);
  const [y] = useState(() => new Animated.Value(0));
  useKeepInSight(scroll, at);
  const tall = Math.round(Math.min(290, windowHeight * 0.36));
  /** What the card over the page takes of it at its top, and once the page is scrolled. */
  const over = look ? tall + 24 + GROUPS : 0;
  const least = look ? tall / 2 + 24 + GROUPS : 0;
  // Another page starts at its top; another group keeps the card as it was, large or small.
  useEffect(() => {
    at.current = 0;
    y.setValue(0);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [page, settings, y]);
  const shownGroup = useRef(group);
  useEffect(() => {
    if (shownGroup.current === group) return;
    shownGroup.current = group;
    scroll.current?.scrollTo({ y: Math.min(at.current, tall / 2), animated: false });
  }, [group, tall]);

  /** Brings a part of the page to its top, under what stays there. */
  const showRow = useCallback(
    (row: View | null) => {
      setTimeout(() => {
        const box = content.current;
        if (!row || !box) return;
        row.measureLayout(box, (_x, top) => {
          const place = top - least - 6;
          const seen = top - at.current;
          if (seen > windowHeight * 0.4 || seen < least) scroll.current?.scrollTo({ y: Math.max(0, place), animated: true });
        }, () => undefined);
      }, 60);
    },
    [least, windowHeight],
  );
  const parts = useRef<Record<string, View | null>>({});
  const showPart = useCallback((part: string) => {
    setTimeout(() => {
      const [row, box] = [parts.current[part], content.current];
      if (row && box) row.measureLayout(box, (_x, top) => scroll.current?.scrollTo({ y: Math.max(0, top - 14), animated: true }), () => undefined);
    }, 80);
  }, []);
  const [first] = useState(start.part);
  useEffect(() => {
    if (first && first !== 'info') showPart(first);
  }, [first, showPart]);

  // ---------------------------------------------------------------- going about

  const open = (to: Place) => {
    setSettings(!!to.settings);
    setPage(to.page);
    if (to.group) setGroup(to.group);
    if (to.part) showPart(to.part);
  };
  /** What a tap on a part of the card opens. */
  const editPart = (part: string) => {
    setPreview(false);
    // Once the whole card has closed: a phone shows one page over another at a time.
    setTimeout(() => {
      if (part.startsWith('action:')) {
        const a = s.actions.find((x) => x.id === part.slice(7));
        if (!a) return;
        open({ page: 'data', part: 'apps' });
        setComposer({ kind: kindOf(a), action: a });
      } else if (part === 'cover' || part === 'main') {
        setDetail(part === 'cover' ? 'cover' : 'buttons');
        open({ page: 'look', group: 'details' });
      } else if (part === 'payments') {
        setPayments(true);
        open({ page: 'data', part: 'payments' as PartOf });
      } else if (part.startsWith('section:')) {
        open({ page: 'data', part: 'content' });
        setAsked(part.slice(8));
      } else open({ page: 'data', part: 'info' });
    }, 320);
  };
  const share = async () => {
    // A draft goes live first, which ends on the same sheet.
    if (!s.card.isPublished) {
      try {
        await s.setPublished(true);
      } catch {
        return;
      }
    }
    setPreview(false);
    setTimeout(() => setSharing(true), preview ? 320 : 0);
  };
  const shareWord = t(s.card.isPublished ? 'phoneBar.share' : 'commandBar.publish');

  const items = [
    ...(s.undo ? [{ key: 'undo', icon: 'undo', label: t('commandBar.undo'), onPress: s.undo }] : []),
    ...(s.redo ? [{ key: 'redo', icon: 'redo', label: t('commandBar.redo'), onPress: s.redo }] : []),
    { key: 'share', icon: 'share', label: shareWord, onPress: () => void share() },
    { key: 'signature', icon: 'mail', label: t('signature.open'), onPress: () => router.push(`/card/signature/${s.id}`) },
    { key: 'backdrop', icon: 'monitor', label: t('backdrop.open'), onPress: () => router.push(`/card/backdrop/${s.id}`) },
    { key: 'chip', icon: 'nfc', label: t('nfc.link'), onPress: () => router.push({ pathname: '/chip', params: { cardId: s.id } }) },
    { key: 'settings', icon: 'settings', label: t('settingsPart.open'), onPress: () => open({ page, settings: true }) },
    ...(s.card.isPublished ? [{ key: 'unpublish', icon: 'eye-off', label: t('commandBar.unpublish'), onPress: () => void s.setPublished(false).catch(() => undefined) }] : []),
  ];

  // ---------------------------------------------------------------- the card over the page

  const height = look ? tall : SMALL;
  const stage = (
    <View style={{ borderRadius: height * 0.051, backgroundColor: '#FFFFFF', boxShadow: '0 18px 40px -24px rgba(15, 28, 58, 0.35)' }}>
      <LivePreview cardId={s.id} live={s.live} scale={height / CARD_HEIGHT} style={{ width: (390 * height) / CARD_HEIGHT, height, borderRadius: height * 0.051 }} />
    </View>
  );
  const back = y.interpolate({ inputRange: [0, tall / 2], outputRange: [0, -tall / 2], extrapolate: 'clamp' });
  const small = y.interpolate({ inputRange: [0, tall / 2], outputRange: [1, 0.5], extrapolate: 'clamp' });

  const title = (part: PartOf, hint?: string) => (
    <View style={{ marginBottom: 12 }}>
      <Text size="lg" weight="semibold" accessibilityRole="header">
        {t(`pages.titles.${part}`)}
      </Text>
      {hint ? (
        <Text size="sm" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
  const chip = (key: string, label: string, on: boolean, press: () => void, testID: string) => (
    <Pressable key={key} onPress={press} accessibilityRole={look ? 'tab' : 'button'} accessibilityState={{ selected: on }} testID={testID} style={{ flexGrow: 1, minHeight: 34, borderRadius: 17, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : c.canvas }} hitSlop={{ top: 6, bottom: 6 }}>
      <Text size="sm" weight="medium" numberOfLines={1} style={{ color: on ? c.page : c.ink }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.surface }}>
      <Row gap={4} style={{ height: 54, paddingEnd: 8, paddingStart: 4 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={t('commandBar.backToCards')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="editor-back">
          <BackArrow />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text weight="semibold" numberOfLines={1} style={{ fontSize: 15, lineHeight: 22 }}>
            {name}
          </Text>
          <Pressable onPress={s.saveState === 'failed' ? s.retry : undefined} disabled={s.saveState !== 'failed'} testID="save-state">
            <Row gap={5}>
              {s.saveState === 'saving' ? <ActivityIndicator size={12} color={c.muted} /> : <Icon name={s.saveState === 'saved' ? 'check' : 'x'} size={13} color={s.saveState === 'failed' ? c.danger : c.muted} />}
              <Text size="xs" tone={s.saveState === 'failed' ? 'danger' : 'muted'}>
                {t(`status.${s.saveState === 'failed' ? 'offline' : s.saveState}`)}
              </Text>
            </Row>
          </Pressable>
        </View>
        <Button small label={t('phoneBar.see')} onPress={() => setPreview(true)} testID="editor-preview" />
        <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={t('commandBar.more')} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="editor-menu">
          <Icon name="dots" size={21} />
        </Pressable>
      </Row>
      <Presence cardId={s.id} />
      {settings ? (
        <Row gap={4} style={{ minHeight: 50, paddingHorizontal: 6, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line }}>
          <Pressable onPress={() => setSettings(false)} accessibilityRole="button" accessibilityLabel={t('settingsPart.back')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <BackArrow />
          </Pressable>
          <Text weight="semibold" style={{ fontSize: 17 }}>
            {t('settingsPart.title')}
          </Text>
        </Row>
      ) : (
        <View style={{ borderBottomWidth: 1, borderColor: c.line }}>
          <Row gap={0}>
            {(['data', 'look'] as const).map((p) => (
              <Pressable key={p} onPress={() => open({ page: p })} accessibilityRole="tab" accessibilityState={{ selected: page === p }} testID={`page-${p}`} style={{ flex: 1, height: 42, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: page === p ? c.ink : 'transparent' }}>
                <Text tone={page === p ? 'ink' : 'muted'} style={{ fontFamily: page === p ? fonts.medium : fonts.regular, fontSize: 14 }}>
                  {t(`pages.${p}`)}
                </Text>
              </Pressable>
            ))}
          </Row>
        </View>
      )}
      {!look && !settings && <Row gap={8} style={{ paddingHorizontal: 18, paddingVertical: 10 }}>{(['info', 'apps', 'content'] as const).map((p) => chip(p, t(`pages.parts.${p}`), false, () => showPart(p), `jump-${p}`))}</Row>}

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <Animated.ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true, listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => (at.current = e.nativeEvent.contentOffset.y) })}
            contentContainerStyle={{ paddingTop: over, minHeight: windowHeight }}
            testID="editor-scroll"
          >
            <View ref={content} collapsable={false} style={{ paddingHorizontal: 18, paddingBottom: 48, marginTop: -over, paddingTop: over }}>
              {/* Its place in the page, so a finger that lands on the card still scrolls it. */}
              {!look && !settings && <Pressable onPress={() => setPreview(true)} accessibilityRole="button" accessibilityLabel={t('phoneBar.see')} style={{ height: SMALL + 24 }} testID="editor-card" />}
              {s.error ? (
                <View style={{ marginTop: 14 }}>
                  <Notice tone="danger">{s.error}</Notice>
                </View>
              ) : null}
              <View style={{ paddingTop: 22 }}>
                {settings ? (
                  <SettingsPane />
                ) : !look ? (
                  <View style={{ gap: 38 }}>
                    <View ref={(el) => void (parts.current.info = el)} collapsable={false}>
                      {title('info')}
                      <InfoPane read={read} />
                    </View>
                    <View ref={(el) => void (parts.current.apps = el)} collapsable={false}>
                      {title('apps', t('appsPart.formHint'))}
                      <AppsPane onEdit={(action) => setComposer({ kind: kindOf(action), action })} onAsk={(kind, initial) => setComposer({ kind, initial })} onPayments={() => (setPayments(true), showPart('payments'))} />
                    </View>
                    <View ref={(el) => void (parts.current.content = el)} collapsable={false}>
                      {title('content', t('contentPart.formHint'))}
                      <WorkPane
                        asked={asked}
                        onAsked={() => setAsked(null)}
                        onOpened={showRow}
                        onMain={() => {
                          setDetail('buttons');
                          open({ page: 'look', group: 'details' });
                        }}
                      >
                        <View ref={(el) => void (parts.current.payments = el)} collapsable={false}>
                          <Fold title={t('paymentLinks:title')} hint={t('contentPart.payments')} icon="wallet" open={payments} testID="fold-payments">
                            <Payments cardId={s.id} links={s.paymentLinks} onChange={s.setPaymentLinks} />
                          </Fold>
                        </View>
                        <Fold title={t('meetings.title')} hint={t('contentPart.meetings')} icon="clock" testID="fold-meetings">
                          <Meetings />
                        </Fold>
                      </WorkPane>
                    </View>
                    <Button label={t('pages.toLook')} onPress={() => open({ page: 'look' })} testID="to-look" />
                  </View>
                ) : (
                  <>
                    {s.apart && (
                      <View style={{ borderRadius: 20, backgroundColor: c.canvas, padding: 16, gap: 12, marginBottom: 24 }}>
                        <Text>{t('look.team.apart')}</Text>
                        <Row gap={8} style={{ flexWrap: 'wrap' }}>
                          <Button small label={t('look.team.apply')} onPress={() => void s.saveOrg({ team: teamLookFrom(s.theme, s.vcard, s.team!.locks) }).catch(() => undefined)} />
                          <Button small kind="ghost" label={t('look.team.return')} onPress={() => s.onDressed({ look: { ...lookOf(s.inTeam!.theme, s.inTeam!.vcardData), own: s.look.own }, coverImage: (s.inTeam!.vcardData.coverImage as string) ?? '' })} />
                        </Row>
                      </View>
                    )}
                    {group === 'ready' && <ReadyDesigns />}
                    {group === 'brand' && <BrandPane read={read} />}
                    {group === 'colors' && <ColorsAndFont />}
                    {group === 'details' && <Details open={detail} onOpen={setDetail} onOpened={showRow} />}
                    <Button label={shareWord} onPress={() => void share()} style={{ marginTop: 36 }} testID="look-share" />
                  </>
                )}
              </View>
            </View>
          </Animated.ScrollView>

          {!settings &&
            // One card for both pages: it moves with the form, and stays over the look's choices at half its size.
            (look ? (
              <Animated.View pointerEvents="box-none" style={{ position: 'absolute', top: 0, start: 0, end: 0, transform: [{ translateY: back }] }}>
                <View style={{ height: tall + 24, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12 }}>
                  <Animated.View style={{ transform: [{ scale: small }], transformOrigin: 'bottom' }}>
                    <Pressable onPress={() => (at.current > tall / 4 ? scroll.current?.scrollTo({ y: 0, animated: true }) : setPreview(true))} accessibilityRole="button" accessibilityLabel={t('phoneBar.see')} testID="stage-open">
                      <View pointerEvents="none">{stage}</View>
                    </Pressable>
                  </Animated.View>
                  <Pill side="start" label={t('look.surprise')} testID="look-surprise" onPress={() => s.onDressed(surprise(s.look, s.coverImage, !!s.profile.brand?.mark))} />
                  <Pill side="end" label={t('commandBar.undo')} testID="look-undo" onPress={s.undo} />
                </View>
                <View style={{ height: GROUPS, backgroundColor: c.surface, justifyContent: 'center' }}>
                  <Row gap={7} style={{ paddingHorizontal: 14 }}>
                    {LOOK_GROUPS.map((g) => chip(g, t(`look.groups.${g}`), group === g, () => setGroup(g), `look-${g}`))}
                  </Row>
                </View>
              </Animated.View>
            ) : (
              <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 24, start: 0, end: 0, alignItems: 'center', transform: [{ translateY: Animated.multiply(y, -1) }] }}>
                {stage}
              </Animated.View>
            ))}
        </View>
      </KeyboardAvoidingView>

      {reader}
      <Composer open={composer} onClose={() => setComposer(null)} />
      <Menu open={menu} onClose={() => setMenu(false)} items={items} />
      <ShareSheet open={sharing} onClose={() => setSharing(false)} card={s.live.card} name={name} />
      <Modal visible={preview} animationType="slide" onRequestClose={() => setPreview(false)}>
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.surface }}>
          <Row gap={8} style={{ height: 54, paddingHorizontal: 12, justifyContent: 'space-between' }}>
            <Pressable onPress={() => setPreview(false)} accessibilityRole="button" testID="preview-back" style={{ minHeight: 38, borderRadius: 19, backgroundColor: c.canvas, paddingHorizontal: 15, justifyContent: 'center' }}>
              <Row gap={8}>
                <BackArrow size={17} />
                <Text size="sm" weight="medium">
                  {t('phoneBar.back')}
                </Text>
              </Row>
            </Pressable>
            <Button small label={shareWord} onPress={() => void share()} testID="editor-share" />
          </Row>
          {preview && <LivePreview cardId={s.id} live={{ ...s.live, part: null }} interactive onEdit={editPart} style={{ flex: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22 }} />}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function BackArrow({ size = 20 }: { size?: number }) {
  const { i18n } = useTranslation();
  return (
    <View style={i18n.language === 'ar' ? undefined : { transform: [{ scaleX: -1 }] }}>
      <Icon name="arrow" size={size} />
    </View>
  );
}

function Pill({ side, label, onPress, testID }: { side: 'start' | 'end'; label: string; onPress?: () => void; testID: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" testID={testID} style={[{ position: 'absolute', bottom: 12, minHeight: 36, borderRadius: 18, backgroundColor: c.canvas, paddingHorizontal: 14, justifyContent: 'center', opacity: onPress ? 1 : 0.4 }, side === 'start' ? { start: 12 } : { end: 12 }]}>
      <Text size="sm" weight="medium">
        {label}
      </Text>
    </Pressable>
  );
}

/** A card with nothing on it opens in the guided steps instead; the editor is one tap away. */
function Opened({ start }: { start: Place }) {
  const { vcard, actions, sections, reload } = useStudio();
  const [guided, setGuided] = useState(() => !vcard.fullName && !actions.length && !sections.length && start === PLACES.profile);
  // Every part of it stands on white.
  return <OnTile.Provider value>{guided ? <QuickStart onSkip={() => setGuided(false)} onDone={() => void reload().then(() => setGuided(false))} /> : <Editor start={start} />}</OnTile.Provider>;
}

export default function EditCard() {
  const { id, org, open } = useLocalSearchParams<{ id: string; org?: string; open?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const c = useColors();
  const { t } = useTranslation();
  const [card, setCard] = useState<FullCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The server's copy, fresh: an editor never starts from what was kept offline.
  useEffect(() => {
    if (!inWorkspace) return;
    api<FullCard>(`/cards/${id}`)
      .then(setCard)
      .catch((e: Error) => setError(e.message));
  }, [id, inWorkspace]);

  if (!inWorkspace || !card)
    return (
      <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: c.surface, padding: 18 }]}>
        <RoundButton icon="arrow-left" flip label={t('common.close')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        {error ? (
          <View style={{ marginTop: 18 }}>
            <Notice tone="danger">{error}</Notice>
          </View>
        ) : (
          <Loading />
        )}
      </SafeAreaView>
    );
  return (
    <StudioProvider key={card.id} initial={card}>
      <Opened start={PLACES[open ?? ''] ?? PLACES.profile!} />
    </StudioProvider>
  );
}

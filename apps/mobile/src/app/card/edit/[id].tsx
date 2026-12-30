import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, Modal, Pressable, StyleSheet, useColorScheme, useWindowDimensions, View, type ScrollView } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { BrandTile } from '@/components/BrandTile';
import { CardTop } from '@/components/CardTop';
import { LivePreview } from '@/components/LivePreview';
import { useLogoReader } from '@/components/LogoReader';
import { Press } from '@/components/motion';
import { ShareSheet } from '@/components/ShareCard';
import { AppsPane, Composer } from '@/components/studio/AppsPane';
import { BrandPane } from '@/components/studio/BrandPane';
import { Drawer } from '@/components/studio/Drawer';
import { InfoPane } from '@/components/studio/InfoPane';
import { ColorsAndFont, Detail, ReadyDesigns, type LookDetail } from '@/components/studio/LookPane';
import { Meetings } from '@/components/studio/Meetings';
import { Presence } from '@/components/studio/Presence';
import { Menu } from '@/components/studio/Menu';
import { RoundButton } from '@/components/studio/parts';
import { Payments } from '@/components/studio/Payments';
import { QuickStart } from '@/components/studio/QuickStart';
import { SettingsPane } from '@/components/studio/SettingsPane';
import { WorkPane, type WorkOpen } from '@/components/studio/WorkPane';
import { Button, Forward, Icon, Loading, Notice, OnTile, Row, Text } from '@/components/ui';
import { look } from '@/lib/cache';
import { faceOf } from '@/lib/card-face';
import type { CardAction, FullCard } from '@/lib/card-editor';
import { cardName } from '@/lib/cards';
import { freshen } from '@/lib/fresh';
import { useSession, useWorkspaceFromLink } from '@/lib/session';
import { StudioProvider, useStudio, type EditorOrg } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { isUnfinished, kindOf, shortName, type LinkKind } from '@/web/link-kinds';
import { surprise, lookOf, type Look } from '@/web/look';
import { teamLookFrom } from '@/web/shared';
import { isWorkKind, textOf, workName } from '@/web/work';

const CONTENT = ['info', 'apps', 'work', 'payments', 'meetings'] as const;
type Content = (typeof CONTENT)[number];
const LOOKS = ['ready', 'colors', 'cover', 'layout', 'name', 'apps', 'sections', 'buttons', 'brand', 'language'] as const;
type Looks = (typeof LOOKS)[number];
/** What the drawer holds: one of the two lists, one thing from them, or the card's settings. */
type Step = { on: 'content' } | { on: 'look' } | { on: 'settings' } | { on: 'fill'; what: Content; work?: WorkOpen | null; at?: { field: string } } | { on: 'dress'; what: Looks };

const CONTENT_ICONS: Record<Content, string> = { info: 'user', apps: 'grid', work: 'briefcase', payments: 'wallet', meetings: 'calendar' };
const LOOK_ICONS: Record<Looks, string> = { ready: 'copy', colors: 'palette', cover: 'image', layout: 'layout', name: 'user', apps: 'grid', sections: 'list', buttons: 'button', brand: 'building', language: 'globe' };

/** What the drawer opens on for an address (`?open=`), under the names the website and older links use. */
const PLACES: Record<string, Step> = {
  profile: { on: 'fill', what: 'info' },
  links: { on: 'fill', what: 'apps' },
  apps: { on: 'fill', what: 'apps' },
  content: { on: 'fill', what: 'work' },
  design: { on: 'look' },
  look: { on: 'look' },
  brand: { on: 'dress', what: 'brand' },
  colors: { on: 'dress', what: 'colors' },
  details: { on: 'look' },
  settings: { on: 'settings' },
};
/** The part of the card each look is about, by the names the card's page gives them. */
const ABOUT: Record<Looks, string | null> = { ready: 'cover', colors: 'cover', cover: 'cover', layout: 'cover', name: 'identity', apps: 'action', sections: 'section', buttons: 'main', brand: 'cover', language: 'cover' };
/** The foot of the screen: the two buttons, and the line over them. */
const BAR = 98;
/** What either list takes, all of it in sight. */
const LIST = 416;
/** The name, the photo and the work, and the rest folded. */
const INFO = 478;

/**
 * The card editor. The screen is the card itself, whole and scrolled by a
 * finger, and what is pressed on it is changed: one thing at a time, in a
 * drawer the card stays in sight above. What is not on the card yet, and how
 * all of it looks, is behind the two buttons under it.
 */
function Editor({ start, sure }: { start: Step | null; /** The card is as the server has it: until then it is looked at, not changed. */ sure: boolean }) {
  const { t } = useTranslation('cardEditor');
  const { t: app } = useTranslation();
  const c = useColors();
  const s = useStudio();
  const { bottom } = useSafeAreaInsets();
  const [steps, setSteps] = useState<Step[]>(start ? [start] : []);
  const [composer, setComposer] = useState<{ kind: LinkKind; action?: CardAction; initial?: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [covered, setCovered] = useState(0);
  const { read, reader } = useLogoReader();
  const scroll = useRef<ScrollView>(null);
  const name = cardName(s.card);
  const say = (key: string, more: Record<string, unknown> = {}) => app(`editor.tap.${key}`, more);

  // ---------------------------------------------------------------- going about

  const step = steps.at(-1) ?? null;
  // What it is closing on stays drawn while it slides away.
  const last = useRef<Step>(step ?? { on: 'content' });
  if (step) last.current = step;
  const held = last.current;
  const push = (to: Step) => (Keyboard.dismiss(), setSteps([...steps, to]));
  const back = useCallback(() => (Keyboard.dismiss(), setSteps((x) => x.slice(0, -1))), []);
  const done = () => (Keyboard.dismiss(), setSteps([]));
  const jump = (to: Step) => (Keyboard.dismiss(), setSteps([to]));
  // The phone's own back button goes back in the drawer first.
  const inside = steps.length > 0;
  useFocusEffect(
    useCallback(() => {
      if (!inside) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => (back(), true));
      return () => sub.remove();
    }, [inside, back]),
  );

  /** What a press on a part of the card opens. */
  const editPart = (part: string, field?: string) => {
    if (part.startsWith('action:')) {
      const a = s.actions.find((x) => x.id === part.slice(7));
      if (a) setComposer({ kind: kindOf(a), action: a });
    } else if (part === 'add:account') jump({ on: 'fill', what: 'apps' });
    else if (part === 'add:section') jump({ on: 'fill', what: 'work' });
    else if (part === 'cover') jump({ on: 'dress', what: 'cover' });
    else if (part === 'main') jump({ on: 'dress', what: 'buttons' });
    else if (part === 'payments') jump({ on: 'fill', what: 'payments' });
    else if (part.startsWith('section:')) {
      const section = s.sections.find((x) => x.id === part.slice(8));
      if (!section || !isWorkKind(section.type)) return jump({ on: 'fill', what: 'info' });
      // The first of a kind has its kind's own row.
      const kind = section.type;
      jump({ on: 'fill', what: 'work', work: { row: s.sections.find((x) => x.type === kind) === section ? kind : section.id, kind } });
    } else jump({ on: 'fill', what: 'info', at: field ? { field } : undefined });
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
    { key: 'see', icon: 'eye', label: say('asVisitor'), onPress: () => setPreview(true) },
    ...(s.redo ? [{ key: 'redo', icon: 'redo', label: t('commandBar.redo'), onPress: s.redo }] : []),
    { key: 'signature', icon: 'mail', label: t('signature.open'), onPress: () => router.push(`/card/signature/${s.id}`) },
    { key: 'backdrop', icon: 'monitor', label: t('backdrop.open'), onPress: () => router.push(`/card/backdrop/${s.id}`) },
    { key: 'chip', icon: 'nfc', label: t('nfc.link'), onPress: () => router.push({ pathname: '/chip', params: { cardId: s.id } }) },
    { key: 'settings', icon: 'settings', label: t('settingsPart.open'), onPress: () => jump({ on: 'settings' }) },
    ...(s.card.isPublished ? [{ key: 'unpublish', icon: 'eye-off', label: t('commandBar.unpublish'), onPress: () => void s.setPublished(false).catch(() => undefined) }] : []),
  ];

  // ---------------------------------------------------------------- the card, and what is said of it

  const shownApp = s.actions.find((x) => x.isActive)?.id;
  /** The part of the card to have in sight over the drawer. */
  const partOf = (x: Step | null) => {
    if (!x || x.on === 'settings' || x.on === 'content') return null;
    if (x.on === 'look') return 'cover';
    const about = x.on === 'dress' ? ABOUT[x.what] : { info: 'identity', apps: 'action', work: 'section', payments: 'payments', meetings: 'main' }[x.what];
    return about === 'action' ? (shownApp ? `action:${shownApp}` : null) : about === 'section' ? (s.sections[0] ? `section:${s.sections[0].id}` : null) : about;
  };
  const part = s.live.part ?? partOf(step);

  const title =
    held.on === 'content' ? say('contentTitle') : held.on === 'look' ? say('lookTitle') : held.on === 'settings' ? t('settingsPart.title') : held.on === 'dress' ? say(`looks.${held.what}`) : held.work ? workName(held.work.kind, s.look.trade, s.uiLang) : say(`items.${held.what}`);
  const days = (s.card.theme?.availability as { enabled?: boolean; days?: number[] } | null | undefined) ?? null;
  const many = (n: number) => (n ? say('on', { n }) : say('none'));
  const now: Record<Content, string> = {
    info: [s.vcard.fullName, s.vcard.title].map(textOf).filter(Boolean).join(' · ') || say('none'),
    apps: many(s.actions.filter((x) => x.isActive).length),
    work: many(s.sections.filter((x) => x.isVisible && isWorkKind(x.type)).length),
    payments: many((s.paymentLinks ?? []).filter((x) => x.isActive !== false).length),
    meetings: say(days?.days?.length && days.enabled !== false ? 'open' : 'closed'),
  };

  const tile = (key: string, icon: string, press: () => void) => (
    <Press key={key} onPress={press} give={0.95} testID={`look-${key}`} style={{ width: '25%', alignItems: 'center', paddingVertical: 8, gap: 7 }}>
      <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: c.canvas, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={23} />
      </View>
      <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: 2 }}>
        {say(`looks.${key}`)}
      </Text>
    </Press>
  );

  const inDrawer = () => {
    if (held.on === 'settings') return <SettingsPane />;
    if (held.on === 'content')
      return CONTENT.map((k) => (
        <Pressable key={k} onPress={() => push({ on: 'fill', what: k })} accessibilityRole="button" testID={`fill-${k}`} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Row gap={14} style={{ minHeight: 64 }}>
            <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: c.canvas, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={CONTENT_ICONS[k]} size={21} />
            </View>
            <View style={{ flex: 1 }}>
              <Text weight="medium" numberOfLines={1}>
                {say(`items.${k}`)}
              </Text>
              <Text size="sm" tone="muted" numberOfLines={1}>
                {now[k]}
              </Text>
            </View>
            <Forward size={18} color={c.faint} />
          </Row>
        </Pressable>
      ));
    if (held.on === 'look')
      return (
        <View style={{ gap: 14 }}>
          {s.apart && (
            <View style={{ borderRadius: 20, backgroundColor: c.canvas, padding: 16, gap: 12 }}>
              <Text>{t('look.team.apart')}</Text>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                <Button small label={t('look.team.apply')} onPress={() => void s.saveOrg({ team: teamLookFrom(s.theme, s.vcard, s.team!.locks) }).catch(() => undefined)} />
                <Button small kind="ghost" label={t('look.team.return')} onPress={() => s.onDressed({ look: { ...lookOf(s.inTeam!.theme, s.inTeam!.vcardData), own: s.look.own }, coverImage: (s.inTeam!.vcardData.coverImage as string) ?? '' })} />
              </Row>
            </View>
          )}
          <Row gap={0} style={{ flexWrap: 'wrap', alignItems: 'flex-start', marginHorizontal: -8 }}>
            {tile('surprise', 'shuffle', () => s.onDressed(surprise(s.look, s.coverImage, !!s.profile.brand?.mark)))}
            {LOOKS.filter((k) => k !== 'sections' || s.sections.length > 0).map((k) => tile(k, LOOK_ICONS[k], () => push({ on: 'dress', what: k })))}
          </Row>
        </View>
      );
    if (held.on === 'dress') return held.what === 'ready' ? <ReadyDesigns /> : held.what === 'colors' ? <ColorsAndFont /> : held.what === 'brand' ? <BrandPane read={read} /> : <Detail id={held.what as LookDetail} />;
    switch (held.what) {
      case 'info':
        return <InfoPane read={read} at={sure ? held.at : undefined} />;
      case 'apps':
        return <AppsPane onEdit={(action) => setComposer({ kind: kindOf(action), action })} onAsk={(kind, initial) => setComposer({ kind, initial })} onPayments={() => push({ on: 'fill', what: 'payments' })} />;
      case 'work':
        return (
          <WorkPane
            open={held.work ?? null}
            away={!step}
            onOpen={(work) => {
              Keyboard.dismiss();
              if (work && held.work) setSteps([...steps.slice(0, -1), { on: 'fill', what: 'work', work }]);
              else if (work) push({ on: 'fill', what: 'work', work });
              else back();
            }}
            onMain={() => push({ on: 'dress', what: 'buttons' })}
          />
        );
      case 'payments':
        return <Payments cardId={s.id} links={s.paymentLinks} onChange={s.setPaymentLinks} />;
      case 'meetings':
        return <Meetings />;
    }
  };

  const [account, section] = [say('addAccount'), say('addSection')];
  const live = useMemo(() => ({ ...s.live, part, add: { account, section } }), [s.live, part, account, section]);
  const foot = BAR + Math.max(bottom, 8);
  // The same for as long as the editor is open: the card's page is not drawn again for each letter typed.
  const pressed = useRef(editPart);
  pressed.current = editPart;
  const onEdit = useCallback((x: string, field?: string) => pressed.current(x, field), []);
  const [seen] = useState(() => <Poster card={s.live.card} />);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.surface }}>
      <Row gap={4} style={{ height: 54, paddingEnd: 6, paddingStart: 4 }}>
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
        {s.undo ? <RoundButton icon="undo" label={t('commandBar.undo')} onPress={s.undo} size={38} testID="look-undo" /> : null}
        <Button small label={shareWord} onPress={() => void share()} testID="editor-share" />
        <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={t('commandBar.more')} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="editor-menu">
          <Icon name="dots" size={21} />
        </Pressable>
      </Row>
      <Presence cardId={s.id} />
      {s.error ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
          <Notice tone="danger">{s.error}</Notice>
        </View>
      ) : null}

      <View style={{ flex: 1, backgroundColor: c.canvas }}>
        {/* Never moved nor resized: a page that is, is not all drawn on Android. It is told instead how much of it is covered. */}
        <View style={{ position: 'absolute', top: 0, start: 0, end: 0, bottom: foot, backgroundColor: '#FFFFFF' }} testID="editor-card">
          <LivePreview cardId={s.id} live={live} covered={Math.max(0, covered - foot)} fit interactive onEdit={onEdit} poster={seen} style={FILL} />
        </View>
        <Foot height={foot} onContent={() => jump({ on: 'content' })} onLook={() => jump({ on: 'look' })} />
        <Drawer
          open={!!step}
          step={JSON.stringify(held)}
          tall={held.on === 'content' || (held.on === 'look' && !s.apart) ? LIST : held.on === 'fill' && held.what === 'info' ? INFO : held.on === 'look' || held.on === 'dress' ? 0.52 : 0.74}
          title={title}
          onBack={steps.length > 1 ? back : undefined}
          onDone={done}
          low={foot}
          still={!sure}
          onStand={setCovered}
          scroll={scroll}
        >
          {inDrawer()}
        </Drawer>
      </View>

      {reader}
      {/* A page of its own, and grey: its fields are white. */}
      <OnTile.Provider value={false}>
        <Composer open={sure ? composer : null} onClose={() => setComposer(null)} />
      </OnTile.Provider>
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
            <Button small label={shareWord} onPress={() => void share()} testID="preview-share" />
          </Row>
          {preview && <LivePreview cardId={s.id} live={{ ...s.live, part: null }} interactive style={{ flex: 1 }} />}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const FILL = { flex: 1 } as const;

/** What can be done with the card besides pressing it. */
function Foot({ height, onContent, onLook }: { height: number; onContent?: () => void; onLook?: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <View style={{ position: 'absolute', start: 0, end: 0, bottom: 0, height, backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.line, paddingHorizontal: 14, paddingTop: 7, gap: 6 }}>
      <Text size="sm" tone="muted" numberOfLines={1} style={{ textAlign: 'center' }}>
        {t('editor.tap.hint')}
      </Text>
      <Row gap={10}>
        <Button kind="secondary" icon="pen" label={t('editor.tap.content')} onPress={onContent} style={{ flex: 1 }} testID="edit-content" />
        <Button kind="secondary" icon="palette" label={t('editor.tap.look')} onPress={onLook} style={{ flex: 1 }} testID="edit-look" />
      </Row>
    </View>
  );
}

/** How tall each arrangement's top is on the card's page, laid out 390 wide. */
const TOPS: Record<Look['layout'], number> = { classic: 400, centered: 330, spotlight: 380, banner: 392, split: 372, minimal: 226 };

/** The card as the app itself draws it, in the place of its page until that has loaded. */
function Poster({ card }: { card: FullCard }) {
  const { workspace } = useSession();
  const { width } = useWindowDimensions();
  const dark = useColorScheme() === 'dark';
  const org = look<EditorOrg>(workspace?.org.id ?? null, '/orgs/current')?.data;
  const face = faceOf(card, org, dark);
  const { layout, coverH, links } = face.look;
  // Without a photo, the first arrangement is lower.
  const tall = (layout === 'classic' || layout === 'spotlight' ? coverH : null) ?? (layout === 'classic' && !face.photo ? 300 : TOPS[layout]);
  const apps = links === 'icons' ? (card.actions ?? []).filter((x) => x.isActive && !isUnfinished(x) && x.type !== 'SAVE_CONTACT').sort((a, b) => a.order - b.order).slice(0, 8) : [];
  const lang = card.theme?.lang === 'ar' ? 'ar' : 'en';
  return (
    <View testID="card-poster" style={{ flex: 1, backgroundColor: face.surface }}>
      <View style={{ borderBottomStartRadius: 30, borderBottomEndRadius: 30, overflow: 'hidden' }}>
        <CardTop card={card} org={org} dark={dark} height={Math.round((tall * width) / 390)} inset={20} lap={6} plain />
      </View>
      <Row gap={0} style={{ flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 18, paddingTop: 20, rowGap: 16 }}>
        {apps.map((x) => {
          const kind = kindOf(x);
          return (
            <View key={x.id} style={{ width: '25%', alignItems: 'center', gap: 6 }}>
              <BrandTile icon={kind.icon} color={kind.color} size={Math.round((62 * width) / 390)} />
              <Text numberOfLines={1} style={{ color: face.ink, fontSize: 13, lineHeight: 19 }}>
                {shortName(kind, lang)}
              </Text>
            </View>
          );
        })}
      </Row>
    </View>
  );
}

/** The editor before its card has come: the same screen, with what the app knows of the card already. */
function Coming({ card }: { card: FullCard }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const foot = BAR + Math.max(bottom, 8);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.surface }}>
      <Row gap={4} style={{ height: 54, paddingStart: 4 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={t('commandBar.backToCards')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="editor-back">
          <BackArrow />
        </Pressable>
        <Text weight="semibold" numberOfLines={1} style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>
          {cardName(card)}
        </Text>
        <ActivityIndicator size={16} color={c.muted} style={{ marginEnd: 18 }} />
      </Row>
      <View style={{ flex: 1 }}>
        <View style={{ position: 'absolute', top: 0, start: 0, end: 0, bottom: foot, overflow: 'hidden' }}>
          <Poster card={card} />
        </View>
        <Foot height={foot} />
      </View>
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

/** A card with nothing on it opens in the guided steps instead; the editor is one tap away. */
function Opened({ start, sure, onMade }: { start: Step | null; sure: boolean; /** The guided steps have made the card: it is read again whole. */ onMade: () => void }) {
  const { vcard, actions, sections } = useStudio();
  const [guided, setGuided] = useState(() => !vcard.fullName && !actions.length && !sections.length && (!start || start === PLACES.profile));
  // Every part of it stands on white.
  return (
    <OnTile.Provider value>
      {guided ? (
        <View pointerEvents={sure ? 'auto' : 'none'} style={FILL}>
          <QuickStart onSkip={() => setGuided(false)} onDone={onMade} />
        </View>
      ) : (
        <Editor start={start} sure={sure} />
      )}
    </OnTile.Provider>
  );
}

export default function EditCard() {
  const { id, org, open } = useLocalSearchParams<{ id: string; org?: string; open?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const c = useColors();
  const { t } = useTranslation();
  const { workspace } = useSession();
  const at = workspace?.org.id ?? null;
  const path = `/cards/${id}`;
  // What this visit to the app has read of it already shows at once; an editor never starts from what was kept offline.
  const [card, setCard] = useState<FullCard | null>(() => (inWorkspace ? (look<FullCard>(at, path)?.data ?? null) : null));
  const [turn, setTurn] = useState(0);
  const [sure, setSure] = useState(false);
  const [again, setAgain] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // The server's copy, fresh: nothing is changed before it has come, and another than was shown takes its place.
  useEffect(() => {
    if (!inWorkspace) return;
    let on = true;
    const shown = look<FullCard>(at, path)?.data ?? null;
    if (shown) setCard(shown);
    freshen(at, path).then(
      () => {
        const now = look<FullCard>(at, path)?.data ?? null;
        if (!on || !now) return;
        if (now !== shown) {
          setCard(now);
          setTurn((n) => n + 1);
        }
        setSure(true);
      },
      (e: Error) => on && setError(e.message),
    );
    return () => {
      on = false;
    };
  }, [at, path, inWorkspace, again]);

  const known = card ?? look<FullCard[]>(at, '/cards')?.data?.find((x) => x.id === id);
  if (inWorkspace && !card && !error && known) return <Coming card={known} />;
  if (!inWorkspace || !card || error)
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
    <StudioProvider key={`${card.id}:${turn}`} initial={card}>
      <Opened start={PLACES[open ?? ''] ?? null} sure={sure} onMade={() => setAgain((n) => n + 1)} />
    </StudioProvider>
  );
}

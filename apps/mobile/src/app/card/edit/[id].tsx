import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, Modal, Pressable, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { BrandTile } from '@/components/BrandTile';
import { CardTop } from '@/components/CardTop';
import { LivePreview } from '@/components/LivePreview';
import { useLogoReader } from '@/components/LogoReader';
import { ShareSheet } from '@/components/ShareCard';
import { AccountsPane, AddApps, Composer } from '@/components/studio/AppsPane';
import { BrandPane } from '@/components/studio/BrandPane';
import { BackArrow, EditPage, Rows, StepRow } from '@/components/studio/EditPage';
import { AboutPane, InfoPane } from '@/components/studio/InfoPane';
import { ColorsAndFont, Detail, LookStart, ReadyDesigns, type LookStep } from '@/components/studio/LookPane';
import { Meetings } from '@/components/studio/Meetings';
import { Presence } from '@/components/studio/Presence';
import { Menu } from '@/components/studio/Menu';
import { RoundButton } from '@/components/studio/parts';
import { Payments } from '@/components/studio/Payments';
import { QuickStart } from '@/components/studio/QuickStart';
import { SettingsPane } from '@/components/studio/SettingsPane';
import { WORK_ICONS, WorkPane, type WorkOpen } from '@/components/studio/WorkPane';
import { toast } from '@/components/Toast';
import { Button, Icon, Loading, Notice, OnTile, Row, Text } from '@/components/ui';
import { look } from '@/lib/cache';
import { faceOf } from '@/lib/card-face';
import type { CardAction, FullCard } from '@/lib/card-editor';
import { cardName } from '@/lib/cards';
import { freshen } from '@/lib/fresh';
import { useSession, useWorkspaceFromLink } from '@/lib/session';
import { StudioProvider, useStudio, type EditorOrg } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { isUnfinished, kindOf, shortName, type LinkKind } from '@/web/link-kinds';
import { lookOf, type Look } from '@/web/look';
import { teamLookFrom } from '@/web/shared';
import { amountOf, isWorkKind, textOf, workName, type WorkKind } from '@/web/work';

/** A page of the editor over its list of steps. */
type Page = { on: 'info' | 'apps' | 'pick' | 'about' | 'look' | 'payments' | 'meetings' | 'settings' } | { on: 'work'; work?: WorkOpen | null } | { on: 'dress'; what: LookStep };

/** What the editor opens on for an address (`?open=`), under the names the website and older links use. */
const PLACES: Record<string, Page> = {
  profile: { on: 'info' },
  links: { on: 'apps' },
  apps: { on: 'apps' },
  about: { on: 'about' },
  content: { on: 'work' },
  design: { on: 'look' },
  look: { on: 'look' },
  brand: { on: 'dress', what: 'brand' },
  colors: { on: 'dress', what: 'colors' },
  details: { on: 'look' },
  settings: { on: 'settings' },
};
/** The part of the card each look is about, by the names the card's page gives them. */
const ABOUT: Record<LookStep, string | null> = { ready: 'cover', colors: 'cover', cover: 'cover', layout: 'cover', name: 'identity', apps: 'action', sections: 'section', buttons: 'main', brand: 'cover', language: 'cover' };
/** The sections most trades want, each a press away. */
const FIRST_WORK: WorkKind[] = ['MENU', 'PORTFOLIO'];

/**
 * The card editor: a list of what a card is made of, each with whether it is
 * there and one word for what a press does. Every one opens a page of its own
 * with a button that saves it and comes back here. Nothing has to be guessed:
 * the four that matter are numbered, and the next of them stands out.
 */
function Editor({ start, sure }: { start: Page | null; /** The card is as the server has it: until then it is looked at, not changed. */ sure: boolean }) {
  const { t } = useTranslation('cardEditor');
  const { t: app } = useTranslation();
  const c = useColors();
  const s = useStudio();
  const { height } = useWindowDimensions();
  const [pages, setPages] = useState<Page[]>(start ? [start] : []);
  const [composer, setComposer] = useState<{ kind: LinkKind; action?: CardAction; initial?: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  /** A section being left: what is written in it is saved first. */
  const [away, setAway] = useState(false);
  const { read, reader } = useLogoReader();
  const name = cardName(s.card);
  const say = (key: string, more: Record<string, unknown> = {}) => app(`editor.steps.${key}`, more);

  // ---------------------------------------------------------------- going about

  const page = pages.at(-1) ?? null;
  const open = (to: Page) => (Keyboard.dismiss(), setPages([...pages, to]));
  /** Said once everything has reached the server. */
  const [told, setTold] = useState(false);
  const leave = useCallback(() => {
    Keyboard.dismiss();
    setAway(true);
    // Once what is written has been handed over to be saved.
    setTimeout(() => {
      setPages((x) => x.slice(0, -1));
      setAway(false);
    }, 30);
  }, []);
  const save = () => {
    void s.saveAbout();
    s.saveNow();
    leave();
    setTold(true);
  };
  useEffect(() => {
    if (!told || s.saveState === 'saving') return;
    // A save asked for as the page closes starts a moment after it.
    const timer = setTimeout(() => {
      setTold(false);
      if (s.saveState === 'saved') toast(app('editor.steps.saved'));
    }, 220);
    return () => clearTimeout(timer);
  }, [told, s.saveState, app]);
  // The phone's own back button goes to the list first.
  const inside = pages.length > 0;
  useFocusEffect(
    useCallback(() => {
      if (!inside) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => (leave(), true));
      return () => sub.remove();
    }, [inside, leave]),
  );
  // One more on the card: back to the others, with it among them.
  const had = useRef(s.actions.length);
  useEffect(() => {
    const more = s.actions.length > had.current;
    had.current = s.actions.length;
    if (!more || page?.on !== 'pick') return;
    setPages((x) => (x.some((p) => p.on === 'apps') ? x.slice(0, -1) : [...x.slice(0, -1), { on: 'apps' }]));
    toast(app('editor.steps.added'));
  }, [s.actions.length, page?.on, app]);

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
  const shareCard = say(s.card.isPublished ? 'share' : 'publish');

  const items = [
    ...(s.undo ? [{ key: 'undo', icon: 'undo', label: t('commandBar.undo'), onPress: s.undo }] : []),
    ...(s.redo ? [{ key: 'redo', icon: 'redo', label: t('commandBar.redo'), onPress: s.redo }] : []),
    { key: 'signature', icon: 'mail', label: t('signature.open'), onPress: () => router.push(`/card/signature/${s.id}`) },
    { key: 'backdrop', icon: 'monitor', label: t('backdrop.open'), onPress: () => router.push(`/card/backdrop/${s.id}`) },
    { key: 'chip', icon: 'nfc', label: t('nfc.link'), onPress: () => router.push({ pathname: '/chip', params: { cardId: s.id } }) },
    { key: 'settings', icon: 'settings', label: t('settingsPart.open'), onPress: () => open({ on: 'settings' }) },
    ...(s.card.isPublished ? [{ key: 'unpublish', icon: 'eye-off', label: t('commandBar.unpublish'), onPress: () => void s.setPublished(false).catch(() => undefined) }] : []),
  ];

  // ---------------------------------------------------------------- the steps, and how far along they are

  const [fullName, title] = [textOf(s.vcard.fullName), textOf(s.vcard.title)];
  const ways = s.actions.filter((x) => x.isActive);
  const dressed = !!s.coverImage || s.look.own.length > 0 || s.look.layout !== 'classic' || s.look.accent.toLowerCase() !== '#2563eb';
  const basic = [
    { on: 'info' as const, done: !!(fullName && title), now: title ? [fullName, title].filter(Boolean).join(' · ') : '' },
    { on: 'apps' as const, done: ways.length > 0, now: [...new Set(ways.map((x) => shortName(kindOf(x), s.uiLang)))].join(s.uiLang === 'ar' ? '، ' : ', ') },
    { on: 'about' as const, done: !!s.about.trim(), now: s.about.trim().replace(/\s+/g, ' ') },
    { on: 'look' as const, done: dressed, now: dressed ? t(`look.layouts.${s.look.layout}`) : '' },
  ];
  const next = basic.find((x) => !x.done);
  const count = basic.filter((x) => x.done).length;
  const sections = s.sections.filter((x) => isWorkKind(x.type));
  const held = (kind: WorkKind) => sections.filter((x) => x.type === kind && x.isVisible).reduce((n, x) => n + amountOf(kind, x.content), 0);
  const others = sections.filter((x) => x.isVisible && !FIRST_WORK.includes(x.type as WorkKind) && amountOf(x.type as WorkKind, x.content) > 0);
  const pays = (s.paymentLinks ?? []).filter((x) => x.isActive !== false).length;
  const days = s.card.theme?.availability as { enabled?: boolean; days?: number[] } | null | undefined;
  const meets = !!days?.days?.length && days.enabled !== false;
  const extra = [
    ...FIRST_WORK.map((kind) => ({ key: kind, icon: WORK_ICONS[kind], title: workName(kind, s.look.trade, s.uiLang), done: held(kind) > 0, now: held(kind) ? t('work.count', { count: held(kind) }) : t(`work.about.${kind}`), to: { on: 'work', work: { row: kind, kind } } as Page })),
    { key: 'payments', icon: 'wallet', title: say('names.payments'), done: pays > 0, now: pays ? say('onCard', { n: pays }) : say('empty.payments'), to: { on: 'payments' } as Page },
    { key: 'meetings', icon: 'calendar', title: say('names.meetings'), done: meets, now: say(meets ? 'meetingsOn' : 'empty.meetings'), to: { on: 'meetings' } as Page },
    { key: 'more', icon: 'list', title: say('names.more'), done: others.length > 0, now: others.length ? others.map((x) => workName(x.type as WorkKind, s.look.trade, s.uiLang)).join(s.uiLang === 'ar' ? '، ' : ', ') : say('empty.more'), to: { on: 'work' } as Page },
  ];

  const list = () => (
    <View>
      <Row gap={16} style={{ borderRadius: 22, backgroundColor: c.surface, padding: 14 }}>
        <Small card={s.live.card} />
        <View style={{ flex: 1 }}>
          <Text weight="semibold" style={{ fontSize: 17, lineHeight: 26 }} testID="steps-done">
            {next ? say('progress', { n: count }) : say('complete')}
          </Text>
          <View accessibilityElementsHidden importantForAccessibility="no" style={{ height: 8, borderRadius: 4, backgroundColor: c.elevated, marginTop: 9, marginBottom: 13, overflow: 'hidden' }}>
            <View style={{ width: `${count * 25}%`, height: '100%', borderRadius: 4, backgroundColor: c.success }} />
          </View>
          <Button small kind="secondary" label={say('see')} onPress={() => setPreview(true)} testID="editor-preview" />
        </View>
      </Row>
      <Heading title={say('basic')} hint={say('basicHint')} />
      <Rows>
        {basic.map((x, i) => (
          <StepRow
            key={x.on}
            first={!i}
            lead={
              <Text weight="semibold" style={{ fontSize: 15, lineHeight: 22, color: x === next ? c.onAccent : c.muted }}>
                {i + 1}
              </Text>
            }
            title={say(`names.${x.on}`)}
            now={x === next ? say('next', { what: say(`empty.${x.on}`) }) : x.now || say(`empty.${x.on}`)}
            done={x.done}
            next={x === next}
            word={say(x.done ? 'edit' : 'add')}
            onPress={() => open({ on: x.on })}
            testID={`step-${x.on}`}
          />
        ))}
      </Rows>
      <Heading title={say('extra')} hint={say('extraHint')} />
      <Rows>
        {extra.map((x, i) => (
          <StepRow key={x.key} first={!i} lead={<Icon name={x.icon} size={17} color={c.muted} />} title={x.title} now={x.now} done={x.done} word={say(x.done ? 'edit' : 'add')} onPress={() => open(x.to)} testID={`step-${x.key}`} />
        ))}
      </Rows>
    </View>
  );

  // ---------------------------------------------------------------- the pages

  const titleOf = (x: Page) => (x.on === 'settings' ? t('settingsPart.title') : x.on === 'pick' ? say('pick') : x.on === 'dress' ? say(`looks.${x.what}`) : x.on === 'work' ? (x.work ? workName(x.work.kind, s.look.trade, s.uiLang) : say('names.more')) : say(`names.${x.on}`));
  const inPage = (x: Page) => {
    switch (x.on) {
      case 'info':
        return <InfoPane read={read} />;
      case 'about':
        return <AboutPane />;
      case 'apps':
        return <AccountsPane onEdit={(action) => setComposer({ kind: kindOf(action), action })} onAdd={() => open({ on: 'pick' })} />;
      case 'pick':
        return <AddApps onAsk={(kind, initial) => setComposer({ kind, initial })} onPayments={() => open({ on: 'payments' })} />;
      case 'payments':
        return <Payments cardId={s.id} links={s.paymentLinks} onChange={s.setPaymentLinks} />;
      case 'meetings':
        return <Meetings />;
      case 'settings':
        return <SettingsPane />;
      case 'work':
        return (
          <WorkPane
            open={x.work ?? null}
            away={away}
            onOpen={(work) => {
              if (work && x.work) setPages([...pages.slice(0, -1), { on: 'work', work }]);
              else if (work) open({ on: 'work', work });
              else leave();
            }}
            onMain={() => open({ on: 'dress', what: 'buttons' })}
          />
        );
      case 'look':
        return (
          <View style={{ gap: 22 }}>
            {s.apart && (
              <View style={{ borderRadius: 20, backgroundColor: c.canvas, padding: 16, gap: 12 }}>
                <Text>{t('look.team.apart')}</Text>
                <Row gap={8} style={{ flexWrap: 'wrap' }}>
                  <Button small label={t('look.team.apply')} onPress={() => void s.saveOrg({ team: teamLookFrom(s.theme, s.vcard, s.team!.locks) }).catch(() => undefined)} />
                  <Button small kind="ghost" label={t('look.team.return')} onPress={() => s.onDressed({ look: { ...lookOf(s.inTeam!.theme, s.inTeam!.vcardData), own: s.look.own }, coverImage: (s.inTeam!.vcardData.coverImage as string) ?? '' })} />
                </Row>
              </View>
            )}
            <LookStart onOpen={(what) => open({ on: 'dress', what })} />
          </View>
        );
      case 'dress':
        return x.what === 'ready' ? <ReadyDesigns /> : x.what === 'colors' ? <ColorsAndFont /> : x.what === 'brand' ? <BrandPane read={read} /> : <Detail id={x.what} />;
    }
  };

  // How it looks is chosen with the card in sight, at rest on the part it is about.
  const dressing = page?.on === 'look' || page?.on === 'dress';
  const about = page?.on === 'dress' ? ABOUT[page.what] : 'cover';
  const shownApp = ways[0]?.id;
  const part = about === 'action' ? (shownApp ? `action:${shownApp}` : null) : about === 'section' ? (s.sections[0] ? `section:${s.sections[0].id}` : null) : about;
  const [seen] = useState(() => <Poster card={s.live.card} />);
  const grey = !page || page.on === 'apps' || page.on === 'pick';
  const more = (
    <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={t('commandBar.more')} style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }} testID="editor-menu">
      <Icon name="dots" size={21} />
    </Pressable>
  );

  return (
    <View style={FILL}>
      <EditPage
        step={JSON.stringify(page)}
        title={page ? titleOf(page) : say('title')}
        onBack={page ? leave : () => (router.canGoBack() ? router.back() : router.replace('/'))}
        corner={!page ? more : dressing && s.undo ? <RoundButton icon="undo" label={t('commandBar.undo')} onPress={s.undo} size={40} testID="look-undo" /> : undefined}
        top={
          dressing ? (
            <View style={{ height: Math.round(Math.max(210, Math.min(330, height * 0.38))), borderBottomWidth: 1, borderColor: c.line }} testID="editor-card">
              <LivePreview cardId={s.id} live={{ ...s.live, part, bare: about !== 'main' }} fit interactive poster={seen} style={FILL} />
            </View>
          ) : undefined
        }
        action={!page ? { label: shareCard, onPress: () => void share(), testID: 'editor-share' } : page.on === 'pick' || page.on === 'settings' || (page.on === 'work' && !page.work) || (page.on === 'apps' && !s.actions.length) ? undefined : { label: say(page.on === 'apps' ? 'done' : 'save'), onPress: page.on === 'apps' ? leave : save, testID: 'editor-save' }}
        still={!sure && !!page}
        grey={grey}
        notice={
          <>
            <Presence cardId={s.id} />
            {s.error ? (
              <Pressable onPress={s.retry} accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 10 }} testID="save-failed">
                <Notice tone="danger">{s.error}</Notice>
              </Pressable>
            ) : null}
          </>
        }
      >
        {page ? inPage(page) : list()}
      </EditPage>

      {reader}
      {/* A page of its own, and grey: its fields are white. */}
      <OnTile.Provider value={false}>
        <Composer open={sure ? composer : null} onClose={() => setComposer(null)} />
      </OnTile.Provider>
      <Menu open={menu} onClose={() => setMenu(false)} items={items} />
      <ShareSheet open={sharing} onClose={() => setSharing(false)} card={s.live.card} name={name} />
      <Modal visible={preview} animationType="slide" onRequestClose={() => setPreview(false)}>
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.surface }}>
          <Row gap={8} style={{ height: 58, paddingHorizontal: 12, justifyContent: 'space-between' }}>
            <Pressable onPress={() => setPreview(false)} accessibilityRole="button" testID="preview-back" style={{ minHeight: 40, borderRadius: 20, backgroundColor: c.canvas, paddingHorizontal: 15, justifyContent: 'center' }}>
              <Row gap={8}>
                <BackArrow size={17} />
                <Text size="sm" weight="medium">
                  {t('phoneBar.back')}
                </Text>
              </Row>
            </Pressable>
            <Button small label={shareWord} onPress={() => void share()} testID="preview-share" />
          </Row>
          {preview && <LivePreview cardId={s.id} live={{ ...s.live, part: null }} fit interactive poster={<Poster card={s.live.card} />} style={FILL} />}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function Heading({ title, hint }: { title: string; hint: string }) {
  return (
    <View style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 4 }}>
      <Text weight="semibold" accessibilityRole="header" style={{ fontSize: 17, lineHeight: 26 }}>
        {title}
      </Text>
      <Text size="sm" tone="muted">
        {hint}
      </Text>
    </View>
  );
}

/** The card in small, as the app draws it: a picture of how it stands now. */
function Small({ card }: { card: FullCard }) {
  const { width } = useWindowDimensions();
  const c = useColors();
  const [w, h] = [104, 148];
  const by = w / width;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: w, height: h, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
      <View style={{ position: 'absolute', top: 0, left: 0, width, height: h / by, transformOrigin: 'top left', transform: [{ scale: by }] }}>
        <Poster card={card} />
      </View>
    </View>
  );
}

const FILL = { flex: 1 } as const;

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

/** The editor before its card has come: its first page, with what the app knows of the card already. */
function Coming({ card }: { card: FullCard }) {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <EditPage step="coming" grey title={t('editor.steps.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
      <Row gap={16} style={{ borderRadius: 22, backgroundColor: c.surface, padding: 14 }}>
        <Small card={card} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <ActivityIndicator color={c.muted} />
        </View>
      </Row>
    </EditPage>
  );
}

/** A card with nothing on it opens in the guided steps instead; the editor is one tap away. */
function Opened({ start, sure, onMade }: { start: Page | null; sure: boolean; /** The guided steps have made the card: it is read again whole. */ onMade: () => void }) {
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

'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { authFetch, peek, uploadImage, type Card as CardType, type Me, type Section } from '@/lib/client';
import { ONBOARDING_CHANGED } from '@/lib/onboarding';
import type { OnboardingView } from '@vertex/shared';
import { Icon } from '@/components/Icon';
import { ImageUpload, PictureStore } from '@/components/ImageUpload';
import ShareCard from '@/components/ShareCard';
import { InstallInvite } from '@/components/InstallInvite';
import { ShareButtons } from '@/components/cards/PublishedSheet';
import type { ReadProgress } from '@/lib/card-reader';
import { begunCard, FIRST_PICKS, firstActions, forgetFirstCard, keepFirstCard, pictureFile, pictureHere, readyCard, type FirstCard } from '@/lib/first-card';
import { forgetTriedCard, isArabic, lookPhoto, triedCard, tryLook } from '@/lib/try-card';
import type { CardFont } from '@/lib/profile';
import { AppTile, Grid } from '@/components/studio/AppsPane';
import { CardStage, type StagePart } from '@/components/studio/CardStage';
import { CoverPicker } from '@/components/studio/CoverPicker';
import { Field } from '@/components/studio/parts';
import { LinkComposer } from '@/components/cards/LinkComposer';
import { CARD_COLORS, keptCover, withCover } from '@/lib/covers';
import { templateById } from '@/lib/templates';
import { configFor, detectLink, kindByKey, shortName, valueOf, valueProblem, type LinkKind } from '@/lib/link-kinds';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { useIsPhone, useMediaQuery } from '@/lib/useIsPhone';
import { readCardPhoto, scanAvailable, type ReadBy } from '@/lib/read-card';

/** The three steps: who, how it looks, where to be reached; after them, the card live and ready to share. */
const STEPS = ['identity', 'cover', 'channels'] as const;
type Stage = (typeof STEPS)[number] | 'done';
const SHOWN: Record<Stage, StagePart> = { identity: 'identity', cover: 'cover', channels: 'apps', done: 'cover' };

/** A card this new has none; one array, so the preview does not redraw for it. */
const NO_SECTIONS: Section[] = [];

/**
 * The quickest path to a usable card, in three short steps with the card in
 * sight all along: who you are (a photo of the paper card can fill it in),
 * a photo or a colour, and where people find you, picked by the apps' own
 * logos. What the account already knows (the owner's name and email) is
 * filled in, one mobile number serves both calls and WhatsApp, and finishing
 * publishes the card, so the last screen is its QR code and link. It writes
 * through the same endpoints the studio uses and commits once at the end, so
 * stepping back never leaves the card half-saved.
 *
 * Before there is an account (/start) the same steps are kept in the browser,
 * and signing up is what saves them: this opens again on the new card, with
 * all of it filled in, and makes it at once.
 */
export default function QuickStart(props: { cardId: string; card: CardType; onDone: () => void; onSkip: () => void }) {
  // Read once in the browser; until then there is nothing to show.
  const [had, setHad] = useState<FirstCard | null | undefined>(undefined);
  const owner = props.card.ownerId;
  useEffect(() => {
    const ready = readyCard();
    if (!ready) return setHad(null);
    // Its maker's own card, not one they are making for someone else.
    let live = true;
    void Promise.resolve(peek<Me>('/auth/me') ?? authFetch<Me>('/auth/me'))
      .catch(() => null)
      .then((me) => live && setHad(me?.id === owner ? ready : null));
    return () => {
      live = false;
    };
  }, [owner]);
  return had === undefined ? <Waiting /> : <Steps {...props} had={had} />;
}

/** The same steps with nobody signed in yet, kept in this browser. */
export function QuickStartBefore() {
  const [had, setHad] = useState<FirstCard | null | undefined>(undefined);
  useEffect(() => setHad((v) => (v === undefined ? begunCard() : v)), []);
  const none = () => undefined;
  return (
    <PictureStore.Provider value={pictureHere}>{had === undefined ? <Waiting /> : <Steps before cardId="new" card={BLANK} had={had} onDone={none} onSkip={none} />}</PictureStore.Provider>
  );
}
const BLANK = { id: 'new', slug: '', ownerId: '', templateId: 'swiss-blue', isPublished: false, vcardData: {}, theme: {}, sections: [], actions: [] } as unknown as CardType;

const Waiting = ({ children }: { children?: React.ReactNode }) => (
  <div role="status" className="flex flex-col items-center gap-3 py-16 text-md text-muted">
    <Icon name="loader" size={18} className="animate-spin text-accent" />
    {children}
  </div>
);

/** The card being made from what was kept: the page can mount twice on the way in, and it is made once. */
let making: { id: string; made: Promise<CardType> } | null = null;

function Steps({
  cardId,
  card,
  had,
  before = false,
  onDone,
  onSkip,
}: {
  /** What was filled in before there was an account. */
  had: FirstCard | null;
  /** No account yet: kept here, and signing up is next. */
  before?: boolean;
  cardId: string;
  card: CardType;
  /** Called to leave for the studio after the card is made; the parent reloads it. */
  onDone: () => void;
  /** Leave the guided path without saving anything. */
  onSkip: () => void;
}) {
  const { t, i18n } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const uid = useId();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('identity');
  /** Whether a step has been left yet: the first one is simply there. */
  const [moved, setMoved] = useState(false);
  const step = (STEPS as readonly string[]).indexOf(stage);
  /** Made at once from what was kept; shown as steps again only if that fails. */
  const [carrying, setCarrying] = useState(!before && !!had);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const existing = (card.vcardData as Record<string, string>) ?? {};
  // The owner's own card starts with what the account already knows (usually
  // in memory from the page around it), rather than asking again a minute
  // after sign-up. A card for someone else does not.
  const known = useMemo(() => {
    const me = peek<Me>('/auth/me');
    return me && me.id === card.ownerId ? me : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A card tried on the home page before signing up: carried on with, when it is this person's.
  const tried = useMemo(() => {
    const kept = !had && known && !existing.fullName ? triedCard() : null;
    return kept && kept.name === known?.name?.trim() ? kept : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [fullName, setFullName] = useState(had?.fullName || existing.fullName || known?.name?.trim() || '');
  const nameRef = useRef<HTMLInputElement>(null);
  /** Typed in by the owner: never written over. */
  const nameTyped = useRef(false);
  const [nameAlt, setNameAlt] = useState(had?.nameAlt ?? '');
  const [title, setTitle] = useState(had?.title || (existing.title ?? existing.org ?? tried?.title ?? ''));
  const [company, setCompany] = useState(had?.company || (existing.company ?? ''));
  const [location, setLocation] = useState(had?.location || (existing.location ?? ''));
  const [avatar, setAvatar] = useState(had?.avatar || (existing.avatar ?? ''));
  /** The mobile number, and WhatsApp's own when it is another. */
  const [mobile, setMobile] = useState(had?.mobile || (existing.phone ?? ''));
  const [whatsapp, setWhatsapp] = useState(had?.whatsapp ?? '');
  // One mobile number for calls and WhatsApp, as for most people; unticked, WhatsApp gets its own.
  const [waSame, setWaSame] = useState(had?.waSame ?? true);
  const [numberLeft, setNumberLeft] = useState(false);
  /** Each app picked, by its key, with what it opens. */
  const [apps, setApps] = useState<Record<string, string>>(had ? had.apps : known?.email ? { EMAIL: known.email } : ({} as Record<string, string>));
  const [asking, setAsking] = useState<LinkKind | null>(null);
  const [font] = useState<CardFont>('modern');
  const titleRef = useRef<HTMLInputElement>(null);

  // Not in memory yet: the form waits for it (briefly, at most), so nothing is
  // filled in under someone already typing.
  const [ready, setReady] = useState(Boolean(before || had || existing.fullName || known));
  useEffect(() => {
    if (ready) return;
    let live = true;
    const giveUp = setTimeout(() => live && setReady(true), 2000);
    authFetch<Me>('/auth/me')
      .then((me) => {
        if (!live || !me || me.id !== card.ownerId || nameTyped.current) return;
        if (me.name?.trim()) setFullName((n) => n || me.name!.trim());
        const kept = triedCard();
        if (kept && kept.name === me.name?.trim()) {
          setTitle((v) => v || kept.title);
          setPicked((p) => p ?? lookOf(kept.look));
          setCover((c) => (Object.keys(c).length ? c : triedCover(kept.look)));
        }
        if (me.email) setApps((v) => (v.EMAIL === undefined ? { ...v, EMAIL: me.email } : v));
      })
      .catch(() => undefined)
      .finally(() => live && setReady(true));
    return () => {
      live = false;
      clearTimeout(giveUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.ownerId]);

  // Reading the paper card.
  const [ai, setAi] = useState(false);
  useEffect(() => {
    // Read on this device alone when there is no account to ask the server with.
    if (!before) void scanAvailable().then(setAi);
  }, [before]);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<ReadProgress | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [readBy, setReadBy] = useState<ReadBy | null>(null);
  const [readError, setReadError] = useState<'notCard' | 'read' | null>(null);
  const attempt = useRef(0);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [cardColors, setCardColors] = useState<string[]>([]);
  const [photoColors, setPhotoColors] = useState<string[]>([]);

  // A card created in a workspace starts in its brand colour and language
  // (see createBlankCard); offer that colour first so finishing keeps it.
  const startTheme = (card.theme ?? {}) as Record<string, unknown>;
  const startAccent = typeof startTheme.accent === 'string' ? startTheme.accent.toLowerCase() : '';
  const workspaceAccent = /^#[0-9a-f]{6}$/.test(startAccent) && startAccent !== templateById(card.templateId).accent.toLowerCase() ? startAccent : '';
  // The owner's pick; until then, the paper card's own colour, else the workspace's, else the house blue.
  const [picked, setPicked] = useState<{ accent: string; mode: 'light' | 'dark' } | null>(had?.accent ? { accent: had.accent, mode: 'light' } : tried ? lookOf(tried.look) : null);
  const accent = picked?.accent ?? cardColors[0] ?? (workspaceAccent || CARD_COLORS[4].toLowerCase());
  const mode = picked?.mode ?? 'light';
  const offered = [...new Set([...cardColors, ...photoColors, ...(workspaceAccent ? [workspaceAccent] : []), ...(tried ? [lookOf(tried.look).accent] : [])])];
  // The cover as the card keeps it: its photo, and what to go back to after a colour.
  const [cover, setCover] = useState<Record<string, string>>(() => {
    if (had) return had.cover;
    const kept = Object.fromEntries(['coverImage', 'coverPhoto', 'coverOwn'].flatMap((k) => (existing[k] ? [[k, existing[k]]] : [])));
    return tried && !Object.keys(kept).length ? triedCover(tried.look) : kept;
  });

  // The workspace's language when it has one; otherwise the script the name is
  // written in, then the language this page is in — so an Arabic card reads right to left.
  const lang: 'ar' | 'en' =
    startTheme.lang === 'ar' || startTheme.lang === 'en'
      ? startTheme.lang
      : isArabic(fullName)
        ? 'ar'
        : /[A-Za-z]/.test(fullName)
          ? 'en'
          : i18n.language?.startsWith('ar')
            ? 'ar'
            : 'en';

  // The apps as the card will have them: the number's first, then the others in the order shown.
  const actions = useMemo(() => firstActions({ mobile, whatsapp, waSame, apps }), [mobile, whatsapp, waSame, apps]);
  const numberProblem = (v: string) => (v.trim() && valueProblem(kindByKey('CALL')!, v) ? t('composer.problems.phone') : null);

  async function readPhoto(file: File | undefined) {
    if (!file) return;
    const id = ++attempt.current;
    const current = () => id === attempt.current;
    setReadError(null);
    setReadBy(null);
    setPhoto((p) => {
      if (p) URL.revokeObjectURL(p);
      return URL.createObjectURL(file);
    });
    setReading(true);
    try {
      const read = await readCardPhoto(file, { ai, current, onProgress: setProgress });
      if (!read) return;
      if (!read.ok) {
        setReadError(read.error);
        return;
      }
      const c = read.contact;
      if (c.name) setFullName(c.name);
      // A card printed in both scripts gives the card its second language.
      setNameAlt(c.nameAlt && c.name && isArabic(c.nameAlt) !== isArabic(c.name) ? c.nameAlt : '');
      if (c.title) setTitle(c.title);
      if (c.company) setCompany(c.company);
      if (c.address) setLocation(c.address);
      const phone = c.phones[0] ?? '';
      const site = c.website ? detectLink(c.website) : null;
      if (phone) setMobile(phone);
      setApps((v) => ({
        ...v,
        ...(c.emails[0] ? { EMAIL: c.emails[0] } : {}),
        ...(site && 'kind' in site ? { [FIRST_PICKS.includes(site.kind.key) ? site.kind.key : 'WEBSITE']: site.value } : {}),
      }));
      if (phone) setWaSame(true);
      setCardColors(read.colors);
      setReadBy(read.by);
    } finally {
      if (current()) {
        setReading(false);
        setProgress(null);
      }
    }
  }

  const [slug, setSlug] = useState(card.slug);
  const [published, setPublished] = useState(false);

  const theme = { accent, mode, cover: 'solid', lang, font };

  /** Finished, and on the way to signing up: what is still being kept by then must not undo that. */
  const finished = useRef(false);
  // Kept as it is written, so leaving the page loses nothing.
  const kept = useMemo<FirstCard>(
    () => ({ fullName, nameAlt, title, company, location, avatar, cover, mobile, whatsapp, waSame, apps, accent: picked || cardColors[0] ? accent : null, ready: false }),
    [fullName, nameAlt, title, company, location, avatar, cover, mobile, whatsapp, waSame, apps, picked, cardColors, accent],
  );
  useEffect(() => {
    if (!before || (!kept.fullName.trim() && !kept.title.trim() && !kept.mobile.trim())) return;
    const timer = setTimeout(() => keepFirstCard({ ...kept, ready: finished.current }), 300);
    return () => clearTimeout(timer);
  }, [before, kept]);

  /** How many of the card's apps are on it already: trying again after a lost connection adds none twice. */
  const added = useRef(0);
  /** The pictures kept here until now, on the server. */
  const uploaded = useRef(new Map<string, string>());
  const onServer = async (url: string) => {
    if (!url.startsWith('data:')) return url;
    const had = uploaded.current.get(url) ?? (await uploadImage(pictureFile(url)));
    uploaded.current.set(url, had);
    return had;
  };

  async function make(): Promise<CardType> {
    // The details typed here are the card's own too, not only its buttons: the
    // studio's Phone and Email fields and the saved contact (vCard) read them.
    const contact = Object.fromEntries(
      Object.entries({
        phone: mobile.trim() || whatsapp.trim(),
        email: (apps.EMAIL ?? '').trim(),
        website: (apps.WEBSITE ?? '').trim(),
        company: company.trim(),
        location: location.trim(),
      }).filter(([, v]) => v),
    );
    const alt = nameAlt.trim() ? { alt: { lang: lang === 'ar' ? 'en' : 'ar', fullName: nameAlt.trim() } } : {};
    const face = await onServer(avatar);
    const top: Record<string, string> = {};
    for (const [k, v] of Object.entries(cover)) top[k] = await onServer(v);
    const updated = await authFetch<CardType>(`/cards/${cardId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        theme,
        vcardData: { ...existing, ...top, ...contact, ...alt, fullName: fullName.trim(), title: title.trim(), avatar: face },
      }),
    });
    // Sequential so ordering on the card matches the order shown here.
    for (const a of actions.slice(added.current)) {
      await authFetch(`/cards/${cardId}/actions`, { method: 'POST', body: JSON.stringify({ type: a.type, config: a.config }) });
      added.current += 1;
    }
    forgetTriedCard();
    forgetFirstCard();
    return updated;
  }

  /** Finishing makes the card and puts it live: a card is for sharing, and the next screen shares it. */
  async function commit() {
    setSaving(true);
    setError('');
    try {
      if (making?.id !== cardId) making = { id: cardId, made: make() };
      const updated = await making.made;
      if (updated?.slug) setSlug(updated.slug);
      setStage('done');
      // The welcome's one step is done: it is not shown on the way out.
      // Told to the page around it too, which read the guide before the card was made.
      void authFetch<OnboardingView>('/account/onboarding', { method: 'PATCH', body: JSON.stringify({ welcomed: true }) })
        .then((view) => window.dispatchEvent(new CustomEvent(ONBOARDING_CHANGED, { detail: view })))
        .catch(() => undefined);
    } catch (e) {
      making = null;
      // Its last step, with everything filled in and the button to try again.
      if (carrying) setStage('channels');
      setError((e as Error).message);
      setSaving(false);
      return;
    } finally {
      setCarrying(false);
    }
    // Made; publishing on its own, so a refusal (a plan's limit) still leaves the card, with the button to try again.
    try {
      await authFetch(`/cards/${cardId}`, { method: 'PATCH', body: JSON.stringify({ isPublished: true }) });
      setPublished(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  const carried = useRef(false);
  useEffect(() => {
    if (!carrying || carried.current) return;
    carried.current = true;
    void commit();
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function publish() {
    setSaving(true);
    setError('');
    try {
      await authFetch(`/cards/${cardId}`, { method: 'PATCH', body: JSON.stringify({ isPublished: true }) });
      setPublished(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // The card as it stands: the same details and apps `commit` saves, drawn by the public page's own component.
  const draft = useMemo<CardType>(
    () => ({
      ...card,
      slug,
      theme: { ...startTheme, ...theme },
      vcardData: { ...existing, ...cover, fullName: fullName.trim(), title: title.trim(), company: company.trim(), location: location.trim(), avatar },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [card, slug, accent, mode, lang, font, cover, fullName, title, company, location, avatar],
  );

  const isPhone = useIsPhone();
  const wide = useMediaQuery('(min-width: 1024px)', true);
  const [windowHeight, setWindowHeight] = useState(800);
  useEffect(() => {
    const update = () => setWindowHeight(window.innerHeight);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  // While something is typed on a phone the keyboard takes half the screen: the card shrinks to its name.
  const [typing, setTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setTypingSoon = (on: boolean) => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(on), on ? 60 : 180);
  };

  const canContinue = stage === 'identity' ? fullName.trim().length > 0 : true;
  const go = (next: Stage) => {
    setMoved(true);
    setStage(next);
    window.scrollTo(0, 0);
  };
  const next = () => go(STEPS[step + 1] ?? 'channels');
  const back = () => go(STEPS[Math.max(0, step - 1)]);
  const finish = () => {
    setNumberLeft(true);
    if (numberProblem(mobile) || (!waSame && numberProblem(whatsapp))) {
      document.getElementById(numberProblem(mobile) ? `${uid}-call` : `${uid}-wa`)?.focus();
      return;
    }
    if (!before) return void commit();
    finished.current = true;
    keepFirstCard({ ...kept, ready: true });
    router.push('/login?mode=register');
  };

  const stripHeight = typing && isPhone ? 150 : Math.round(Math.max(210, Math.min(360, windowHeight * 0.37)));
  const stageView = (height: number, extra: Partial<React.ComponentProps<typeof CardStage>>) => (
    <div inert aria-hidden data-testid="quickstart-preview">
      <CardStage card={draft} sections={NO_SECTIONS} actions={actions} height={height} part={SHOWN[stage]} {...extra} />
    </div>
  );

  const askingValue = asking ? apps[asking.key] : undefined;

  const steps = (
    // Each step only fades in. Waiting for the one before to fade out left it on
    // screen for good when "Continue" was tapped twice in a row.
    <motion.div key={stage} initial={moved ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
      {stage === 'identity' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-3xl font-semibold text-ink">{t(readBy ? 'quickStart.identity.readTitle' : 'quickStart.identity.title')}</h2>
            {readBy && <p className="mt-1 text-md text-muted">{t('quickStart.identity.readSubtitle')}</p>}
          </div>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            data-testid="quickstart-photo"
            onChange={(e) => {
              void readPhoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {reading ? (
            <div className="flex items-center gap-4 rounded-[18px] bg-elevated p-4" role="status">
              {photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" className="h-16 w-24 shrink-0 rounded-[12px] object-cover" />
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-md font-medium text-ink">
                  <Icon name="loader" size={16} className="animate-spin text-accent" /> {t('quickStart.start.reading')}
                </p>
                <p className="mt-1 text-sm text-muted">{progress?.phase === 'loading' ? t('quickStart.start.loadingReader') : t('quickStart.start.readingHint')}</p>
                {progress && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(progress.progress * 100)}%` }} />
                  </div>
                )}
              </div>
            </div>
          ) : null}
          {readError && (
            <p role="alert" className="rounded-[15px] bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
              {t(readError === 'notCard' ? 'quickStart.start.notCard' : 'quickStart.start.readFailed')}
            </p>
          )}
          {readBy === 'deviceArabic' && (
            <p className="rounded-[15px] bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">{t('quickStart.identity.checkArabic')}</p>
          )}

          <Field label={t('profile.fullName')}>
            <input
              ref={nameRef}
              autoFocus={wide && !fullName}
              className="v-field"
              value={fullName}
              onChange={(e) => {
                nameTyped.current = true;
                setFullName(e.target.value);
              }}
              placeholder={t('profile.fullNamePlaceholder')}
              autoComplete="name"
            />
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label={t('profile.jobTitle')}>
              <input ref={titleRef} autoFocus={wide && !!fullName && !title} className="v-field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('profile.jobTitlePlaceholder')} autoComplete="organization-title" />
            </Field>
            <Field label={t('profile.company')}>
              <input className="v-field" value={company} onChange={(e) => setCompany(e.target.value)} placeholder={t('profile.companyPlaceholder')} autoComplete="organization" />
            </Field>
          </div>
          {nameAlt && (
            <Field label={t('quickStart.identity.nameAlt')}>
              <input dir="auto" className="v-field" value={nameAlt} onChange={(e) => setNameAlt(e.target.value)} />
            </Field>
          )}

          {/* Two ways to say more with less typing: a face or logo, and the paper card read for them. */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <ImageUpload
              label={t('profile.avatarLabel')}
              shape="circle"
              crop
              value={avatar}
              onChange={setAvatar}
              onColors={(c) => setPhotoColors((had) => [...new Set([...c, ...had])].slice(0, 5))}
              trigger={({ open, busy }) => (
                <button type="button" onClick={open} className={EXTRA} data-testid="quickstart-avatar">
                  {avatar && !busy ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatar} alt="" className="h-9 w-9 shrink-0 rounded-[10px] object-cover" />
                  ) : (
                    <Icon name={busy ? 'loader' : 'image'} size={20} className={`shrink-0 text-muted ${busy ? 'animate-spin' : ''}`} />
                  )}
                  <span className="min-w-0 leading-snug">{t('infoPart.photo')}</span>
                </button>
              )}
            />
            <button type="button" onClick={() => cameraRef.current?.click()} disabled={reading} className={EXTRA} data-testid="quickstart-scan">
              <Icon name="camera" size={20} className="shrink-0 text-muted" />
              <span className="min-w-0 leading-snug">{t('quickStart.identity.scan')}</span>
            </button>
          </div>
        </div>
      )}

      {stage === 'cover' && (
        <div className="space-y-4">
          <h2 className="text-3xl font-semibold text-ink">{t('quickStart.cover.title')}</h2>
          <CoverPicker
            photo={cover.coverImage ?? ''}
            kept={keptCover(cover)}
            own={cover.coverOwn ?? ''}
            onPhoto={(url) => setCover((c) => withCover(c, url))}
            accent={accent}
            onAccent={(hex) => setPicked({ accent: hex, mode })}
            offered={offered}
            onColors={(c) => setPhotoColors((had) => [...new Set([...c, ...had])].slice(0, 5))}
          />
        </div>
      )}

      {stage === 'channels' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-3xl font-semibold text-ink">{t('quickStart.channels.title')}</h2>
            <p className="mt-1 text-md text-muted">{t('quickStart.channels.subtitle')}</p>
          </div>
          <div className="space-y-1.5">
            <Field label={t('quickStart.channels.mobile')} error={numberLeft ? numberProblem(mobile) : null} errorId={`${uid}-call-err`}>
              <input
                id={`${uid}-call`}
                dir="ltr"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                autoFocus={wide}
                className="v-field tabular rtl:text-right"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                onBlur={() => setNumberLeft(true)}
                aria-invalid={(numberLeft && !!numberProblem(mobile)) || undefined}
                placeholder={t('infoPart.mobilePlaceholder')}
              />
            </Field>
            <label className="flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-sm text-ink">
              <input type="checkbox" checked={waSame} onChange={(e) => setWaSame(e.target.checked)} className="h-5 w-5 rounded accent-[var(--v-accent)]" data-testid="quickstart-wa-same" />
              {t('quickStart.channels.waSame')}
            </label>
            {!waSame && (
              <Field label={t('quickStart.channels.whatsappOther')} error={numberLeft ? numberProblem(whatsapp) : null} errorId={`${uid}-wa-err`}>
                <input id={`${uid}-wa`} dir="ltr" type="tel" inputMode="tel" className="v-field tabular rtl:text-right" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder={t('quickStart.channels.whatsappOtherPlaceholder')} />
              </Field>
            )}
          </div>
          <Grid testId="quickstart-apps">
            {FIRST_PICKS.map((key) => {
              const kind = kindByKey(key)!;
              return (
                <AppTile
                  key={key}
                  kind={kind}
                  label={shortName(kind, locale)}
                  state={apps[key]?.trim() ? 'on' : undefined}
                  pressed={!!apps[key]?.trim()}
                  onClick={() => setAsking(kind)}
                  testId={`quickstart-app-${key}`}
                />
              );
            })}
          </Grid>
        </div>
      )}

      {stage === 'done' && (
        <div className="mx-auto max-w-[420px] space-y-5 text-center">
          <div>
            <h2 className="text-4xl font-semibold text-ink">{t(published ? 'quickStart.done.liveTitle' : 'quickStart.done.title')}</h2>
            <p className="mt-1.5 text-md text-muted">{t(published ? 'quickStart.done.liveSubtitle' : 'quickStart.done.subtitle')}</p>
          </div>
          {published ? (
            <>
              <ShareCard slug={slug} />
              <ShareButtons slug={slug} name={fullName.trim()} />
              <InstallInvite />
            </>
          ) : (
            <button onClick={() => void publish()} disabled={saving} className="v-btn !h-[52px] w-full text-md" data-testid="quickstart-publish">
              {saving ? t('quickStart.saving') : t('quickStart.done.publish')}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <a href={published ? `/c/${slug}` : `/preview/${cardId}`} target="_blank" rel="noreferrer" className="v-btn v-btn-ghost !h-[52px] text-md">
              {t('quickStart.done.see')}
            </a>
            <button onClick={onDone} className="v-btn v-btn-ghost !h-[52px] text-md" data-testid="quickstart-edit">
              {t('quickStart.done.edit')}
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );

  const problem = error && <p role="alert" className="mb-2.5 text-sm font-medium text-red-600 dark:text-red-400">{error}</p>;
  // Said by the button it is about, in sight wherever the step is scrolled to.
  const buttons = step >= 0 && (
    <>
      {problem}
      <div className="flex gap-2">
        {step > 0 && (
          <button onClick={back} className="v-btn v-btn-ghost !h-[54px] px-6 text-md">
            {t('quickStart.back')}
          </button>
        )}
        {step < STEPS.length - 1 ? (
          <button onClick={next} disabled={!canContinue} data-testid="quickstart-next" className="v-btn !h-[54px] min-w-0 flex-1 text-lg font-semibold disabled:opacity-40">
            {t('quickStart.next')}
          </button>
        ) : (
          <button onClick={finish} disabled={saving} className="v-btn !h-[54px] min-w-0 flex-1 text-lg font-semibold disabled:opacity-50" data-testid="quickstart-finish">
            {saving ? t('quickStart.saving') : t(before ? 'quickStart.keep' : 'quickStart.finish')}
          </button>
        )}
      </div>
    </>
  );
  const skip = step === 0 && before ? (
    <p className="mt-5 flex min-h-11 items-center justify-center gap-1.5 text-md text-muted lg:hidden">
      {t('auth:register.switchPrompt')}
      <Link href="/login" className="v-hit font-medium text-accent">
        {t('auth:register.switchAction')}
      </Link>
    </p>
  ) : step === 0 && (
    <button onClick={onSkip} className="mt-5 flex min-h-11 w-full items-center justify-center text-sm text-muted hover:text-ink">
      {t('quickStart.skip')}
    </button>
  );
  const count = step >= 0 && (
    <span className="tabular text-sm text-muted" data-testid="quickstart-step">
      {t('quickStart.count', { step: step + 1, total: STEPS.length })}
    </span>
  );
  const waiting = <Waiting />;
  // The card was made before the account: nothing to ask, only to save.
  if (carrying) return <Waiting>{t('quickStart.carrying')}</Waiting>;

  return (
    <>
      {wide ? (
        <div className="flex h-[calc(100vh-72px)]">
          <div className="flex w-[470px] shrink-0 flex-col border-e border-line bg-surface">
            <div className="min-h-0 flex-1 overflow-y-auto px-7 py-7">
              {count && <p className="mb-2">{count}</p>}
              {ready ? steps : waiting}
              {step < 0 && problem}
              {skip}
            </div>
            {buttons && <div className="border-t border-line px-7 py-4">{buttons}</div>}
          </div>
          <aside aria-label={t('quickStart.preview')} className="flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-canvas">
            {stageView(Math.max(420, Math.min(780, windowHeight - 72 - 48)), {})}
          </aside>
        </div>
      ) : (
        // On a phone this is a screen of its own (AppShell's `screen`), with its own way back.
        <div className="flex min-h-[100dvh] flex-col bg-surface">
          <div className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-1 bg-surface pe-4 ps-1" data-testid="quickstart-bar">
            {step > 0 ? (
              <button type="button" onClick={back} aria-label={t('quickStart.back')} className={BACK}>
                <Icon name="arrow" size={18} className="rotate-180 rtl:rotate-0" />
              </button>
            ) : (
              <Link href={before ? '/' : '/cards'} aria-label={t(before ? 'quickStart.back' : 'commandBar.backToCards')} className={BACK}>
                <Icon name="arrow" size={18} className="rotate-180 rtl:rotate-0" />
              </Link>
            )}
            <p className="min-w-0 flex-1 truncate text-lg font-semibold text-ink">{t('quickStart.bar')}</p>
            {count}
          </div>
          {step >= 0 && (
            <div className="sticky top-14 z-20 flex shrink-0 justify-center overflow-hidden bg-elevated pt-[18px] transition-[height] duration-200" style={{ height: stripHeight + 18 }}>
              {stageView(stripHeight, { still: true, short: typing && isPhone, scale: 0.62, className: 'rounded-b-none' })}
            </div>
          )}
          <div
            className="mx-auto w-full max-w-[620px] flex-1 px-4 pb-6 pt-5 [&_input]:scroll-mt-72"
            onFocusCapture={(e) => isPhone && (e.target as HTMLElement).matches('input:not([type=file]):not([type=color]):not([type=checkbox])') && setTypingSoon(true)}
            onBlurCapture={() => setTypingSoon(false)}
          >
            {ready ? steps : waiting}
            {step < 0 && problem}
            {skip}
          </div>
          {buttons && <div className="sticky bottom-0 z-20 mx-auto w-full max-w-[620px] bg-surface px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">{buttons}</div>}
        </div>
      )}

      <LinkComposer
        kind={asking}
        action={asking && askingValue ? { id: asking.key, type: asking.type, order: 0, isActive: true, config: configFor(asking, askingValue) } : null}
        plain
        onClose={() => setAsking(null)}
        onSubmit={async ({ config }) => {
          if (asking) setApps((v) => ({ ...v, [asking.key]: valueOf(asking, config) }));
          setAsking(null);
        }}
        onDelete={() => {
          if (asking) setApps((v) => ({ ...v, [asking.key]: '' }));
          setAsking(null);
        }}
      />
    </>
  );
}

const BACK = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-ink active:bg-elevated';
const EXTRA = 'flex h-full min-h-[60px] w-full items-center gap-2.5 rounded-[15px] bg-elevated px-3.5 py-2.5 text-start text-sm text-ink transition-colors hover:bg-line disabled:opacity-50';

/** The colour of a look tried on the home page, and its cover photo. */
const lookOf = (key: string): { accent: string; mode: 'light' | 'dark' } => ({ accent: tryLook(key).accent, mode: 'light' });
function triedCover(key: string): Record<string, string> {
  const photo = lookPhoto(tryLook(key));
  return photo ? withCover({}, photo) : {};
}

'use client';

import Link from 'next/link';
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { authFetch, peek, type Card as CardType, type CardAction, type Me, type Section } from '@/lib/client';
import { ONBOARDING_CHANGED } from '@/lib/onboarding';
import type { OnboardingView } from '@vertex/shared';
import { Icon } from '@/components/Icon';
import { ImageUpload } from '@/components/ImageUpload';
import ShareCard from '@/components/ShareCard';
import { ShareButtons } from '@/components/cards/PublishedSheet';
import type { ReadProgress } from '@/lib/card-reader';
import { photoCanvas } from '@/lib/card-reader';
import { paletteFromImage } from '@/lib/palette';
import type { CardFont } from '@/lib/profile';
import { PublicProfile } from '@/components/profile/PublicProfile';
import { useStudioProfile } from '@/components/preview/useStudioProfile';
import { readCardPhoto, scanAvailable, type ReadBy } from '@/lib/read-card';

/**
 * The channels a card is worth having on day one. Each maps to the same action
 * type the full studio creates, so nothing here is a special case downstream.
 */
const CHANNELS = [
  { key: 'whatsapp', type: 'WHATSAPP', field: 'phone', color: '#25d366', icon: 'whatsapp', dir: 'ltr' },
  { key: 'call',     type: 'CALL',     field: 'phone', color: '#10b981', icon: 'phone',    dir: 'ltr' },
  { key: 'email',    type: 'EMAIL',    field: 'email', color: '#ef4444', icon: 'mail',     dir: 'ltr' },
  { key: 'linkedin', type: 'LINKEDIN', field: 'url',   color: '#0a66c2', icon: 'linkedin', dir: 'ltr' },
  { key: 'website',  type: 'WEBSITE',  field: 'url',   color: '#2563eb', icon: 'globe',    dir: 'ltr' },
] as const;

type ChannelKey = (typeof CHANNELS)[number]['key'];

/** A deliberately short list — the full 19 are under Design in the Studio. */
type Look = { key: string; id: string; accent: string; mode: 'light' | 'dark'; from?: 'card' | 'logo' | 'workspace' };
const LOOKS: Look[] = [
  { key: 'swiss-blue', id: 'swiss-blue',   accent: '#2563eb', mode: 'light' as const },
  { key: 'swiss-green', id: 'swiss-green',  accent: '#15803d', mode: 'light' as const },
  { key: 'swiss-violet', id: 'swiss-violet', accent: '#7c3aed', mode: 'light' as const },
  { key: 'noir-blue', id: 'noir-blue',    accent: '#60a5fa', mode: 'dark'  as const },
  { key: 'noir-amber', id: 'noir-amber',   accent: '#fbbf24', mode: 'dark'  as const },
  { key: 'carbon', id: 'carbon',       accent: '#ffffff', mode: 'dark'  as const },
];

/** The steps shown in the progress bar; after them, the card live and ready to share. */
const STEPS = ['identity', 'channels'] as const;
type Stage = (typeof STEPS)[number] | 'done';

/** A card this new has none; one array, so the preview does not redraw for it. */
const NO_SECTIONS: Section[] = [];

const isArabic = (s: string) => /[؀-ۿ]/.test(s);

/**
 * The quickest path to a usable card, in two short steps: who you are (a
 * photo of the paper card can fill it in) and how to reach you. What the
 * account already knows (the owner's name and email) is filled in, one mobile
 * number serves both calls and WhatsApp, and finishing publishes the card, so
 * the last screen is its link and QR code, with the look to change there if
 * wanted. It writes through the same endpoints the studio uses and commits
 * once at the end, so stepping back never leaves the card half-saved.
 */
export default function QuickStart({
  cardId,
  card,
  onDone,
  onSkip,
}: {
  cardId: string;
  card: CardType;
  /** Called to leave for the studio after the card is made; the parent reloads it. */
  onDone: () => void;
  /** Leave the guided path without saving anything. */
  onSkip: () => void;
}) {
  const { t, i18n } = useTranslation('cardEditor');
  const uid = useId();
  const [stage, setStage] = useState<Stage>('identity');
  const step = (STEPS as readonly string[]).indexOf(stage);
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
  const [fullName, setFullName] = useState(existing.fullName || known?.name?.trim() || '');
  const nameRef = useRef<HTMLInputElement>(null);
  /** Typed in by the owner: never written over. */
  const nameTyped = useRef(false);
  const [nameAlt, setNameAlt] = useState('');
  const [title, setTitle] = useState(existing.title ?? existing.org ?? '');
  const [company, setCompany] = useState(existing.company ?? '');
  const [location, setLocation] = useState(existing.location ?? '');
  const [avatar, setAvatar] = useState(existing.avatar ?? '');
  const [values, setValues] = useState<Partial<Record<ChannelKey, string>>>(() => (known?.email ? { email: known.email } : {}));
  // One mobile number for calls and WhatsApp, as for most people; unticked, WhatsApp gets its own.
  const [waSame, setWaSame] = useState(true);
  const [font] = useState<CardFont>('modern');
  const titleRef = useRef<HTMLInputElement>(null);

  // Not in memory yet: the form waits for it (briefly, at most), so nothing is
  // filled in under someone already typing.
  const [ready, setReady] = useState(Boolean(existing.fullName || known));
  useEffect(() => {
    if (ready) return;
    let live = true;
    const giveUp = setTimeout(() => live && setReady(true), 2000);
    authFetch<Me>('/auth/me')
      .then((me) => {
        if (!live || !me || me.id !== card.ownerId || nameTyped.current) return;
        if (me.name?.trim()) setFullName((n) => n || me.name!.trim());
        if (me.email) setValues((v) => (v.email === undefined ? { ...v, email: me.email } : v));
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
    void scanAvailable().then(setAi);
  }, []);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<ReadProgress | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [readBy, setReadBy] = useState<ReadBy | null>(null);
  const [readError, setReadError] = useState<'notCard' | 'read' | null>(null);
  const attempt = useRef(0);
  const cameraRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const [cardColors, setCardColors] = useState<string[]>([]);
  const [logoColors, setLogoColors] = useState<string[]>([]);

  // A card created in a workspace starts in its brand colour and language
  // (see createBlankCard); offer that colour first so finishing keeps it.
  const startTheme = (card.theme ?? {}) as Record<string, unknown>;
  const startAccent = typeof startTheme.accent === 'string' ? startTheme.accent.toLowerCase() : '';
  const looks = useMemo<Look[]>(() => {
    const own: Look[] = [
      ...logoColors.slice(0, 2).map((accent, i) => ({ key: `logo-${i}`, id: 'swiss-blue', accent, mode: 'light' as const, from: 'logo' as const })),
      ...cardColors.slice(0, 2).map((accent, i) => ({ key: `card-${i}`, id: 'swiss-blue', accent, mode: 'light' as const, from: 'card' as const })),
    ];
    const workspace: Look[] =
      startAccent && !LOOKS.some((l) => l.accent === startAccent && l.mode === 'light')
        ? [{ key: 'workspace', id: 'swiss-blue', accent: startAccent, mode: 'light', from: 'workspace' }]
        : [];
    return [...own, ...workspace, ...LOOKS].slice(0, 9);
  }, [startAccent, cardColors, logoColors]);
  const [lookKey, setLookKey] = useState<string | null>(null);
  // The owner's pick; until then, the paper card's or logo's own colour, else the workspace's.
  const look = looks.find((l) => l.key === lookKey) ?? looks.find((l) => l.from) ?? looks.find((l) => l.accent === startAccent) ?? looks[0];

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

  // What each button will hold: WhatsApp is the mobile number unless the owner gave it its own.
  const filled = useMemo<Partial<Record<ChannelKey, string>>>(
    () => ({ ...values, whatsapp: waSame ? values.call : values.whatsapp }),
    [values, waSame],
  );
  const chosen = useMemo(() => CHANNELS.filter((c) => (filled[c.key] ?? '').trim().length > 0), [filled]);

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
      const linkedin = c.website && /linkedin\.com/i.test(c.website) ? c.website : '';
      setValues((v) => ({
        ...v,
        ...(phone ? { call: phone } : {}),
        ...(c.emails[0] ? { email: c.emails[0] } : {}),
        ...(linkedin ? { linkedin } : c.website ? { website: c.website } : {}),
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

  async function readLogo(file: File | undefined) {
    if (!file) return;
    try {
      const colors = paletteFromImage(await photoCanvas(file, 400), 3);
      setLogoColors(colors);
      if (colors.length) void applyLook('logo-0', colors[0]);
    } catch {
      /* a picture the browser cannot open: nothing offered */
    }
  }

  const [slug, setSlug] = useState(card.slug);
  const [published, setPublished] = useState(false);

  const themeOf = (l: Look) => ({ accent: l.accent, mode: l.mode, cover: 'gradient', lang, font });

  /** Finishing makes the card and puts it live: a card is for sharing, and the next screen shares it. */
  async function commit() {
    setSaving(true);
    setError('');
    // The details typed here are the card's own too, not only its buttons: the
    // studio's Phone and Email fields and the saved contact (vCard) read them.
    const typed = (k: ChannelKey) => (filled[k] ?? '').trim();
    const contact = Object.fromEntries(
      Object.entries({
        phone: typed('call') || typed('whatsapp'),
        email: typed('email'),
        website: typed('website'),
        company: company.trim(),
        location: location.trim(),
      }).filter(([, v]) => v),
    );
    const alt = nameAlt.trim() ? { alt: { lang: lang === 'ar' ? 'en' : 'ar', fullName: nameAlt.trim() } } : {};
    try {
      const updated = await authFetch<CardType>(`/cards/${cardId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          templateId: look.id,
          theme: themeOf(look),
          vcardData: { ...existing, ...contact, ...alt, fullName: fullName.trim(), title: title.trim(), avatar },
        }),
      });
      if (updated?.slug) setSlug(updated.slug);

      // Sequential so ordering on the card matches the order shown here.
      for (const c of chosen) {
        await authFetch(`/cards/${cardId}/actions`, {
          method: 'POST',
          body: JSON.stringify({
            type: c.type,
            config: { [c.field]: typed(c.key), isQuick: true },
          }),
        });
      }
      setStage('done');
      // The welcome's one step is done: it is not shown on the way out.
      // Told to the page around it too, which read the guide before the card was made.
      void authFetch<OnboardingView>('/account/onboarding', { method: 'PATCH', body: JSON.stringify({ welcomed: true }) })
        .then((view) => window.dispatchEvent(new CustomEvent(ONBOARDING_CHANGED, { detail: view })))
        .catch(() => undefined);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
      return;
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

  /** A look picked once the card is live: it changes at once, as the preview shows. */
  async function applyLook(key: string, accent?: string) {
    setLookKey(key);
    if (stage !== 'done') return;
    const l = looks.find((x) => x.key === key) ?? (accent ? { key, id: 'swiss-blue', accent, mode: 'light' as const } : null);
    if (!l) return;
    try {
      await authFetch(`/cards/${cardId}`, { method: 'PATCH', body: JSON.stringify({ templateId: l.id, theme: themeOf(l) }) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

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

  // The card as it stands, for the preview: the same details and buttons
  // `commit` saves, drawn by the public page's own component. It follows the
  // typing rather than holding it up.
  const draft = useMemo<{ card: CardType; actions: CardAction[] }>(
    () => ({
      card: {
        ...card,
        slug,
        theme: { ...startTheme, ...themeOf(look) },
        vcardData: { ...existing, fullName: fullName.trim(), title: title.trim(), company: company.trim(), location: location.trim(), avatar },
      },
      actions: chosen.map((c, order) => ({ id: c.key, type: c.type, order, isActive: true, config: { [c.field]: (filled[c.key] ?? '').trim(), isQuick: true } })),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [card, slug, look, lang, font, fullName, title, company, location, avatar, chosen, filled],
  );
  const shown = useDeferredValue(draft);
  const profile = useStudioProfile({ card: shown.card, sections: NO_SECTIONS, actions: shown.actions, slug });

  const canContinue = stage === 'identity' ? fullName.trim().length > 0 : true;
  const next = () => setStage(STEPS[step + 1] ?? 'channels');
  const back = () => setStage(STEPS[Math.max(0, step - 1)]);

  return (
    <div className="mx-auto max-w-5xl pb-2 sm:px-4 md:py-8">
      {/* On a phone this is a screen of its own (AppShell's `screen`), with its own way back. */}
      <div className="sticky top-0 z-20 -mx-5 -mt-6 mb-5 flex h-14 items-center gap-1 border-b border-line bg-surface/95 px-1 backdrop-blur md:hidden" data-testid="quickstart-bar">
        <Link href="/cards" aria-label={t('commandBar.backToCards')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted active:bg-elevated">
          <Icon name="arrow" size={17} className="rotate-180 rtl:rotate-0" />
        </Link>
        <p className="truncate text-base font-semibold text-ink">{t(stage === 'done' ? 'quickStart.barDone' : 'quickStart.bar')}</p>
      </div>
      {/* Progress, for the two steps */}
      {step >= 0 && (
        <div className="mb-8 flex items-center gap-3">
          {STEPS.map((s, i) => (
            <div key={s} className="flex flex-1 items-center gap-3">
              <div className="flex-1">
                <div className={`h-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-accent' : 'bg-line'}`} />
                <p className={`mt-2 text-2xs font-semibold ${i === step ? 'text-ink' : 'text-faint'}`}>{t(`quickStart.steps.${s}`)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* minmax(0,1fr): without it the one column on a phone grows to its widest
          content (the share card, the colour picker) and runs off the screen. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* ---------- panel ---------- */}
        <div>
          {!ready ? (
            <div role="status" className="flex items-center gap-2 py-16 text-sm text-muted">
              <Icon name="loader" size={16} className="animate-spin text-accent" />
            </div>
          ) : (
          <AnimatePresence mode="wait">
            <motion.div key={stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
              {stage === 'identity' && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-3xl font-semibold tracking-tight text-ink">{t(readBy ? 'quickStart.identity.readTitle' : 'quickStart.identity.title')}</h2>
                    <p className="mt-1 text-base text-muted">{t(readBy ? 'quickStart.identity.readSubtitle' : 'quickStart.identity.subtitle')}</p>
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
                    <div className="flex items-center gap-4 rounded-2xl p-4 ring-1 ring-inset ring-accent/40" role="status">
                      {photo && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover ring-1 ring-line" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-base font-medium text-ink">
                          <Icon name="loader" size={16} className="animate-spin text-accent" /> {t('quickStart.start.reading')}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {progress?.phase === 'loading' ? t('quickStart.start.loadingReader') : t('quickStart.start.readingHint')}
                        </p>
                        {progress && (
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(progress.progress * 100)}%` }} />
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    !readBy && (
                      <button
                        type="button"
                        onClick={() => cameraRef.current?.click()}
                        className="flex w-full items-center gap-3 rounded-2xl bg-accent/[0.06] p-3.5 text-start ring-1 ring-inset ring-accent/30 transition-colors hover:bg-accent/[0.1]"
                        data-testid="quickstart-scan"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
                          <Icon name="camera" size={19} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-ink">{t('quickStart.identity.scan')}</span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-muted">{t('quickStart.identity.scanHint')}</span>
                        </span>
                        <Icon name="arrow" size={14} className="shrink-0 text-accent rtl:rotate-180" />
                      </button>
                    )
                  )}
                  {readError && (
                    <p role="alert" className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
                      {t(readError === 'notCard' ? 'quickStart.start.notCard' : 'quickStart.start.readFailed')}
                    </p>
                  )}
                  {readBy === 'deviceArabic' && (
                    <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">{t('quickStart.identity.checkArabic')}</p>
                  )}

                  <div className="space-y-1.5">
                    <label htmlFor={`${uid}-name`} className="text-2xs font-semibold text-muted">
                      {t('profile.fullName')}
                    </label>
                    <input
                      id={`${uid}-name`}
                      ref={nameRef}
                      autoFocus={!fullName}
                      className="v-field font-semibold"
                      value={fullName}
                      onChange={(e) => {
                        nameTyped.current = true;
                        setFullName(e.target.value);
                      }}
                      placeholder={t('profile.fullNamePlaceholder')}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor={`${uid}-title`} className="text-2xs font-semibold text-muted">
                        {t('profile.jobTitle')}
                      </label>
                      <input id={`${uid}-title`} ref={titleRef} autoFocus={!!fullName && !title} className="v-field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('profile.jobTitlePlaceholder')} />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor={`${uid}-company`} className="text-2xs font-semibold text-muted">
                        {t('profile.company')}
                      </label>
                      <input
                        id={`${uid}-company`}
                        className="v-field"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder={t('profile.companyPlaceholder')}
                        autoComplete="organization"
                      />
                    </div>
                  </div>

                  {nameAlt && (
                    <div className="space-y-1.5">
                      <label htmlFor={`${uid}-alt`} className="text-2xs font-semibold text-muted">
                        {t('quickStart.identity.nameAlt')}
                      </label>
                      <input id={`${uid}-alt`} dir="auto" className="v-field" value={nameAlt} onChange={(e) => setNameAlt(e.target.value)} />
                    </div>
                  )}

                  <div className="rounded-xl border border-line bg-canvas/30 p-4">
                    <ImageUpload label={t('profile.avatarLabel')} shape="circle" crop value={avatar} onChange={setAvatar} />
                  </div>
                </div>
              )}

              {stage === 'channels' && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-3xl font-semibold tracking-tight text-ink">{t('quickStart.channels.title')}</h2>
                    <p className="mt-1 text-base text-muted">{t('quickStart.channels.subtitle')}</p>
                  </div>

                  <div className="space-y-2.5">
                    {/* One mobile number, for calls and, unless said otherwise, WhatsApp. */}
                    <div className={`rounded-xl border p-3 transition-colors ${(values.call ?? '').trim() ? 'border-accent/40 bg-accent-soft/30' : 'border-line bg-surface'}`}>
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: '#10b981' }}>
                          <Icon name="phone" size={16} />
                        </span>
                        {/* On a phone the name sits over its field, which then has room for a whole email or link. */}
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                        <label htmlFor={`${uid}-call`} className="shrink-0 text-sm font-semibold text-ink sm:w-24">
                          {t('quickStart.channels.mobile')}
                        </label>
                        <input
                          id={`${uid}-call`}
                          dir="ltr"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          autoFocus
                          className="v-field w-full text-sm sm:!h-9 sm:w-auto sm:flex-1"
                          value={values.call ?? ''}
                          onChange={(e) => setValues((v) => ({ ...v, call: e.target.value }))}
                          placeholder={t('quickStart.channels.mobilePlaceholder')}
                        />
                        </div>
                      </div>
                      <label className="mt-2.5 flex cursor-pointer items-center gap-2 ps-12 text-sm text-ink">
                        <input type="checkbox" checked={waSame} onChange={(e) => setWaSame(e.target.checked)} className="h-4 w-4 accent-[#25d366]" data-testid="quickstart-wa-same" />
                        <Icon name="whatsapp" size={15} className="text-[#25d366]" />
                        {t('quickStart.channels.waSame')}
                      </label>
                    </div>

                    {CHANNELS.filter((c) => c.key !== 'call' && (c.key !== 'whatsapp' || !waSame)).map((c) => {
                      const value = values[c.key] ?? '';
                      const on = value.trim().length > 0;
                      const other = c.key === 'whatsapp';
                      return (
                        <div
                          key={c.key}
                          className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${on ? 'border-accent/40 bg-accent-soft/30' : 'border-line bg-surface'}`}
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: c.color }}>
                            <Icon name={c.icon} size={16} />
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                          <label htmlFor={`${uid}-${c.key}`} className="shrink-0 text-sm font-semibold text-ink sm:w-24">
                            {t(other ? 'quickStart.channels.whatsappOther' : `quickStart.channels.${c.key}`)}
                          </label>
                          <input
                            id={`${uid}-${c.key}`}
                            dir={c.dir}
                            type={c.field === 'phone' ? 'tel' : c.field === 'email' ? 'email' : 'url'}
                            className="v-field w-full text-sm sm:!h-9 sm:w-auto sm:flex-1"
                            value={value}
                            onChange={(e) => setValues((v) => ({ ...v, [c.key]: e.target.value }))}
                            placeholder={t(other ? 'quickStart.channels.whatsappOtherPlaceholder' : `quickStart.channels.${c.key}Placeholder`)}
                          />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-faint">{t('quickStart.channels.hint')}</p>
                </div>
              )}

              {stage === 'done' && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-3xl font-semibold tracking-tight text-ink">{t(published ? 'quickStart.done.liveTitle' : 'quickStart.done.title')}</h2>
                    <p className="mt-1 text-base text-muted">{t(published ? 'quickStart.done.liveSubtitle' : 'quickStart.done.subtitle')}</p>
                  </div>
                  {published ? (
                    <>
                      <ShareButtons slug={slug} name={fullName.trim()} />
                      <ShareCard slug={slug} />
                    </>
                  ) : (
                    <div className="flex flex-wrap gap-2.5">
                      <button onClick={() => void publish()} disabled={saving} className="v-btn !h-11 px-6 text-sm font-semibold" data-testid="quickstart-publish">
                        <Icon name="share" size={15} /> {saving ? t('quickStart.saving') : t('quickStart.done.publish')}
                      </button>
                      <a href={`/preview/${cardId}`} target="_blank" rel="noreferrer" className="v-btn v-btn-ghost !h-11 px-5 text-sm">
                        <Icon name="eye" size={15} /> {t('quickStart.done.see')}
                      </a>
                    </div>
                  )}
                  {published && (
                    <section className="rounded-2xl p-4 ring-1 ring-inset ring-line" aria-labelledby={`${uid}-look`}>
                      <h3 id={`${uid}-look`} className="text-base font-semibold text-ink">{t('quickStart.done.look')}</h3>
                      <p className="mt-0.5 text-xs text-muted">{t('quickStart.done.lookHint')}</p>
                      <div className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-9">
                        {looks.map((l) => (
                          <button
                            key={l.key}
                            type="button"
                            onClick={() => void applyLook(l.key)}
                            aria-pressed={look.key === l.key}
                            aria-label={l.from ? t(`quickStart.look.from.${l.from}`) : l.id}
                            title={l.from ? t(`quickStart.look.from.${l.from}`) : undefined}
                            className={`relative aspect-square rounded-xl border-2 transition-all ${look.key === l.key ? 'border-accent shadow-md' : 'border-line hover:border-line-strong'}`}
                            style={{ background: l.mode === 'dark' ? '#0f1115' : '#ffffff' }}
                          >
                            <span className="absolute inset-x-0 top-0 block h-1/2 rounded-t-[10px]" style={{ background: l.accent, opacity: l.mode === 'dark' ? 0.8 : 1 }} />
                            <span className="absolute left-1/2 top-1/2 block h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ background: l.accent, borderColor: l.mode === 'dark' ? '#0f1115' : '#fff' }} />
                          </button>
                        ))}
                      </div>
                      <input
                        ref={logoRef}
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        data-testid="quickstart-logo"
                        onChange={(e) => {
                          void readLogo(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <button type="button" onClick={() => logoRef.current?.click()} className="v-btn v-btn-ghost mt-3 text-sm">
                        <Icon name="sparkle" size={14} /> {t('quickStart.look.logo')}
                      </button>
                    </section>
                  )}
                  <div className="flex flex-wrap gap-2.5">
                    <a href={`/c/${slug}`} target="_blank" rel="noreferrer" className={`v-btn v-btn-ghost !h-11 px-5 text-sm ${published ? '' : 'hidden'}`}>
                      <Icon name="eye" size={15} /> {t('quickStart.done.see')}
                    </a>
                    <button onClick={onDone} className="v-btn v-btn-ghost !h-11 px-5 text-sm" data-testid="quickstart-edit">
                      <Icon name="edit" size={15} /> {t('quickStart.done.edit')}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
          )}

          {error && <p className="mt-4 text-sm font-semibold text-red-500">{error}</p>}

          {/* Navigation: on a phone it stays in reach at the bottom of the screen. */}
          {step >= 0 && (
            <div className="sticky bottom-0 z-10 -mx-5 mt-8 flex items-center gap-3 border-t border-line bg-surface/95 px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:pb-0 md:pt-5 md:backdrop-blur-none">
              {step > 0 && (
                <button onClick={back} className="v-btn v-btn-ghost !h-11 px-5 text-sm font-semibold md:!h-10">
                  {t('quickStart.back')}
                </button>
              )}

              {step < STEPS.length - 1 ? (
                <button onClick={next} disabled={!canContinue} className="v-btn !h-11 px-6 text-sm font-semibold md:!h-10 disabled:opacity-40">
                  {t('quickStart.next')}
                </button>
              ) : (
                <button onClick={() => void commit()} disabled={saving} className="v-btn !h-11 px-6 text-sm font-semibold md:!h-10 disabled:opacity-50" data-testid="quickstart-finish">
                  {saving ? t('quickStart.saving') : t('quickStart.finish')}
                </button>
              )}

              <button onClick={onSkip} className="v-hit ms-auto text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">
                {t('quickStart.skip')}
              </button>
            </div>
          )}
        </div>

        {/* The card itself, drawn as visitors will see it: what is typed here is what they get. */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <p className="mb-2 text-xs font-medium text-muted">{t('quickStart.preview')}</p>
          <div inert aria-hidden data-testid="quickstart-preview" className="overflow-clip rounded-[22px] shadow-lg ring-1 ring-line lg:max-h-[calc(100vh-8rem)]">
            <PublicProfile profile={profile} preview inline />
          </div>
        </aside>
      </div>
    </div>
  );
}

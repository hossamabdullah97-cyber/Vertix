'use client';

import { useCallback, useEffect, useRef, useState, useMemo, use } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import QRCode from 'qrcode';
import { motion, AnimatePresence } from 'framer-motion';
import { offerUndo } from '@/lib/undo';
import { problemOf, useChecks } from '@/lib/validate';
import { FieldError } from '@/components/ui/FieldError';
import { authFetch, getToken, peek, remember, type Card as CardType, type Section, type CardAction, type NfcTag } from '@/lib/client';

import { TEMPLATES, type Template } from '@/lib/templates';
import { TemplateMarketplace } from '@/components/TemplateMarketplace';
import { CardProfiles } from '@/components/CardProfiles';
import PaymentLinksManager, { type PaymentLinkRow } from '@/components/cards/PaymentLinksManager';
import { LinksPanel } from '@/components/cards/LinksPanel';
import { BrandBubble, LinkComposer, type LinkDraft } from '@/components/cards/LinkComposer';
import { LINK_CATEGORIES, LINK_KINDS, configFor, kindOf, quickByDefault, type Found, type LinkKind } from '@/lib/link-kinds';
import QuickStart from '@/components/cards/QuickStart';
import NfcProgrammer from '@/components/nfc/NfcProgrammer';
import AppShell from '@/components/AppShell';
import nextDynamic from 'next/dynamic';
// The live-preview simulator (device frames, 3D NFC, QR, heavy motion) loads on
// demand so the editor shell is interactive sooner.
const LivePreview = nextDynamic(() => import('@/components/preview/LivePreview'), {
  loading: () => <div className="v-skeleton mx-auto h-[620px] w-[320px] rounded-[44px]" />,
});
import ShareCard from '@/components/ShareCard';
import { PublishedSheet } from '@/components/cards/PublishedSheet';
import { CARD_FONTS, COVER_STYLES, FONT_STACKS, LAYOUTS, LINK_STYLES, fontOf, layoutOf, linkStyleOf, modeOf, type CardFont, type CoverStyle, type Layout, type LinkStyle, type ThemeMode } from '@/lib/profile';
import { Toggle } from '@/components/ui/Toggle';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { MeetingHours } from '@/components/cards/MeetingHours';
import { SecondLanguage, type AltIdentity } from '@/components/cards/SecondLanguage';
import { shade } from '@/lib/color';
import { paletteFromImage } from '@/lib/palette';
import { PresenceBadge, useCardPresence } from '@/components/cards/Presence';
import { Icon } from '@/components/Icon';
import { ImageUpload } from '@/components/ImageUpload';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { MoveCard } from '@/components/cards/MoveCard';
import { useIsPhone } from '@/lib/useIsPhone';
import { OnCardEditor } from '@/components/cards/OnCardEditor';
import { PartFields } from '@/components/cards/PartFields';
import { AccountsForm, type AccountChange } from '@/components/cards/AccountsForm';
import { accountKind } from '@/lib/accounts';
import { Sheet } from '@/components/ui/Sheet';

const SWATCHES = ['#2563eb', '#1d4ed8', '#06b6d4', '#0ea5e9', '#10b981', '#16a34a', '#ec4899', '#f97316', '#eab308', '#ffffff', '#09090b'];

/**
 * The single canonical shape persisted for a card's identity + theme. Both the
 * auto-save effect and the manual save build the request body from this helper,
 * so there is exactly one serialization of "what the editor holds".
 */
function identityPayload(
  slug: string,
  templateId: string,
  vcard: Record<string, string>,
  theme: { accent: string; mode: string; cover: string; lang: string; links: LinkStyle; openInApp: boolean; layout: Layout; brand: boolean; font: CardFont },
) {
  return { slug, templateId, theme, vcardData: vcard };
}

/** The five parts of the Studio, in the order a card is made. */
const TAB_IDS = ['card', 'profile', 'links', 'design', 'extras', 'settings'] as const;
type TabId = (typeof TAB_IDS)[number];
/** Older addresses (`?tab=content` …) still open the part that now holds what they showed. */
const LEGACY_TABS: Record<string, TabId> = { content: 'profile', templates: 'design', profiles: 'settings', nfc: 'settings', sections: 'extras' };
function tabFromUrl(): TabId {
  if (typeof window === 'undefined') return 'profile';
  const q = new URLSearchParams(window.location.search).get('tab') ?? '';
  return (TAB_IDS as readonly string[]).includes(q) ? (q as TabId) : (LEGACY_TABS[q] ?? 'profile');
}

/** Where each completion step is done: its part, and the place in it. */
const RECOMMENDATION_TARGET: Record<string, { tab: TabId; el: string }> = {
  fullName: { tab: 'profile', el: 'studio-profile' },
  avatar: { tab: 'profile', el: 'studio-profile' },
  phone: { tab: 'links', el: 'studio-links' },
  email: { tab: 'links', el: 'studio-links' },
  actions: { tab: 'links', el: 'studio-links' },
  sections: { tab: 'profile', el: 'studio-about' },
};

const SECTION_DETAILS: Record<string, { label: string; arLabel: string; color: string; icon: string; desc: string }> = {
  BIO: { label: 'About Bio', arLabel: 'نبذة عني', color: '#2563eb', icon: 'user', desc: 'A custom text description block' },
  SOCIAL: { label: 'Social Grid', arLabel: 'شبكات التواصل', color: '#ec4899', icon: 'users', desc: 'Grid layout of social profiles' },
  PORTFOLIO: { label: 'Portfolio Gallery', arLabel: 'معرض الأعمال', color: '#0ea5e9', icon: 'grid', desc: 'Visual grid block of projects' },
  BOOKING: { label: 'Booking Widget', arLabel: 'جدول مواعيد', color: '#f59e0b', icon: 'calendar', desc: 'Interactive booking calendar' },
  VIDEO: { label: 'Video Player', arLabel: 'مشغل الفيديو', color: '#ef4444', icon: 'youtube', desc: 'Embed YouTube or Vimeo video' },
  CREDENTIALS: { label: 'Certifications', arLabel: 'الشهادات', color: '#16a34a', icon: 'shield', desc: 'Certificates, licences and awards' },
  CLIENTS: { label: 'Clients', arLabel: 'العملاء', color: '#7c3aed', icon: 'briefcase', desc: 'Logos of clients you have worked with' },
};

/** One certificate, licence or award in a Certifications block. */
type Credential = { id: string; name: string; issuer: string; year: string };
const newId = () => Math.random().toString(36).slice(2, 10);

export default function CardBuilderStudio(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const router = useRouter();
  const id = params.id;

  // Visual Builder States
  // Below the desktop layout the preview is not beside the editor; this opens it over the page.
  const [previewOpen, setPreviewOpen] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
  // On a phone the Studio is laid out for one hand: a compact bar, four parts, folded extras.
  const isPhone = useIsPhone();
  // A phone shows a few designs first, the one in use among them, and the rest on request.
  const [everyDesign, setEveryDesign] = useState(false);
  // Editing on the card: which part's sheet is open, and a word about the parts that are the visitor's.
  const [partSheet, setPartSheet] = useState<'identity' | 'details' | 'about' | null>(null);
  const [partNote, setPartNote] = useState('');
  // The About as last typed in its sheet, ahead of the render that shows it.
  const aboutTyped = useRef<string | null>(null);
  // The accounts form: every network in one place, saved together.
  const [accountsOpen, setAccountsOpen] = useState(false);
  const photoPick = useRef<HTMLButtonElement>(null);
  const coverPick = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPreviewOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewOpen]);
  // The part open, kept in the address (?tab=) so a reload or a link comes back to it.
  const [activeTab, setActiveTab] = useState<TabId>(tabFromUrl);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'Saved' | 'Saving...' | 'Offline'>('Saved');

  // Backend States
  const [card, setCard] = useState<CardType | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [actions, setActions] = useState<CardAction[]>([]);
  // Default-profile payment links, mirrored here so the live preview reflects
  // edits instantly. Per-variant links are managed inside the Profiles tab.
  const [paymentLinks, setPaymentLinks] = useState<PaymentLinkRow[]>([]);
  const [tags, setTags] = useState<NfcTag[]>([]);
  const [error, setError] = useState('');

  // UX Enhancement States
  // The button being added or changed, asked for in one dialog before it reaches the card.
  const [composer, setComposer] = useState<{ kind: LinkKind; action?: CardAction; initial?: string } | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [platformSearch, setPlatformSearch] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentlyUsed, setRecentlyUsed] = useState<string[]>([]);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  // The About text as it is typed; null while it is what the card holds.
  const [aboutDraft, setAboutDraft] = useState<string | null>(null);
  // Design: every template with search and compare, and the finer choices, folded until asked for.
  const [allTemplates, setAllTemplates] = useState(false);
  const [moreDesign, setMoreDesign] = useState(false);
  // Colours taken from the card's own pictures (and the workspace logo), offered as accents.
  const [photoColors, setPhotoColors] = useState<string[]>([]);
  const addColors = useCallback((colors: string[]) => setPhotoColors((prev) => [...new Set([...colors, ...prev])].slice(0, 6)), []);

  // Local changes editing states
  const [slug, setSlug] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [vcard, setVcard] = useState<Record<string, string>>({});
  const [accent, setAccent] = useState('#2563eb');
  const [mode, setMode] = useState<ThemeMode>('light');
  const [cover, setCover] = useState<CoverStyle>('gradient');
  const [layout, setLayout] = useState<Layout>('classic');
  // The workspace's name and logo on the card.
  const [showBrand, setShowBrand] = useState(true);
  // A person's own workspace puts no name or logo on the card, so there is nothing to switch.
  const [personalWorkspace, setPersonalWorkspace] = useState(false);
  useEffect(() => {
    authFetch<{ kind?: string }>('/orgs/current')
      .then((o) => setPersonalWorkspace(o?.kind === 'PERSONAL'))
      .catch(() => undefined);
  }, []);
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const [linkStyle, setLinkStyle] = useState<LinkStyle>('list');
  // Teammates with this card open right now.
  const others = useCardPresence(id);
  const [openInApp, setOpenInApp] = useState(false);
  const [font, setFont] = useState<CardFont>('modern');
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  // A phone opens on the card itself, unless the address names a part.
  useEffect(() => {
    if (isPhone && activeTab === 'profile' && !new URLSearchParams(window.location.search).get('tab')) setActiveTab('card');
    if (!isPhone && activeTab === 'card') setActiveTab('profile');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPhone]);

  // Guided quick-start. `null` until the first load decides, so the studio never
  // flashes before we know whether the card is empty.
  const [guided, setGuided] = useState<boolean | null>(null);

  // Deletion confirm states
  // Deleting asks once, in a dialog (the list's Undo cannot follow the owner out of the studio).
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Undo / Redo of what was typed and chosen (identity and theme), one step
  // per saved change. Each step is the saved body, and stepping back saves
  // it again, so an undo reaches the live card. Removed links and sections
  // come back through the Undo toast instead (lib/undo.ts). The index also
  // lives in a ref so callbacks never need `historyIndex` in their deps.
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyIndexRef = useRef(-1);

  // QR Code generator states
  const [qrUrl, setQrUrl] = useState<string>('');

  // --- Persistence guards (refs → never trigger re-render / effect loops) ---
  const loadedRef = useRef(false); // true once the first load has settled
  const lastSavedRef = useRef(''); // serialized identity/theme last persisted to the DB
  const suppressSaveRef = useRef(false); // set when we apply server data, to skip the echo save

  const restoringRef = useRef<string | null>(null); // the step being put back, so its save is not a new step
  const pushHistory = useCallback((snapshot: string) => {
    setHistory((prev) => {
      const base = prev.slice(0, historyIndexRef.current + 1);
      if (base[base.length - 1] === snapshot) return prev;
      base.push(snapshot);
      historyIndexRef.current = base.length - 1;
      setHistoryIndex(historyIndexRef.current);
      return base;
    });
  }, []);

  /**
   * Apply a full card object into local editing state. This is the ONE place
   * server data becomes editor state, so the editor never drifts from the DB.
   * `suppressSaveRef` stops the auto-save effect from immediately writing the
   * data we just read back (which would otherwise loop).
   */
  const applyCard = useCallback((c: CardType) => {
    suppressSaveRef.current = true;
    const vc = (c.vcardData as Record<string, string>) ?? {};
    const th = (c.theme ?? {}) as Record<string, string>;
    const accentV = th.accent ?? '#2563eb';
    const modeV = modeOf(th.mode);
    const coverV: CoverStyle = COVER_STYLES.includes(th.cover as CoverStyle) ? (th.cover as CoverStyle) : modeV === 'dark' ? 'constellation' : 'gradient';
    const layoutV = layoutOf(th.layout);
    const brandV = (th as Record<string, unknown>).brand !== false;
    const langV = (th.lang as 'en' | 'ar') === 'ar' ? 'ar' : 'en';
    const linksV = linkStyleOf(th.links);
    const inAppV = (th as Record<string, unknown>).openInApp === true;
    const fontV = fontOf((th as Record<string, unknown>).font);
    setCard(c);
    setSlug(c.slug);
    setTemplateId(c.templateId);
    setVcard(vc);
    setAccent(accentV);
    setMode(modeV);
    setCover(coverV);
    setLayout(layoutV);
    setShowBrand(brandV);
    setLang(langV);
    setLinkStyle(linksV);
    setOpenInApp(inAppV);
    setFont(fontV);
    setSections([...(c.sections ?? [])].sort((a, b) => a.order - b.order));
    setActions([...(c.actions ?? [])].sort((a, b) => a.order - b.order));
    lastSavedRef.current = JSON.stringify(
      identityPayload(c.slug, c.templateId, vc, { accent: accentV, mode: modeV, cover: coverV, lang: langV, links: linksV, openInApp: inAppV, layout: layoutV, brand: brandV, font: fontV }),
    );
  }, []);

  // A card opened again shows what it showed last time at once (see `peek`);
  // the first fresh answer then replaces it only if it differs and nothing
  // has been edited meanwhile, so it never overwrites what someone typed.
  const shownRef = useRef<string | null>(null);
  const touchedRef = useRef(false);
  // The identity + theme body waiting for its debounced save, if any.
  const pendingRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, tg, pay] = await Promise.all([
        authFetch<CardType>(`/cards/${id}`),
        authFetch<NfcTag[]>('/nfc/tags'),
        // Here rather than only in the Extras tab, so the preview shows them on every tab.
        authFetch<PaymentLinkRow[]>(`/cards/${id}/payment-links`).catch(() => null),
      ]);
      setTags(tg);
      if (pay) setPaymentLinks(pay);
      const shown = shownRef.current;
      shownRef.current = null;
      if (shown !== null && (touchedRef.current || shown === JSON.stringify(c))) {
        loadedRef.current = true;
        return;
      }
      applyCard(c);
      pushHistory(lastSavedRef.current);

      // Decide the guided path only on the very first load, so finishing it (or
      // skipping) is never undone by a later refetch.
      if (!loadedRef.current) {
        const vc = (c.vcardData as Record<string, string>) ?? {};
        const untouched =
          !vc.fullName && (c.actions?.length ?? 0) === 0 && (c.sections?.length ?? 0) === 0;
        setGuided(untouched);
      }
      loadedRef.current = true;
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id, applyCard, pushHistory]);

  // Leaving, the studio records the card as it now stands (its own saves
  // cleared the earlier copy), so opening it again is instant too.
  const latestRef = useRef<CardType | null>(null);
  latestRef.current = card ? { ...card, sections, actions } : null;
  useEffect(() => {
    // An edit still waiting for its save goes out now rather than being
    // dropped with the page: on leaving the studio, or closing the tab.
    const flush = () => {
      const pending = pendingRef.current;
      if (!pending || pending === lastSavedRef.current) return false;
      pendingRef.current = null;
      const latest = latestRef.current;
      void authFetch<CardType>(`/cards/${id}`, { method: 'PATCH', body: pending, keepalive: true })
        .then((updated) => latest && remember(`/cards/${id}`, { ...latest, ...updated, sections: latest.sections, actions: latest.actions }))
        .catch(() => {});
      return true;
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      if (!flush() && latestRef.current) remember(`/cards/${id}`, latestRef.current);
    };
  }, [id]);

  // Initial load — runs once per card id (stable deps, so no loop).
  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    const seen = peek<CardType>(`/cards/${id}`);
    const seenTags = peek<NfcTag[]>('/nfc/tags');
    if (seen && !loadedRef.current) {
      applyCard(seen);
      if (seenTags) setTags(seenTags);
      pushHistory(lastSavedRef.current);
      const vc = (seen.vcardData as Record<string, string>) ?? {};
      setGuided(!vc.fullName && (seen.actions?.length ?? 0) === 0 && (seen.sections?.length ?? 0) === 0);
      shownRef.current = JSON.stringify(seen);
      loadedRef.current = true;
    }
    load();
  }, [id, router, load, applyCard, pushHistory]);

  // --- Debounced auto-save: the single writer for identity + theme ----------
  useEffect(() => {
    if (!loadedRef.current) return; // don't save before the first load lands
    if (!latestRef.current) return; // nor before its values are on screen (a re-run of this effect can see the blank first render)
    if (suppressSaveRef.current) { suppressSaveRef.current = false; return; } // ignore server echoes
    const body = JSON.stringify(identityPayload(slug, templateId, vcard, { accent, mode, cover, lang, links: linkStyle, openInApp, layout, brand: showBrand, font }));
    if (body === lastSavedRef.current) {
      // Nothing to save: back to what the card already holds (e.g. the link put right again).
      setAutoSaveStatus((st) => (st === 'Offline' ? 'Saved' : st));
      return;
    }
    if (problemOf(slug, { required: true, min: 3 })) {
      // The link field says what to fix; saving now would only be refused.
      setAutoSaveStatus('Offline');
      return;
    }
    touchedRef.current = true;
    pendingRef.current = body;
    setAutoSaveStatus('Saving...');
    const handle = setTimeout(async () => {
      try {
        const updated = await authFetch<CardType>(`/cards/${id}`, { method: 'PATCH', body });
        lastSavedRef.current = body;
        if (pendingRef.current === body) pendingRef.current = null;
        if (restoringRef.current === body) restoringRef.current = null;
        else pushHistory(body);
        setCard((prev) => (prev ? { ...prev, ...updated } : updated));
        setAutoSaveStatus('Saved');
      } catch (e) {
        setError((e as Error).message);
        setAutoSaveStatus('Offline');
      }
    }, 700);
    return () => clearTimeout(handle);
  }, [slug, templateId, vcard, accent, mode, cover, lang, linkStyle, openInApp, layout, showBrand, font, id]);

  // Opening Design, the colours of the photo, cover and workspace logo already on the card are read
  // (a picture another site will not share is skipped).
  const avatarUrl = vcard.avatar ?? '';
  const coverUrl = vcard.coverImage ?? '';
  useEffect(() => {
    if (activeTab !== 'design') return;
    let cancelled = false;
    const read = (src: string) =>
      new Promise<string[]>((resolve) => {
        if (!src) return resolve([]);
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(paletteFromImage(el, 3));
        el.onerror = () => resolve([]);
        el.src = src;
      });
    void (async () => {
      const logo = await authFetch<{ branding: Record<string, unknown> | null }>('/orgs/current')
        .then((o) => (typeof o.branding?.logo === 'string' ? o.branding.logo : ''))
        .catch(() => '');
      const found = (await Promise.all([logo, avatarUrl, coverUrl].map(read))).flat();
      if (!cancelled && found.length) addColors(found);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, avatarUrl, coverUrl, addColors]);

  // Load favorites & recentlyUsed from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const favs = localStorage.getItem('vertex_fav_platforms');
    if (favs) setFavorites(JSON.parse(favs));
    
    const recs = localStorage.getItem('vertex_recent_platforms');
    if (recs) setRecentlyUsed(JSON.parse(recs));
  }, []);

  const toggleFavorite = (key: string) => {
    const next = favorites.includes(key)
      ? favorites.filter((k) => k !== key)
      : [...favorites, key];
    setFavorites(next);
    localStorage.setItem('vertex_fav_platforms', JSON.stringify(next));
  };

  const addRecent = (key: string) => {
    const next = [key, ...recentlyUsed.filter((k) => k !== key)].slice(0, 6);
    setRecentlyUsed(next);
    localStorage.setItem('vertex_recent_platforms', JSON.stringify(next));
  };

  // Opened from the getting-started guide to share the card: go straight to the ways to share it.
  const cardLoaded = !!card;
  useEffect(() => {
    if (!cardLoaded || new URLSearchParams(window.location.search).get('share') !== '1') return;
    const t = setTimeout(() => document.getElementById('share-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    return () => clearTimeout(t);
  }, [cardLoaded]);

  // Generate QR Code dynamically
  useEffect(() => {
    if (!slug) return;
    const originUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    QRCode.toDataURL(`${originUrl}/c/${slug}`, { width: 300, margin: 2 }, (err, url) => {
      if (!err) setQrUrl(url);
    });
  }, [slug]);

  // Undo / Redo Actions — both restore a full snapshot through applyCard, the
  // single entry point for turning a card object into editor state.
  const restoreSnapshot = (index: number) => {
    const step = history[index];
    if (!step) return;
    setHistoryIndex(index);
    historyIndexRef.current = index;
    const { slug: sl, templateId: tpl, theme: th, vcardData } = JSON.parse(step) as ReturnType<typeof identityPayload>;
    // Set as edits, not as server data: the autosave then writes the step back.
    restoringRef.current = step;
    suppressSaveRef.current = false;
    setSlug(sl);
    setTemplateId(tpl);
    setVcard(vcardData);
    setAccent(th.accent);
    setMode(th.mode as typeof mode);
    setCover(th.cover as CoverStyle);
    setLang(th.lang === 'ar' ? 'ar' : 'en');
    setLinkStyle(th.links);
    setOpenInApp(th.openInApp);
    setFont(fontOf(th.font));
    setLayout(th.layout);
    setShowBrand(th.brand);
  };
  const handleUndo = () => {
    if (historyIndex <= 0) return;
    restoreSnapshot(historyIndex - 1);
  };
  const handleRedo = () => {
    if (historyIndex >= history.length - 1) return;
    restoreSnapshot(historyIndex + 1);
  };

  /**
   * Persist any pending identity/theme edit immediately (used before a
   * structural mutation pulls fresh server state, so nothing is lost).
   */
  const flushIdentity = async () => {
    const body = JSON.stringify(identityPayload(slug, templateId, vcard, { accent, mode, cover, lang, links: linkStyle, openInApp, layout, brand: showBrand, font }));
    if (body === lastSavedRef.current) return;
    await authFetch(`/cards/${id}`, { method: 'PATCH', body });
    lastSavedRef.current = body;
    pushHistory(body);
  };

  // Structural mutation helper (sections / actions / publish). Flushes identity
  // first, then re-reads the authoritative card so the editor mirrors the DB.
  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    setAutoSaveStatus('Saving...');
    try {
      await flushIdentity();
      await fn();
      const c = await authFetch<CardType>(`/cards/${id}`);
      applyCard(c);
      pushHistory(lastSavedRef.current);
      setAutoSaveStatus('Saved');
      return c;
    } catch (e) {
      setError((e as Error).message);
      setAutoSaveStatus('Offline');
      throw e;
    }
  };

  // Apply a marketplace template — reuses the existing theme + save pipeline so
  // the live preview updates instantly and the change auto-persists.
  const applyTemplate = async (t: Template) => {
    const cov = t.cover ?? (t.mode === 'dark' ? 'constellation' : 'gradient');
    setApplyingId(t.id);
    setTemplateId(t.id);
    setAccent(t.accent);
    setMode(t.mode);
    setCover(cov);
    try {
      await run(() =>
        authFetch(`/cards/${id}`, {
          method: 'PATCH',
          // The theme is replaced whole on the server, so carry the language along.
          body: JSON.stringify({ templateId: t.id, theme: { accent: t.accent, mode: t.mode, cover: cov, lang } }),
        }),
      );
    } finally {
      setTimeout(() => setApplyingId(null), 500);
    }
  };

  const reorder = (res: 'sections' | 'actions', ids: string[]) =>
    run(() => authFetch(`/cards/${id}/${res}/reorder`, { method: 'PATCH', body: JSON.stringify({ ids }) }));

  const move = (list: { id: string }[], i: number, dir: -1 | 1, res: 'sections' | 'actions') => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const ids = list.map((x) => x.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorder(res, ids);
  };

  // Completion analyzer scoring computation
  // A number or address counts whether it is in the profile or on a button (the quick start adds buttons).
  // Checked as they are typed; a bad link waits here rather than being refused by the API.
  const phoneDigits = (vcard.phone ?? '').replace(/\D/g, '').length;
  const checks = useChecks({
    phone: vcard.phone?.trim() && (phoneDigits < 7 || !/^[+\d\s().-]+$/.test(vcard.phone.trim())) ? 'phone' : null,
    email: problemOf(vcard.email ?? '', { kind: 'email' }),
    slug: problemOf(slug, { required: true, min: 3 }),
  });
  const say = (k: 'phone' | 'email' | 'slug') => {
    // The link shows its problem at once: while it has one, nothing on the card saves.
    const p = k === 'slug' ? (loadedRef.current ? problemOf(slug, { required: true, min: 3 }) : null) : checks.shown(k);
    return p ? t(`common:validation.${p}`, { min: 3 }) : null;
  };

  const hasPhone = !!vcard.phone || actions.some((a) => (a.type === 'CALL' || a.type === 'WHATSAPP') && !!a.config?.phone);
  const hasEmail = !!vcard.email || actions.some((a) => a.type === 'EMAIL' && !!a.config?.email);
  const profileScore = useMemo(() => {
    let score = 20; // base profile creation
    if (vcard.fullName) score += 15;
    if (vcard.title) score += 10;
    if (vcard.avatar) score += 10;
    if (hasPhone) score += 15;
    if (hasEmail) score += 10;
    if (sections.length > 0) score += 10;
    if (actions.length > 0) score += 10;
    return Math.min(100, score);
  }, [vcard, sections, actions, hasPhone, hasEmail]);

  const missingRecommendations = useMemo(() => {
    const recs: string[] = [];
    // Most noticed first: the name and face, then ways to reach you, then more to read.
    if (!vcard.fullName) recs.push('fullName');
    if (!vcard.avatar) recs.push('avatar');
    if (!hasPhone) recs.push('phone');
    if (!hasEmail) recs.push('email');
    if (actions.length === 0) recs.push('actions');
    if (sections.length === 0) recs.push('sections');
    return recs;
  }, [vcard, sections, actions, hasPhone, hasEmail]);

  const handleDeleteCard = async () => {
    // A failure is shown in the dialog, which stays open to try again.
    await authFetch(`/cards/${id}`, { method: 'DELETE' });
    setShowDeleteConfirm(false);
    router.replace('/cards');
  };

  // Links and sections go at once, with Undo in the toast: the API keeps a
  // removed one long enough to put it back where it was.
  const removeWithUndo = (kind: 'actions' | 'sections', itemId: string, message: string) =>
    run(() => authFetch(`/cards/${id}/${kind}/${itemId}`, { method: 'DELETE' }))
      .then(() => offerUndo(message, () => run(() => authFetch(`/cards/${id}/${kind}/${itemId}/restore`, { method: 'POST' }))))
      .catch(() => {});

  const openComposer = (kind: LinkKind, action?: CardAction, initial?: string) => setComposer({ kind, action, initial });

  /**
   * A button from the composer, made or changed in one go. A number or address
   * given to the card's first Call, WhatsApp or Email button is also the
   * contact's own when it has none yet, so people saving it get it too.
   */
  const saveLink = async ({ config }: LinkDraft) => {
    if (!composer) return;
    const { kind, action } = composer;
    const fill: Record<string, string> = {};
    if ((kind.type === 'CALL' || kind.type === 'WHATSAPP') && !vcard.phone?.trim() && typeof config.phone === 'string') fill.phone = config.phone;
    if (kind.type === 'EMAIL' && !vcard.email?.trim() && typeof config.email === 'string') fill.email = config.email;
    await run(async () => {
      if (action) await authFetch(`/cards/${id}/actions/${action.id}`, { method: 'PATCH', body: JSON.stringify({ config }) });
      else await authFetch(`/cards/${id}/actions`, { method: 'POST', body: JSON.stringify({ type: kind.type, config }) });
      if (Object.keys(fill).length) await authFetch(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify({ vcardData: { ...vcard, ...fill } }) });
    });
    if (!action) addRecent(kind.key);
    setComposer(null);
  };

  /**
   * Several buttons from one paste, made one after another in the order
   * written. As with one, the first number and email also go to the saved
   * contact when it has none.
   */
  const addMany = async (items: Found[]) => {
    if (!items.length) return;
    await run(async () => {
      const fill: Record<string, string> = {};
      for (const f of items) {
        const config = { ...configFor(f.kind, f.value), isQuick: quickByDefault(f.kind) };
        await authFetch(`/cards/${id}/actions`, { method: 'POST', body: JSON.stringify({ type: f.kind.type, config }) });
        if ((f.kind.type === 'CALL' || f.kind.type === 'WHATSAPP') && !vcard.phone?.trim() && !fill.phone) fill.phone = f.value;
        if (f.kind.type === 'EMAIL' && !vcard.email?.trim() && !fill.email) fill.email = f.value;
      }
      if (Object.keys(fill).length) await authFetch(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify({ vcardData: { ...vcard, ...fill } }) });
    });
    items.forEach((f) => addRecent(f.kind.key));
  };

  /** The accounts form's rows, made, changed or (emptied) removed together. */
  const saveAccounts = async (changes: AccountChange[]) => {
    await run(async () => {
      for (const c of changes) {
        const kind = accountKind(c.key);
        if (c.action && !c.value) await authFetch(`/cards/${id}/actions/${c.action.id}`, { method: 'DELETE' });
        else if (c.action) await authFetch(`/cards/${id}/actions/${c.action.id}`, { method: 'PATCH', body: JSON.stringify({ config: { ...c.action.config, ...configFor(kind, c.value) } }) });
        else if (c.value) await authFetch(`/cards/${id}/actions`, { method: 'POST', body: JSON.stringify({ type: kind.type, config: { ...configFor(kind, c.value), isQuick: quickByDefault(kind) } }) });
      }
    });
    changes.forEach((c) => c.value && addRecent(c.key));
    setAccountsOpen(false);
  };

  const addSection = (type: string) => {
    run(() => authFetch(`/cards/${id}/sections`, { method: 'POST', body: JSON.stringify({ type, content: {} }) }));
  };

  // The picker's list, flat for the arrow keys: favourites, recents, then every kind by group.
  type PickerItem = LinkKind & { group: string };
  const pickerGroups = useMemo(() => {
    const q = platformSearch.trim().toLowerCase();
    const groups: { key: string; items: PickerItem[] }[] = [];
    if (!q) {
      const favs = LINK_KINDS.filter((p) => favorites.includes(p.key));
      if (favs.length) groups.push({ key: 'favorites', items: favs.map((p) => ({ ...p, group: 'favorites' })) });
      const recents = LINK_KINDS.filter((p) => recentlyUsed.includes(p.key) && !favorites.includes(p.key));
      if (recents.length) groups.push({ key: 'recentlyUsed', items: recents.map((p) => ({ ...p, group: 'recentlyUsed' })) });
    }
    for (const cat of LINK_CATEGORIES) {
      const items = LINK_KINDS.filter((p) => p.category === cat && (!q || p.label.toLowerCase().includes(q) || p.arLabel.includes(q)));
      if (items.length) groups.push({ key: cat, items: items.map((p) => ({ ...p, group: cat })) });
    }
    return groups;
  }, [platformSearch, favorites, recentlyUsed]);
  const visiblePlatforms = useMemo(() => pickerGroups.flatMap((g) => g.items), [pickerGroups]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [platformSearch]);

  const handleSelectPlatform = (plat: LinkKind) => {
    setIsModalOpen(false);
    openComposer(plat);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % Math.max(1, visiblePlatforms.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + visiblePlatforms.length) % Math.max(1, visiblePlatforms.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const plat = visiblePlatforms[highlightedIndex];
      if (plat) {
        handleSelectPlatform(plat);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsModalOpen(false);
    }
  };

  const handleToggleFav = (e: React.MouseEvent, key: string) => {
    e.stopPropagation();
    toggleFavorite(key);
  };

  if (!card && !error) {
    // The studio's own outline while the card loads: tabs, the form, the phone.
    return (
      <AppShell title={t('shell.loadingTitle')} bleed screen>
        <div role="status" aria-label={t('shell.loading')} className="flex flex-col lg:h-[calc(100vh-72px)] lg:flex-row">
          <div className="min-w-0 flex-1 lg:overflow-hidden">
            <div className="flex h-11 items-center gap-6 border-b border-line px-5 md:px-8">
              {[16, 14, 14, 12, 16, 14].map((w, i) => (
                <span key={i} className="v-skeleton block h-3 rounded" style={{ width: `${w * 4}px` }} />
              ))}
            </div>
            <div className="space-y-6 px-5 py-6 md:px-8">
              <span className="v-skeleton block h-14 w-full rounded-xl" />
              <div className="space-y-2">
                <span className="v-skeleton block h-4 w-32 rounded" />
                <span className="v-skeleton block h-3 w-56 rounded" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <span className="v-skeleton block h-24 rounded-xl" />
                <span className="v-skeleton block h-24 rounded-xl" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="space-y-2">
                    <span className="v-skeleton block h-3 w-20 rounded" />
                    <span className="v-skeleton block h-10 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="hidden bg-elevated lg:flex lg:w-[380px] lg:shrink-0 lg:justify-center lg:border-s lg:border-line lg:pt-[116px] xl:w-[430px]">
            <span className="v-skeleton block h-[600px] w-[300px] rounded-[44px]" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (!card) {
    return (
      <AppShell title={t('shell.loadingTitle')}>
        <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
          <span className="text-faint">
            <Icon name="x" size={22} />
          </span>
          <p className="text-sm text-muted">{error}</p>
          <Link href="/cards" className="v-btn v-btn-ghost mt-1 text-sm">
            {t('common:actions.back')}
          </Link>
        </div>
      </AppShell>
    );
  }

  // A card with nothing on it opens in the guided path instead of the full
  // studio — the studio is one click away and the choice is remembered.
  if (guided) {
    return (
      <AppShell title={t('shell.title')} fluid={true} focus screen>
        <QuickStart
          cardId={id}
          card={card}
          onDone={() => {
            setGuided(false);
            void load();
            // The studio opens at its top, not where the last screen was scrolled to.
            window.scrollTo(0, 0);
          }}
          onSkip={() => setGuided(false)}
        />
      </AppShell>
    );
  }

  const cardName = (vcard.fullName || card.slug).trim();
  const saving = autoSaveStatus === 'Saving...';
  const statusLabel =
    autoSaveStatus === 'Saved' ? t('status.saved') : saving ? t('status.saving') : t('status.offline');
  const togglePublish = async () => {
    const publishing = !card.isPublished;
    const c = await run(() =>
      authFetch(`/cards/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: publishing }),
      }),
    );
    // Going live ends with the card's link in hand, ready to send.
    if (publishing && c?.isPublished) setJustPublished(true);
  };
  const pickerLabel = (p: { label: string; arLabel: string }) => (locale === 'ar' ? p.arLabel : p.label);
  const linkedTags = tags.filter((tag) => tag.cardId === id);

  const title = (
    <>
      <Link href="/cards" className="v-hit shrink-0 font-normal text-faint transition-colors hover:text-ink">
        {t('commandBar.backToCards')}
      </Link>
      <span className="shrink-0 font-normal text-faint" aria-hidden>
        /
      </span>
      <span className="min-w-0 truncate">{cardName}</span>
      <span className={`v-badge shrink-0 ${card.isPublished ? 'v-badge-success' : 'v-badge-neutral'}`}>
        {card.isPublished ? t('status.live') : t('status.draft')}
      </span>
      <PresenceBadge people={others} />
    </>
  );

  const headerActions = (
    <div className="flex items-center gap-1.5">
      <span role="status" title={statusLabel} className="me-1 flex items-center gap-1.5 text-xs text-faint">
        <Icon
          name={autoSaveStatus === 'Saved' ? 'check' : saving ? 'loader' : 'x'}
          size={13}
          className={saving ? 'animate-spin' : autoSaveStatus === 'Offline' ? 'text-red-500' : ''}
        />
        <span className="sr-only sm:not-sr-only">{statusLabel}</span>
      </span>
      <button
        onClick={handleUndo}
        disabled={historyIndex <= 0}
        className="hidden h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-30 sm:flex"
        title={t('commandBar.undo')}
        aria-label={t('commandBar.undo')}
      >
        <Icon name="undo" size={15} />
      </button>
      <button
        onClick={handleRedo}
        disabled={historyIndex >= history.length - 1}
        className="hidden h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-30 sm:flex"
        title={t('commandBar.redo')}
        aria-label={t('commandBar.redo')}
      >
        <Icon name="redo" size={15} />
      </button>
      <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden />
      <a href={`/c/${card.slug}`} target="_blank" rel="noreferrer" className="v-btn v-btn-ghost">
        <Icon name="external-link" size={14} />
        <span className="hidden sm:inline">{t('commandBar.viewProfile')}</span>
      </a>
      <button onClick={togglePublish} className={card.isPublished ? 'v-btn v-btn-ghost' : 'v-btn'}>
        {card.isPublished ? t('commandBar.unpublish') : t('commandBar.publish')}
      </button>
      <ActionMenu
        bordered
        label={t('commandBar.more')}
        items={[
          { key: 'settings', label: t('tabs.settings'), icon: 'settings', onSelect: () => switchTab('settings') },
          { key: 'delete', label: t('settings.deleteCard'), icon: 'trash', onSelect: () => setShowDeleteConfirm(true), danger: true, separated: true },
        ]}
      />
    </div>
  );

  // A new part starts at its top (the editor column scrolls on desktop, the page on a phone), and the address says which part is open.
  const switchTab = (next: TabId, focus?: string) => {
    setActiveTab(next);
    const url = new URL(window.location.href);
    if (next === 'profile') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    if (focus) {
      setTimeout(() => document.getElementById(focus)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      return;
    }
    const el = editorRef.current;
    if (!el) return;
    if (el.scrollTop > 0) el.scrollTop = 0;
    else if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  };

  const TABS: { id: TabId; icon: string }[] = [
    { id: 'profile', icon: 'user' },
    { id: 'links', icon: 'link' },
    { id: 'design', icon: 'palette' },
    { id: 'extras', icon: 'layers' },
    { id: 'settings', icon: 'settings' },
  ];
  // A phone has four: Extras and Settings are one part, "More", its pieces folded.
  const merged = isPhone && (activeTab === 'extras' || activeTab === 'settings');
  const tabs: { id: TabId; icon: string; label: string; test: string; active: boolean }[] = isPhone
    ? [
        // The card first: edited where it shows; its full form ("Every detail") counts as part of it.
        { id: 'card', icon: 'grid', label: t('tabs.card'), test: 'tab-card', active: activeTab === 'card' || activeTab === 'profile' },
        ...TABS.slice(1, 3).map((x) => ({ ...x, label: t(`tabs.${x.id}`), test: `tab-${x.id}`, active: activeTab === x.id })),
        { id: 'extras', icon: 'dots', label: t('tabs.more'), test: 'tab-more', active: merged },
      ]
    : TABS.map((x) => ({ ...x, label: t(`tabs.${x.id}`), test: `tab-${x.id}`, active: activeTab === x.id || (x.id === 'profile' && activeTab === 'card') }));
  // What a tap on a part of the card opens.
  const editPart = (target: string) => {
    setPartNote('');
    if (target.startsWith('action:')) {
      const a = actions.find((x) => x.id === target.slice(7));
      if (a) openComposer(kindOf(a), a);
      return;
    }
    if (target === 'photo') return photoPick.current?.click();
    if (target === 'cover') return coverPick.current?.click();
    if (target === 'about') aboutTyped.current = null;
    if (target === 'identity' || target === 'details' || target === 'about') return setPartSheet(target);
    if (target === 'payments' || target === 'sections') return switchTab('extras');
    if (target === 'buttons') return switchTab('links');
    if (target === 'accounts') return setAccountsOpen(true);
    if (target === 'main') setPartNote(t('onCard.mainNote'));
  };
  // Share from the phone bar: a draft goes live first, which ends on the same sheet.
  const share = () => (card.isPublished ? setJustPublished(true) : void togglePublish());

  const patchSection = (s: Section, key: string, value: unknown) => {
    const content = { ...s.content, [key]: value };
    return run(() =>
      authFetch(`/cards/${id}/sections/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content }),
      }),
    );
  };

  const openPicker = () => {
    setPlatformSearch('');
    setIsModalOpen(true);
  };

  // About: the card's first About section, written in Profile; every other section is under Extras.
  const bio = sections.find((s) => s.type === 'BIO') ?? null;
  const storedAbout = typeof bio?.content.body === 'string' ? (bio.content.body as string) : '';
  const about = aboutDraft ?? storedAbout;
  // `draft` when the caller holds a newer one than this render does (the About sheet, closing).
  const saveAbout = async (draft: string | null = aboutDraft) => {
    if (draft === null) return;
    const text = draft.trim();
    if (text === storedAbout.trim()) {
      setAboutDraft(null);
      return;
    }
    try {
      if (bio) await patchSection(bio, 'body', text);
      else if (text) await run(() => authFetch(`/cards/${id}/sections`, { method: 'POST', body: JSON.stringify({ type: 'BIO', content: { body: text } }) }));
      setAboutDraft(null);
    } catch {
      // The error banner says why; the text stays in the field to try again.
    }
  };
  const extras = sections.filter((s) => s.id !== bio?.id);
  const moveSection = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= extras.length) return;
    const ids = sections.map((x) => x.id);
    const [x, y] = [ids.indexOf(extras[i].id), ids.indexOf(extras[j].id)];
    [ids[x], ids[y]] = [ids[y], ids[x]];
    reorder('sections', ids);
  };
  // The preview shows the About as it is typed, before it is saved.
  const previewSections: Section[] =
    aboutDraft === null
      ? sections
      : bio
        ? sections.map((s) => (s.id === bio.id ? { ...s, content: { ...s.content, body: aboutDraft } } : s))
        : aboutDraft.trim()
          ? [{ id: 'about-draft', type: 'BIO', order: -1, isVisible: true, content: { body: aboutDraft } }, ...sections]
          : sections;
  const goToStep = (step: string) => {
    const target = RECOMMENDATION_TARGET[step] ?? { tab: 'profile', el: 'studio-profile' };
    switchTab(target.tab, target.el);
  };

  return (
    <AppShell title={title} action={headerActions} bleed mobileTitle={false} focus={isPhone} screen>
      {error && (
        <div role="alert" className="flex items-center gap-2 border-b border-red-500/20 bg-red-500/[0.06] px-5 py-2.5 text-sm text-red-700 dark:text-red-300 md:px-8">
          <Icon name="x" size={14} />
          <span className="min-w-0 flex-1">{error}</span>
          <button onClick={() => setError('')} className="text-xs font-medium hover:underline">
            {t('settings.cancel')}
          </button>
        </div>
      )}

      <div className="flex flex-col lg:h-[calc(100vh-72px)] lg:flex-row">
        {/* Editor */}
        <div ref={editorRef} className="min-w-0 flex-1 scroll-mt-14 lg:overflow-y-auto">
          <div className="sticky top-[var(--v-bar,3.5rem)] z-20 border-b border-line bg-surface/95 backdrop-blur lg:top-0 lg:z-10">
            {/* On a phone, the card's own bar: back, its name and state, and the rest in a menu. */}
            <div className="flex h-12 items-center gap-1 pe-2 ps-1 md:hidden" data-testid="studio-phone-bar">
              <Link href="/cards" aria-label={t('commandBar.backToCards')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted active:bg-elevated">
                <Icon name="arrow" size={17} className="rotate-180 rtl:rotate-0" />
              </Link>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold text-ink">{cardName}</span>
                <span className="flex items-center gap-1.5 text-2xs text-faint" role="status">
                  <span className={`h-1.5 w-1.5 rounded-full ${card.isPublished ? 'bg-emerald-500' : 'bg-faint'}`} aria-hidden />
                  {card.isPublished ? t('status.live') : t('status.draft')}
                  <span aria-hidden>·</span>
                  <Icon name={autoSaveStatus === 'Saved' ? 'check' : saving ? 'loader' : 'x'} size={11} className={saving ? 'animate-spin' : autoSaveStatus === 'Offline' ? 'text-red-500' : ''} />
                  {statusLabel}
                </span>
              </span>
              <ActionMenu
                label={t('commandBar.more')}
                items={[
                  { key: 'view', label: t('commandBar.viewProfile'), icon: 'external-link', onSelect: () => window.open(`/c/${card.slug}`, '_blank', 'noopener') },
                  ...(card.isPublished ? [{ key: 'unpublish', label: t('commandBar.unpublish'), icon: 'eye-off', onSelect: () => void togglePublish() }] : []),
                  { key: 'delete', label: t('settings.deleteCard'), icon: 'trash', onSelect: () => setShowDeleteConfirm(true), danger: true, separated: true },
                ]}
              />
            </div>
            <div role="tablist" aria-label={t('tabs.heading')} className="grid grid-cols-4 sm:flex sm:gap-6 sm:px-6 md:px-8">
              {tabs.map((tab) => (
                <button
                  key={tab.test}
                  role="tab"
                  aria-selected={tab.active}
                  onClick={() => switchTab(tab.id)}
                  data-testid={tab.test}
                  className={`relative flex min-h-11 min-w-0 items-center justify-center gap-1.5 px-1 text-xs font-medium transition-colors sm:min-h-12 sm:shrink-0 sm:gap-2 sm:px-0 sm:text-sm ${
                    tab.active ? 'text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  <span className={tab.active ? 'text-accent' : 'text-faint'}>
                    <Icon name={tab.icon} size={15} />
                  </span>
                  <span className="max-w-full truncate">{tab.label}</span>
                  {tab.active && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-ink" />}
                </button>
              ))}
            </div>
          </div>

          <div className="mx-auto max-w-[760px] px-5 pb-28 pt-6 md:px-8 md:pt-7 lg:pb-7">
            {/* Once, where a card starts: how complete it is, and the next thing to add. */}
            {(activeTab === 'profile' || activeTab === 'card') && missingRecommendations.length > 0 ? (
              <div className="mb-6 flex items-center gap-3 rounded-[10px] bg-elevated px-3 py-2 ring-1 ring-inset ring-line md:mb-8 md:px-3.5 md:py-3">
                <ScoreRing value={profileScore} />
                <p className="min-w-0 flex-1 text-xs text-muted md:text-sm">
                  <span className="font-medium text-ink">
                    {t('quality.title')} · <span className="tabular">{profileScore}%</span>
                  </span>
                  <span className="mx-1.5 text-faint" aria-hidden>
                    ·
                  </span>
                  {t('quality.next', { step: t(`quality.recommendations.${missingRecommendations[0]}`) })}
                </p>
                {/* The next step is one tap away: it opens the part where it is done. */}
                <button onClick={() => goToStep(missingRecommendations[0])} className="v-btn shrink-0 !h-11 px-3 text-xs sm:!h-8">
                  {t('quality.go')}
                </button>
              </div>
            ) : null}

            {activeTab === 'card' && isPhone && (
              <OnCardEditor
                card={{ ...card, vcardData: vcard, theme: { ...card.theme, accent, mode, cover, lang, links: linkStyle, openInApp, layout, brand: showBrand, font } } as CardType}
                sections={previewSections}
                actions={actions}
                paymentLinks={paymentLinks}
                onEdit={editPart}
              >
                {partNote && (
                  <p role="status" className="rounded-lg bg-elevated px-3 py-2 text-xs text-muted">
                    {partNote}
                  </p>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => setAccountsOpen(true)} className="v-btn !h-auto min-w-0 flex-col gap-1 !whitespace-normal px-1.5 py-2.5 text-center text-xs leading-tight" data-testid="oncard-add">
                    <Icon name="plus" size={16} />
                    {t('onCard.add')}
                  </button>
                  <button type="button" onClick={() => switchTab('design')} className="v-btn v-btn-ghost !h-auto min-w-0 flex-col gap-1 !whitespace-normal px-1.5 py-2.5 text-center text-xs leading-tight">
                    <Icon name="palette" size={16} />
                    {t('onCard.look')}
                  </button>
                  <button type="button" onClick={() => switchTab('profile')} className="v-btn v-btn-ghost !h-auto min-w-0 flex-col gap-1 !whitespace-normal px-1.5 py-2.5 text-center text-xs leading-tight" data-testid="oncard-details">
                    <Icon name="user" size={16} />
                    {t('onCard.everything')}
                  </button>
                </div>
                {/* The photo and the cover open the phone's picker straight away, then the cropper. */}
                <ImageUpload
                  label={t('profile.avatarLabel')}
                  shape="circle"
                  crop
                  onColors={addColors}
                  value={vcard.avatar ?? ''}
                  onChange={(url) => setVcard({ ...vcard, avatar: url })}
                  trigger={({ open }) => <button ref={photoPick} type="button" hidden onClick={open} />}
                />
                <ImageUpload
                  label={t('profile.coverLabel')}
                  shape="wide"
                  crop
                  onColors={addColors}
                  value={vcard.coverImage ?? ''}
                  onChange={(url) => setVcard({ ...vcard, coverImage: url })}
                  trigger={({ open }) => <button ref={coverPick} type="button" hidden onClick={open} />}
                />
              </OnCardEditor>
            )}

            {(activeTab === 'profile' || (activeTab === 'card' && !isPhone)) && (
              <StudioSection id="studio-profile" title={t('profile.title')} description={t('profile.subtitle')}>
                {/* The face first: it is what people notice on the card. On a phone, the card's
                    own top, the cover and the photo, each changed with a tap. */}
                {isPhone ? (
                  <div className="relative mb-14" data-testid="studio-face">
                    <ImageUpload
                      label={t('profile.coverLabel')}
                      shape="wide"
                      crop
                      onColors={addColors}
                      value={vcard.coverImage ?? ''}
                      onChange={(url) => setVcard({ ...vcard, coverImage: url })}
                      trigger={({ open, remove, busy }) => (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={open}
                            aria-label={t('phoneFace.changeCover')}
                            data-testid="face-cover"
                            className="relative block h-28 w-full overflow-hidden rounded-2xl ring-1 ring-inset ring-black/5"
                            style={
                              vcard.coverImage
                                ? { backgroundImage: `url(${JSON.stringify(vcard.coverImage)})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                                : { background: `linear-gradient(135deg, ${accent}, ${accent}aa)` }
                            }
                          >
                            <span className="absolute bottom-2 end-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-2xs font-medium text-white">
                              <Icon name={busy ? 'loader' : 'camera'} size={12} className={busy ? 'animate-spin' : undefined} />
                              {busy ? t('upload.uploading') : t('phoneFace.cover')}
                            </span>
                          </button>
                          {vcard.coverImage && (
                            <button
                              type="button"
                              onClick={remove}
                              aria-label={t('phoneFace.removeCover')}
                              className="absolute end-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white"
                            >
                              <Icon name="x" size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    />
                    <div className="absolute -bottom-11 start-4 flex items-end gap-3">
                      <ImageUpload
                        label={t('profile.avatarLabel')}
                        shape="circle"
                        crop
                        onColors={addColors}
                        value={vcard.avatar ?? ''}
                        onChange={(url) => setVcard({ ...vcard, avatar: url })}
                        trigger={({ open, remove, busy }) => (
                          <>
                            <button
                              type="button"
                              onClick={open}
                              aria-label={t('phoneFace.changePhoto')}
                              data-testid="face-photo"
                              className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-elevated text-2xl font-semibold text-accent ring-4 ring-surface"
                            >
                              {vcard.avatar ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={vcard.avatar} alt="" className="h-full w-full rounded-full object-cover" />
                              ) : (
                                initialsOf(cardName)
                              )}
                              <span className="absolute -bottom-0.5 -end-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-accent text-white ring-2 ring-surface">
                                <Icon name={busy ? 'loader' : 'camera'} size={13} className={busy ? 'animate-spin' : undefined} />
                              </span>
                            </button>
                            {vcard.avatar && (
                              <button type="button" onClick={remove} className="mb-1 min-h-9 text-xs font-medium text-muted underline-offset-2 hover:underline">
                                {t('phoneFace.removePhoto')}
                              </button>
                            )}
                          </>
                        )}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mb-5 grid gap-4 sm:grid-cols-2">
                    <ImageUpload label={t('profile.avatarLabel')} shape="circle" crop onColors={addColors} value={vcard.avatar ?? ''} onChange={(url) => setVcard({ ...vcard, avatar: url })} />
                    <ImageUpload label={t('profile.coverLabel')} shape="wide" crop onColors={addColors} value={vcard.coverImage ?? ''} onChange={(url) => setVcard({ ...vcard, coverImage: url })} />
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Field label={t('profile.fullName')}>
                      <input className="v-field" value={vcard.fullName ?? ''} onChange={(e) => setVcard({ ...vcard, fullName: e.target.value })} placeholder={t('profile.fullNamePlaceholder')} autoComplete="name" />
                    </Field>
                  </div>
                  <Field label={t('profile.jobTitle')}>
                    <input className="v-field" value={vcard.title ?? ''} onChange={(e) => setVcard({ ...vcard, title: e.target.value })} placeholder={t('profile.jobTitlePlaceholder')} />
                  </Field>
                  <Field label={t('profile.company')}>
                    <input className="v-field" value={vcard.company ?? ''} onChange={(e) => setVcard({ ...vcard, company: e.target.value })} placeholder={t('profile.companyPlaceholder')} autoComplete="organization" />
                  </Field>
                </div>
                <div id="studio-about" className="mt-4 scroll-mt-16">
                  <Field label={t('profileTab.about')} hint={t('profileTab.aboutHint')}>
                    <textarea
                      className="v-field min-h-28"
                      value={about}
                      onChange={(e) => setAboutDraft(e.target.value)}
                      onBlur={() => void saveAbout()}
                      placeholder={t('sections.bioPlaceholder')}
                      maxLength={1000}
                    />
                  </Field>
                </div>
                <details className="group mt-5 rounded-xl ring-1 ring-inset ring-line [&_summary::-webkit-details-marker]:hidden" open={!!(vcard.location || vcard.languages || vcard.responseTime || vcard.greeting) || undefined}>
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">{t('profileTab.moreTitle')}</span>
                      <span className="block text-xs text-faint">{t('profileTab.moreHint')}</span>
                    </span>
                    <Icon name="chevron-down" size={15} className="shrink-0 text-faint transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="grid gap-4 border-t border-line px-4 py-4 sm:grid-cols-3">
                    <div className="sm:col-span-3">
                      <Field label={t('profile.greeting')}>
                        <input className="v-field" value={vcard.greeting ?? ''} onChange={(e) => setVcard({ ...vcard, greeting: e.target.value })} placeholder={t('profile.greetingPlaceholder')} maxLength={60} />
                      </Field>
                    </div>
                    <Field label={t('profile.location')}>
                      <input className="v-field" value={vcard.location ?? ''} onChange={(e) => setVcard({ ...vcard, location: e.target.value })} placeholder={t('profile.locationPlaceholder')} />
                    </Field>
                    <Field label={t('profile.languages')}>
                      <input className="v-field" value={vcard.languages ?? ''} onChange={(e) => setVcard({ ...vcard, languages: e.target.value })} placeholder={t('profile.languagesPlaceholder')} />
                    </Field>
                    <Field label={t('profile.responseTime')}>
                      <input className="v-field" value={vcard.responseTime ?? ''} onChange={(e) => setVcard({ ...vcard, responseTime: e.target.value })} placeholder={t('profile.responseTimePlaceholder')} />
                    </Field>
                  </div>
                </details>
                <SecondLanguage
                  primary={lang}
                  value={(vcard as unknown as { alt?: AltIdentity }).alt}
                  onChange={(alt) => {
                    const next = { ...vcard } as Record<string, unknown>;
                    if (alt) next.alt = alt;
                    else delete next.alt;
                    setVcard(next as Record<string, string>);
                  }}
                />
                <NextPart label={t('nextPart.links')} onClick={() => switchTab('links')} />
              </StudioSection>
            )}

            {activeTab === 'links' && (
              <StudioSection id="studio-links" title={t('links.title')} description={t('links.subtitle')}>
                <LinksPanel
                  actions={actions}
                  onAdd={(key, initial) => {
                    const kind = LINK_KINDS.find((k) => k.key === key);
                    if (kind) openComposer(kind, undefined, initial);
                  }}
                  onBrowse={openPicker}
                  onAddMany={addMany}
                  onAccounts={() => setAccountsOpen(true)}
                  onEdit={(a) => openComposer(kindOf(a), a)}
                  onToggle={(a) =>
                    void run(() => authFetch(`/cards/${id}/actions/${a.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !a.isActive }) })).catch(() => {})
                  }
                  onReorder={(ids) => void reorder('actions', ids).catch(() => {})}
                  compact={isPhone}
                  contact={
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={t('profile.phone')} error={say('phone')} errorId="studio-phone-err">
                        <input
                          dir="ltr"
                          {...checks.bind('phone', 'studio-phone-err')}
                          className="v-field tabular rtl:text-right"
                          value={vcard.phone ?? ''}
                          onChange={(e) => setVcard({ ...vcard, phone: e.target.value })}
                          placeholder={t('profile.phonePlaceholder')}
                          inputMode="tel"
                          autoComplete="tel"
                        />
                      </Field>
                      <Field label={t('profile.email')} error={say('email')} errorId="studio-email-err">
                        <input
                          dir="ltr"
                          inputMode="email"
                          {...checks.bind('email', 'studio-email-err')}
                          className="v-field rtl:text-right"
                          value={vcard.email ?? ''}
                          onChange={(e) => setVcard({ ...vcard, email: e.target.value })}
                          placeholder={t('profile.emailPlaceholder')}
                          autoComplete="email"
                        />
                      </Field>
                    </div>
                  }
                />
                <NextPart label={t('nextPart.design')} onClick={() => switchTab('design')} />
              </StudioSection>
            )}

            {activeTab === 'design' && (
              <div className="space-y-10">
                <StudioSection title={t('designTab.readyTitle')} description={t('designTab.readyHint')}>
                  <div role="radiogroup" aria-label={t('designTab.readyTitle')} className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-5">
                    {(isPhone && !everyDesign ? firstDesigns(templateId) : TEMPLATES).map((tpl) => (
                      <TemplateTile key={tpl.id} tpl={tpl} selected={templateId === tpl.id} busy={applyingId === tpl.id} onClick={() => void applyTemplate(tpl)} />
                    ))}
                  </div>
                  {isPhone && !everyDesign && (
                    <button type="button" onClick={() => setEveryDesign(true)} className="v-btn v-btn-ghost mt-3 !h-11 w-full text-sm" data-testid="designs-all">
                      <Icon name="grid" size={14} />
                      {t('designTab.everyDesign', { count: TEMPLATES.length })}
                    </button>
                  )}
                  {!isPhone && (
                    <button type="button" onClick={() => setAllTemplates((v) => !v)} aria-expanded={allTemplates} className="v-btn v-btn-ghost mt-4">
                      <Icon name={allTemplates ? 'chevron-up' : 'search'} size={14} />
                      {allTemplates ? t('designTab.hideAll') : t('designTab.browseAll')}
                    </button>
                  )}
                  {allTemplates && (
                    <div className="mt-4">
                      <TemplateMarketplace currentTemplateId={templateId} onApply={applyTemplate} applyingId={applyingId} />
                    </div>
                  )}
                </StudioSection>

                <StudioSection title={t('designTab.tuneTitle')} description={t('designTab.tuneHint')}>
                  <div className="space-y-6 md:space-y-8">
                    <div>
                      <h3 className="mb-3 text-sm font-medium text-ink">{t('design.accent')}</h3>
                      {photoColors.length > 0 && (
                        <div className="mb-3 flex flex-wrap items-center gap-2.5 rounded-xl bg-elevated px-3 py-2.5" data-testid="photo-colors">
                          <span className="flex items-center gap-1.5 text-xs text-muted">
                            <Icon name="sparkle" size={13} className="text-accent" />
                            {t('designTab.fromPhotos')}
                          </span>
                          {photoColors.map((c) => {
                            const selected = accent.toLowerCase() === c.toLowerCase();
                            return (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setAccent(c)}
                                aria-label={c}
                                aria-pressed={selected}
                                className={`h-8 w-8 rounded-full ring-1 ring-inset ring-black/10 transition-shadow ${
                                  selected ? 'shadow-[0_0_0_2px_hsl(var(--v-surface)),0_0_0_4px_hsl(var(--v-fg))]' : ''
                                }`}
                                style={{ background: c }}
                              />
                            );
                          })}
                        </div>
                      )}
                      <div className={`flex items-center gap-2.5 ${ROW_ON_PHONE_FLEX}`}>
                        {SWATCHES.map((c) => {
                          const selected = accent.toLowerCase() === c.toLowerCase();
                          return (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setAccent(c)}
                              aria-label={c}
                              aria-pressed={selected}
                              className={`h-10 w-10 shrink-0 rounded-full ring-1 sm:h-8 sm:w-8 ring-inset ring-black/10 transition-shadow ${
                                selected ? 'shadow-[0_0_0_2px_hsl(var(--v-surface)),0_0_0_4px_hsl(var(--v-fg))]' : ''
                              }`}
                              style={{ background: c }}
                            />
                          );
                        })}
                        <label
                          className="relative flex h-8 shrink-0 items-center gap-2 rounded-full px-3 text-xs text-muted ring-1 ring-inset ring-line hover:bg-elevated"
                          title={accent}
                        >
                          <span className="h-4 w-4 rounded-full ring-1 ring-inset ring-black/10" style={{ background: accent }} />
                          <span dir="ltr" className="font-mono">{accent}</span>
                          <input
                            type="color"
                            value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : '#2563eb'}
                            onChange={(e) => setAccent(e.target.value)}
                            className="absolute inset-0 cursor-pointer opacity-0"
                          />
                        </label>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-3 text-sm font-medium text-ink">{t('design.themeMode')}</h3>
                      <div className="grid max-w-lg grid-cols-3 gap-3">
                        {(['light', 'dark', 'auto'] as const).map((m) => (
                          <OptionCard key={m} selected={mode === m} onClick={() => setMode(m)} label={t(`design.${m}Mode`)}>
                            <span className="relative flex h-16 overflow-hidden rounded-md ring-1 ring-inset ring-black/10">
                              {/* "Auto" shows both halves: it follows the visitor's phone. */}
                              {(m === 'auto' ? (['light', 'dark'] as const) : [m]).map((half) => (
                                <span key={half} className={`flex flex-1 flex-col gap-1.5 p-2.5 ${half === 'light' ? 'bg-white' : 'bg-[#141416]'}`}>
                                  <span className="h-2 w-10 max-w-full rounded-full" style={{ background: accent }} />
                                  <span className={`h-1.5 w-16 max-w-full rounded-full ${half === 'light' ? 'bg-black/15' : 'bg-white/20'}`} />
                                  <span className={`h-1.5 w-12 max-w-full rounded-full ${half === 'light' ? 'bg-black/10' : 'bg-white/10'}`} />
                                </span>
                              ))}
                            </span>
                          </OptionCard>
                        ))}
                      </div>
                      {mode === 'auto' && <p className="mt-2 text-xs text-faint">{t('design.autoHint')}</p>}
                    </div>

                    <div>
                      <h3 className="mb-3 text-sm font-medium text-ink">{t('design.cover')}</h3>
                      <div className={`grid max-w-2xl grid-cols-3 gap-3 sm:grid-cols-5 ${ROW_ON_PHONE}`}>
                        {COVER_STYLES.map((type) => (
                          <OptionCard key={type} selected={cover === type} onClick={() => setCover(type)} label={t(`design.covers.${type}`)}>
                            <CoverSwatch type={type} accent={accent} />
                          </OptionCard>
                        ))}
                      </div>
                      {vcard.coverImage && <p className="mt-2 text-xs text-faint">{t('design.coverImageWins')}</p>}
                    </div>

                    <div>
                      <h3 id="design-font" className="mb-3 text-sm font-medium text-ink">{t('designTab.font')}</h3>
                      <div role="radiogroup" aria-labelledby="design-font" className={`grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4 ${ROW_ON_PHONE}`}>
                        {CARD_FONTS.map((f) => (
                          <button
                            key={f}
                            type="button"
                            role="radio"
                            aria-checked={font === f}
                            onClick={() => setFont(f)}
                            data-testid={`font-${f}`}
                            className={`min-w-0 rounded-xl px-3 py-3 text-start transition-colors ${
                              font === f ? 'bg-accent/[0.05] ring-2 ring-inset ring-accent' : 'ring-1 ring-inset ring-line hover:bg-elevated'
                            }`}
                          >
                            <span className="block truncate text-xl leading-tight text-ink" style={{ fontFamily: FONT_STACKS[f] }}>
                              Aa أب
                            </span>
                            <span className="mt-1.5 block truncate text-xs font-medium text-ink">{t(`designTab.fonts.${f}.label`)}</span>
                            <span className="block truncate text-xs text-faint">{t(`designTab.fonts.${f}.desc`)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </StudioSection>

                <section className="rounded-xl ring-1 ring-inset ring-line">
                  <button
                    type="button"
                    onClick={() => setMoreDesign((v) => !v)}
                    aria-expanded={moreDesign}
                    className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start"
                  >
                    <span className="v-icon-tile">
                      <Icon name="settings" size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">{t('designTab.moreTitle')}</span>
                      <span className="block text-xs text-faint">{t('designTab.moreHint')}</span>
                    </span>
                    <Icon name="chevron-down" size={15} className={`shrink-0 text-faint transition-transform ${moreDesign ? 'rotate-180' : ''}`} />
                  </button>
                  {moreDesign && (
                    <div className="divide-y divide-line border-t border-line">
                      <div className="space-y-8 px-4 py-5">
                        <div>
                          <h3 id="design-layout" className="mb-3 text-sm font-medium text-ink">{t('design.layout')}</h3>
                          <div role="radiogroup" aria-labelledby="design-layout" className="grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
                            {LAYOUTS.map((l) => (
                              <button
                                key={l}
                                type="button"
                                role="radio"
                                aria-checked={layout === l}
                                onClick={() => setLayout(l)}
                                className={`min-w-0 rounded-xl p-2.5 text-start transition-colors ${
                                  layout === l ? 'bg-accent/[0.05] ring-2 ring-inset ring-accent' : 'ring-1 ring-inset ring-line hover:bg-elevated'
                                }`}
                              >
                                <LayoutSketch layout={l} accent={accent} />
                                <span className="mt-2.5 block truncate text-sm font-medium text-ink">{t(`design.layouts.${l}.label`)}</span>
                                <span className="block text-xs leading-snug text-faint">{t(`design.layouts.${l}.desc`)}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <h3 id="links-display" className="mb-3 text-sm font-medium text-ink">
                            {t('links.display.title')}
                          </h3>
                          <div role="radiogroup" aria-labelledby="links-display" className="grid grid-cols-3 gap-2.5">
                            {LINK_STYLES.map((s) => (
                              <button
                                key={s}
                                type="button"
                                role="radio"
                                aria-checked={linkStyle === s}
                                onClick={() => setLinkStyle(s)}
                                className={`min-w-0 rounded-xl p-3 text-start transition-colors ${
                                  linkStyle === s ? 'bg-accent/[0.05] ring-2 ring-inset ring-accent' : 'ring-1 ring-inset ring-line hover:bg-elevated'
                                }`}
                              >
                                <LinkStyleSketch style={s} />
                                <span className="mt-2.5 block truncate text-sm font-medium text-ink">{t(`links.display.${s}.label`)}</span>
                                <span className="block truncate text-xs text-faint">{t(`links.display.${s}.desc`)}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <h3 className="mb-3 text-sm font-medium text-ink">{t('design.cardLanguage')}</h3>
                          <div className="inline-flex rounded-lg bg-elevated p-0.5 ring-1 ring-inset ring-line">
                            {(
                              [
                                ['en', 'English'],
                                ['ar', 'العربية'],
                              ] as const
                            ).map(([code, label]) => (
                              <button
                                key={code}
                                type="button"
                                onClick={() => setLang(code)}
                                aria-pressed={lang === code}
                                className={`h-11 rounded-md px-4 text-sm font-medium transition-colors sm:h-8 ${
                                  lang === code ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      {!personalWorkspace && (
                        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">{t('design.brand.title')}</p>
                            <p className="mt-0.5 text-xs leading-snug text-faint">{t('design.brand.hint')}</p>
                          </div>
                          <Toggle on={showBrand} onChange={() => setShowBrand((v) => !v)} label={t('design.brand.title')} />
                        </div>
                      )}
                    </div>
                  )}
                </section>
                <NextPart label={t(isPhone ? 'nextPart.more' : 'nextPart.extras')} onClick={() => switchTab('extras')} />
              </div>
            )}

            {(activeTab === 'extras' || merged) && (
              <div className={merged ? 'space-y-3' : 'space-y-10'}>
                <StudioSection id="studio-sections" fold={merged} title={t('sections.title')} description={t('extras.sectionsHint')}>
                  <div className="space-y-3">
                    {extras.map((s, i) => {
                      const details = SECTION_DETAILS[s.type];
                      return (
                        <div key={s.id} className="rounded-xl ring-1 ring-inset ring-line">
                          <div className="flex items-center gap-3 px-3.5 py-3">
                            <span className="v-icon-tile">
                              <Icon name={details?.icon ?? 'layers'} size={15} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className={`truncate text-sm font-medium ${s.isVisible ? 'text-ink' : 'text-faint'}`}>
                                {details ? t(`sections.types.${s.type}.label`) : s.type}
                              </p>
                              <p className="truncate text-xs text-faint">{details ? t(`sections.types.${s.type}.desc`) : ''}</p>
                            </div>
                            <div className="flex shrink-0 items-center">
                              <RowButton
                                label={t('links.toggleVisibility')}
                                pressed={s.isVisible}
                                onClick={() =>
                                  run(() =>
                                    authFetch(`/cards/${id}/sections/${s.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ isVisible: !s.isVisible }),
                                    }),
                                  )
                                }
                              >
                                <Icon name={s.isVisible ? 'eye' : 'eye-off'} size={15} />
                              </RowButton>
                              <RowButton label={t('links.moveUp')} disabled={i === 0} onClick={() => moveSection(i, -1)}>
                                <Icon name="chevron-down" size={15} className="rotate-180" />
                              </RowButton>
                              <RowButton label={t('links.moveDown')} disabled={i === extras.length - 1} onClick={() => moveSection(i, 1)}>
                                <Icon name="chevron-down" size={15} />
                              </RowButton>
                              <RowButton label={t('sections.deleteBlock')} danger onClick={() => removeWithUndo('sections', s.id, t('sections.removed'))}>
                                <Icon name="trash" size={14} />
                              </RowButton>
                            </div>
                          </div>

                          <div className="grid gap-4 border-t border-line px-3.5 py-4">
                            {s.type === 'BIO' ? (
                              <Field label={t('sections.bioTitle')}>
                                <textarea
                                  className="v-field min-h-24"
                                  aria-label={t('sections.bioTitle')}
                                  defaultValue={(s.content.body as string) ?? ''}
                                  onBlur={(e) => patchSection(s, 'body', e.target.value)}
                                  placeholder={t('sections.bioPlaceholder')}
                                />
                              </Field>
                            ) : s.type === 'VIDEO' ? (
                              <>
                                <p className="text-xs text-muted">{t('sections.videoHelp')}</p>
                                <Field label={t('sections.videoUrl')}>
                                  <input
                                    dir="ltr"
                                    className="v-field rtl:text-right"
                                    defaultValue={(s.content.videoUrl as string) ?? ''}
                                    onBlur={(e) => patchSection(s, 'videoUrl', e.target.value)}
                                    placeholder={t('sections.videoPlaceholder')}
                                  />
                                </Field>
                                <Field label={t('sections.sectionTitle')} hint={t('sections.optional')}>
                                  <input
                                    className="v-field"
                                    defaultValue={(s.content.title as string) ?? ''}
                                    onBlur={(e) => patchSection(s, 'title', e.target.value)}
                                    placeholder={t('sections.videoTitlePlaceholder')}
                                  />
                                </Field>
                                {(s.content.videoUrl as string) &&
                                  (() => {
                                    const raw = s.content.videoUrl as string;
                                    const ytMatch = raw.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
                                    const vimeoMatch = raw.match(/vimeo\.com\/(\d+)/);
                                    const embedUrl = ytMatch
                                      ? `https://www.youtube.com/embed/${ytMatch[1]}`
                                      : vimeoMatch
                                        ? `https://player.vimeo.com/video/${vimeoMatch[1]}`
                                        : null;
                                    return embedUrl ? (
                                      <div className="aspect-video overflow-hidden rounded-lg ring-1 ring-line">
                                        <iframe
                                          src={embedUrl}
                                          className="h-full w-full"
                                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                          allowFullScreen
                                        />
                                      </div>
                                    ) : (
                                      <p className="text-xs text-amber-700 dark:text-amber-400">{t('sections.videoInvalid')}</p>
                                    );
                                  })()}
                              </>
                            ) : s.type === 'PORTFOLIO' ? (
                              <>
                                <Field label={t('sections.galleryTitle')} hint={t('sections.optional')}>
                                  <input
                                    className="v-field"
                                    defaultValue={(s.content.title as string) ?? ''}
                                    onBlur={(e) => patchSection(s, 'title', e.target.value)}
                                    placeholder={t('sections.galleryTitlePlaceholder')}
                                  />
                                </Field>
                                <div>
                                  <p className="mb-2 text-xs text-muted">{t('sections.galleryImages')}</p>
                                  {Array.isArray(s.content.images) && (s.content.images as string[]).length > 0 && (
                                    <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                                      {(s.content.images as string[]).map((imgUrl, imgIdx) => (
                                        <div key={imgIdx} className="group relative aspect-square overflow-hidden rounded-lg ring-1 ring-line">
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                                          <button
                                            onClick={() => {
                                              const images = [...(s.content.images as string[])];
                                              images.splice(imgIdx, 1);
                                              patchSection(s, 'images', images);
                                            }}
                                            aria-label={t('upload.remove')}
                                            className="absolute end-1 top-1 flex h-7 w-7 items-center justify-center rounded-md bg-black/60 text-white opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100"
                                          >
                                            <Icon name="x" size={12} />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  <ImageUpload
                                    value=""
                                    shape="wide"
                                    label={t('sections.addGalleryImage')}
                                    onChange={(url) => {
                                      if (!url) return;
                                      const images = Array.isArray(s.content.images) ? [...(s.content.images as string[])] : [];
                                      images.push(url);
                                      patchSection(s, 'images', images);
                                    }}
                                  />
                                </div>
                              </>
                            ) : s.type === 'CREDENTIALS' ? (
                              (() => {
                                const items = (Array.isArray(s.content.items) ? s.content.items : []) as Credential[];
                                const save = (next: Credential[]) => patchSection(s, 'items', next);
                                const edit = (item: Credential, key: keyof Credential, value: string) => {
                                  if ((item[key] ?? '') === value) return;
                                  save(items.map((x) => (x.id === item.id ? { ...x, [key]: value } : x)));
                                };
                                return (
                                  <>
                                    <Field label={t('sections.sectionTitle')} hint={t('sections.optional')}>
                                      <input className="v-field" defaultValue={(s.content.title as string) ?? ''} onBlur={(e) => patchSection(s, 'title', e.target.value)} placeholder={t('sections.credentials.titlePlaceholder')} />
                                    </Field>
                                    {items.map((item) => (
                                      <div key={item.id} className="grid gap-2 rounded-lg p-3 ring-1 ring-inset ring-line sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_88px_auto] sm:items-end">
                                        <Field label={t('sections.credentials.name')}>
                                          <input className="v-field" defaultValue={item.name} onBlur={(e) => edit(item, 'name', e.target.value.trim())} placeholder={t('sections.credentials.namePlaceholder')} />
                                        </Field>
                                        <Field label={t('sections.credentials.issuer')}>
                                          <input className="v-field" defaultValue={item.issuer} onBlur={(e) => edit(item, 'issuer', e.target.value.trim())} placeholder={t('sections.credentials.issuerPlaceholder')} />
                                        </Field>
                                        <Field label={t('sections.credentials.year')}>
                                          <input className="v-field tabular" inputMode="numeric" maxLength={4} defaultValue={item.year} onBlur={(e) => edit(item, 'year', e.target.value.trim())} placeholder="2024" />
                                        </Field>
                                        <RowButton label={t('sections.credentials.remove')} danger onClick={() => save(items.filter((x) => x.id !== item.id))}>
                                          <Icon name="trash" size={14} />
                                        </RowButton>
                                      </div>
                                    ))}
                                    <button
                                      type="button"
                                      onClick={() => save([...items, { id: newId(), name: '', issuer: '', year: '' }])}
                                      className="flex min-h-11 w-fit items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink ring-1 ring-inset ring-line transition-colors hover:bg-elevated sm:min-h-9"
                                    >
                                      <Icon name="plus" size={14} /> {t('sections.credentials.add')}
                                    </button>
                                  </>
                                );
                              })()
                            ) : s.type === 'CLIENTS' ? (
                              <>
                                <Field label={t('sections.sectionTitle')} hint={t('sections.optional')}>
                                  <input className="v-field" defaultValue={(s.content.title as string) ?? ''} onBlur={(e) => patchSection(s, 'title', e.target.value)} placeholder={t('sections.clients.titlePlaceholder')} />
                                </Field>
                                <div>
                                  <p className="mb-2 text-xs text-muted">{t('sections.clients.help')}</p>
                                  {Array.isArray(s.content.logos) && (s.content.logos as string[]).length > 0 && (
                                    <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                                      {(s.content.logos as string[]).map((logo, li) => (
                                        <div key={`${logo}-${li}`} className="group relative flex aspect-[3/2] items-center justify-center overflow-hidden rounded-lg bg-white p-3 ring-1 ring-line">
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
                                          <button
                                            onClick={() => patchSection(s, 'logos', (s.content.logos as string[]).filter((_, x) => x !== li))}
                                            aria-label={t('upload.remove')}
                                            className="absolute end-1 top-1 flex h-7 w-7 items-center justify-center rounded-md bg-black/60 text-white opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100"
                                          >
                                            <Icon name="x" size={12} />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  <ImageUpload
                                    value=""
                                    shape="wide"
                                    label={t('sections.clients.add')}
                                    onChange={(url) => {
                                      if (!url) return;
                                      patchSection(s, 'logos', [...(Array.isArray(s.content.logos) ? (s.content.logos as string[]) : []), url]);
                                    }}
                                  />
                                </div>
                              </>
                            ) : s.type === 'BOOKING' ? (
                              <>
                                <p className="text-xs text-muted">{t('sections.bookingHelp')}</p>
                                <Field label={t('links.bookingUrl')}>
                                  <input
                                    dir="ltr"
                                    className="v-field rtl:text-right"
                                    defaultValue={(s.content.bookingUrl as string) ?? ''}
                                    onBlur={(e) => patchSection(s, 'bookingUrl', e.target.value)}
                                    placeholder={t('links.bookingPlaceholder')}
                                  />
                                </Field>
                                <Field label={t('links.buttonLabel')} hint={t('sections.optional')}>
                                  <input
                                    className="v-field"
                                    defaultValue={(s.content.buttonLabel as string) ?? ''}
                                    onBlur={(e) => patchSection(s, 'buttonLabel', e.target.value)}
                                    placeholder={t('sections.bookingPlaceholder')}
                                  />
                                </Field>
                              </>
                            ) : (
                              <>
                                <div className="grid gap-4 sm:grid-cols-2">
                                  <Field label={t('sections.sectionHeading')}>
                                    <input
                                      className="v-field"
                                      defaultValue={(s.content.title as string) ?? ''}
                                      onBlur={(e) => patchSection(s, 'title', e.target.value)}
                                      placeholder={t('sections.servicesPlaceholder')}
                                    />
                                  </Field>
                                  <Field label={t('sections.subtitleField')}>
                                    <input
                                      className="v-field"
                                      defaultValue={(s.content.subtitle as string) ?? ''}
                                      onBlur={(e) => patchSection(s, 'subtitle', e.target.value)}
                                      placeholder={t('sections.offerPlaceholder')}
                                    />
                                  </Field>
                                </div>
                                <Field label={t('sections.bodyContent')}>
                                  <textarea
                                    className="v-field min-h-20"
                                    defaultValue={(s.content.body as string) ?? ''}
                                    onBlur={(e) => patchSection(s, 'body', e.target.value)}
                                    placeholder={t('sections.bodyPlaceholder')}
                                  />
                                </Field>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {extras.length === 0 && (
                      <p className="rounded-xl border border-dashed border-line px-4 py-3 text-center text-xs text-faint">
                        {t('sections.empty')}
                      </p>
                    )}
                  </div>

                  <h3 className="mb-2 mt-6 text-sm font-medium text-ink">{t('sections.available')}</h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {Object.entries(SECTION_DETAILS)
                      .filter(([type]) => type !== 'BIO')
                      .map(([type, details]) => (
                      <button
                        key={type}
                        onClick={() => addSection(type)}
                        className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-start text-sm font-medium text-ink ring-1 ring-inset ring-line transition-colors hover:bg-elevated"
                      >
                        <span className="text-faint">
                          <Icon name={details.icon} size={15} />
                        </span>
                        <span className="truncate">{t(`sections.types.${type}.label`)}</span>
                      </button>
                    ))}
                  </div>
                </StudioSection>

                <Fold on={merged} title={t('paymentLinks:title')} description={t('paymentLinks:subtitle')}>
                  <div id="studio-payments" className="scroll-mt-16">
                    <PaymentLinksManager cardId={id} onChange={setPaymentLinks} />
                  </div>
                </Fold>

                <StudioSection id="studio-meetings" fold={merged} title={t('meetings.title')} description={t('meetings.subtitle')}>
                  <MeetingHours cardId={id} slug={card.slug} lang={lang} stored={(card.theme as Record<string, unknown> | null)?.availability} />
                </StudioSection>
              </div>
            )}

            {(activeTab === 'settings' || merged) && (
              <div className={merged ? 'mt-3 space-y-3' : 'space-y-10'}>
                <StudioSection fold={merged} title={t('settings.general')} description={t('settings.subtitle')}>
                  <div className="space-y-6">
                    <Field label={t('settings.title')} hint={t('settings.slugHint')} error={say('slug')} errorId="studio-slug-err">
                      <div dir="ltr" className={`flex max-w-md items-center rounded-lg ring-1 ring-inset focus-within:ring-accent ${say('slug') ? 'ring-red-600/70' : 'ring-line-strong'}`}>
                        <span className="ps-3 font-mono text-sm text-faint">/c/</span>
                        <input
                          className="h-11 min-w-0 flex-1 bg-transparent pe-3 font-mono text-sm text-ink outline-none sm:h-9"
                          value={slug}
                          {...checks.bind('slug', 'studio-slug-err')}
                          aria-invalid={!!say('slug') || undefined}
                          aria-describedby={say('slug') ? 'studio-slug-err' : undefined}
                          onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                        />
                      </div>
                    </Field>

                    <div>
                      <p className="mb-2 text-xs text-muted">{t('settings.visibility')}</p>
                      <div className="grid max-w-md gap-2 sm:grid-cols-2">
                        {([true, false] as const).map((published) => {
                          const selected = card.isPublished === published;
                          return (
                            <button
                              key={String(published)}
                              onClick={() =>
                                !selected &&
                                run(() => authFetch(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify({ isPublished: published }) }))
                              }
                              aria-pressed={selected}
                              className={`flex flex-col rounded-[10px] p-3 text-start transition-shadow ${
                                selected ? 'shadow-[inset_0_0_0_1.5px_var(--v-accent),0_0_0_3px_rgba(var(--v-accent-rgb),0.15)]' : 'ring-1 ring-inset ring-line hover:bg-elevated'
                              }`}
                            >
                              <span className="flex items-center gap-2 text-sm font-medium text-ink">
                                <span className={`h-2 w-2 rounded-full ${published ? 'bg-emerald-500' : 'bg-faint'}`} />
                                {published ? t('settings.published') : t('settings.draft')}
                              </span>
                              <span className="mt-1 block text-xs leading-relaxed text-faint">
                                {published ? t('settings.publishedHint') : t('settings.draftHint')}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </StudioSection>

                <StudioSection
                  fold={merged}
                  title={t('nfc.provisioning')}
                  description={t('nfc.subtitle')}
                  action={
                    <Link href="/tags" className="v-btn v-btn-ghost">
                      {t('nfc.manage')}
                    </Link>
                  }
                >
                  {/* Write a blank tag from this phone — Chromium on Android only,
                      and the component says so itself everywhere else. */}
                  <NfcProgrammer cardId={id} onProgrammed={() => void load()} />

                  <h3 className="mb-2 mt-8 text-sm font-medium text-ink">{t('nfc.title')}</h3>
                  {linkedTags.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{t('nfc.empty')}</p>
                  ) : (
                    <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-inset ring-line">
                      {linkedTags.map((tag) => (
                        <li key={tag.id} className="flex items-center gap-3 px-3.5 py-3">
                          <span className="v-icon-tile">
                            <Icon name="tag" size={15} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p dir="ltr" className="truncate text-start font-mono text-xs text-ink rtl:text-right">
                              {tag.uid}
                            </p>
                            <p className="text-xs text-faint">
                              {tag.hardwareType.toLowerCase()} · {t('nfc.scanCount')}{' '}
                              <span className="tabular">{tag.activationCount}</span>
                            </p>
                          </div>
                          <span className="v-badge v-badge-success">{t('nfc.bound')}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-3 text-xs text-faint">{t('nfc.explain')}</p>
                </StudioSection>

                <Fold on={merged} title={t('variants.title')}>
                  <CardProfiles cardId={id} slug={card.slug} />
                </Fold>

                <MoveCard cardId={card.id} cardName={(card.vcardData as { fullName?: string } | null)?.fullName || card.slug} />

                <section className="rounded-xl ring-1 ring-inset ring-red-500/25">
                  <div className="px-4 py-4">
                    <h2 className="text-base font-semibold text-red-700 dark:text-red-400">{t('settings.danger')}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{t('settings.dangerZone')}</p>
                  </div>
                  <div className="border-t border-red-500/20 px-4 py-3">
                    <button onClick={() => setShowDeleteConfirm(true)} className="v-btn v-btn-danger" data-testid="studio-delete">
                      <Icon name="trash" size={14} /> {t('settings.deleteCard')}
                    </button>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>

        {/* Preview */}
        <aside
          aria-label={t('phonePreview.title')}
          className={`${previewOpen ? 'fixed inset-0 z-[95] overflow-y-auto' : 'hidden'} bg-elevated lg:static lg:block lg:w-[380px] lg:shrink-0 lg:overflow-y-auto lg:border-s lg:border-line xl:w-[430px]`}
        >
          <div className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur-md lg:hidden">
            <span className="text-base font-semibold text-ink">{t('phonePreview.title')}</span>
            <button type="button" onClick={() => setPreviewOpen(false)} className="v-btn v-btn-ghost">
              {t('phonePreview.backToEditing')}
            </button>
          </div>
          <div className="space-y-5 px-5 py-5">
            <LivePreview
              card={
                {
                  ...card,
                  vcardData: vcard,
                  theme: { ...card.theme, accent, mode, cover, lang, links: linkStyle, openInApp, layout, brand: showBrand, font },
                } as any
              }
              sections={previewSections}
              actions={actions}
              paymentLinks={paymentLinks}
              slug={card.slug}
              qrUrl={qrUrl}
            />
            <div id="share-card" className="scroll-mt-24">
              <ShareCard slug={card.slug} />
            </div>
          </div>
        </aside>
      </div>

      <LinkComposer
        kind={composer?.kind ?? null}
        action={composer?.action}
        initial={composer?.initial}
        onClose={() => setComposer(null)}
        onSubmit={saveLink}
        onDelete={
          composer?.action
            ? () => {
                const a = composer.action!;
                setComposer(null);
                void removeWithUndo('actions', a.id, t('links.removed'));
              }
            : undefined
        }
      />

      <ConfirmDialog
        open={showDeleteConfirm}
        title={t('settings.deleteTitle', { name: cardName })}
        body={t('settings.dangerZone')}
        confirmLabel={t('settings.confirmDelete')}
        busyLabel={t('settings.deleting')}
        cancelLabel={t('settings.cancel')}
        danger
        onConfirm={handleDeleteCard}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      <Sheet open={accountsOpen} onClose={() => setAccountsOpen(false)} closeLabel={t('templates.close')} title={t('accounts.title')}>
        {accountsOpen && (
          <AccountsForm
            actions={actions}
            onSave={saveAccounts}
            onMore={() => {
              setAccountsOpen(false);
              openPicker();
            }}
          />
        )}
      </Sheet>

      {/* A part of the card, tapped on the card: just its fields, saved as they are typed. */}
      <Sheet
        open={partSheet !== null}
        onClose={() => {
          if (partSheet === 'about') void saveAbout(aboutTyped.current);
          setPartSheet(null);
        }}
        closeLabel={t('templates.close')}
        title={partSheet ? t(`onCard.sheets.${partSheet}`) : ''}
        footer={
          <button
            type="button"
            onClick={() => {
              if (partSheet === 'about') void saveAbout(aboutTyped.current);
              setPartSheet(null);
            }}
            className="v-btn !h-11 w-full"
            data-testid="part-done"
          >
            {t('onCard.done')}
          </button>
        }
      >
        {partSheet === 'identity' && (
          <PartFields
            fields={[
              { key: 'fullName', label: t('profile.fullName'), placeholder: t('profile.fullNamePlaceholder'), autoComplete: 'name' },
              { key: 'title', label: t('profile.jobTitle'), placeholder: t('profile.jobTitlePlaceholder') },
              { key: 'company', label: t('profile.company'), placeholder: t('profile.companyPlaceholder'), autoComplete: 'organization' },
            ]}
            values={vcard}
            onCommit={(patch) => setVcard((v) => ({ ...v, ...patch }))}
          />
        )}
        {partSheet === 'details' && (
          <PartFields
            fields={[
              { key: 'greeting', label: t('profile.greeting'), placeholder: t('profile.greetingPlaceholder'), maxLength: 60 },
              { key: 'location', label: t('profile.location'), placeholder: t('profile.locationPlaceholder') },
              { key: 'languages', label: t('profile.languages'), placeholder: t('profile.languagesPlaceholder') },
              { key: 'responseTime', label: t('profile.responseTime'), placeholder: t('profile.responseTimePlaceholder') },
            ]}
            values={vcard}
            onCommit={(patch) => setVcard((v) => ({ ...v, ...patch }))}
          />
        )}
        {partSheet === 'about' && (
          <PartFields
            fields={[{ key: 'about', label: t('profileTab.about'), hint: t('profileTab.aboutHint'), placeholder: t('sections.bioPlaceholder'), multiline: true, maxLength: 1000 }]}
            values={{ about }}
            onCommit={(patch) => {
              aboutTyped.current = patch.about;
              setAboutDraft(patch.about);
            }}
          />
        )}
      </Sheet>

      <PublishedSheet open={justPublished} onClose={() => setJustPublished(false)} slug={card.slug} name={cardName} />

      {/* A tablet: the preview from a floating button. A phone: a bar of its own, with sharing beside it. */}
      {!previewOpen && (
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="fixed bottom-[calc(1rem+var(--v-dock,0px))] end-4 z-40 hidden h-12 items-center gap-2 rounded-full bg-ink px-5 text-base font-medium text-surface shadow-lg md:flex lg:hidden"
        >
          <Icon name="eye" size={17} />
          {t('phonePreview.open')}
        </button>
      )}
      {!previewOpen && (
        <div
          className="fixed inset-x-0 bottom-[var(--v-dock,0px)] z-40 flex gap-2 border-t border-line bg-surface/95 px-4 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur md:hidden"
          data-testid="studio-bottom-bar"
        >
          <button type="button" onClick={() => setPreviewOpen(true)} className="v-btn v-btn-ghost !h-11 flex-1 text-sm">
            <Icon name="eye" size={16} />
            {t('phonePreview.open')}
          </button>
          <button type="button" onClick={share} className="v-btn !h-11 flex-1 text-sm" data-testid="studio-share">
            <Icon name="share" size={16} />
            {card.isPublished ? t('phoneBar.share') : t('commandBar.publish')}
          </button>
        </div>
      )}

      {/* Platform picker */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsModalOpen(false)}
            // On a phone: a sheet from the bottom, no blur behind (costly while it moves).
            className="fixed inset-0 z-[120] flex items-end justify-center bg-canvas/70 md:items-start md:overflow-y-auto md:px-4 md:pt-[10vh] md:backdrop-blur-[2px]"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t('links.add')}
              initial={isPhone ? { y: '100%' } : { y: 8, opacity: 0 }}
              animate={isPhone ? { y: 0 } : { y: 0, opacity: 1 }}
              exit={isPhone ? { y: '100%' } : { y: 8, opacity: 0 }}
              transition={isPhone ? { type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.2 } : { duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl will-change-transform md:mb-10 md:block md:max-h-none md:max-w-[640px] md:rounded-2xl md:border md:border-line md:pb-0"
              data-testid="platform-picker"
            >
              {isPhone && <span aria-hidden className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-line-strong" />}
              <div className="flex items-center gap-3 border-b border-line px-4">
                <span className="text-faint">
                  <Icon name="search" size={17} />
                </span>
                <input
                  type="search"
                  // A phone keeps its keyboard down until search is wanted: the list is what is looked at first.
                  autoFocus={!isPhone}
                  enterKeyHint="search"
                  placeholder={t('platformPicker.searchPlaceholder')}
                  className="h-14 min-w-0 flex-1 bg-transparent text-md text-ink outline-none placeholder:text-faint"
                  value={platformSearch}
                  onChange={(e) => setPlatformSearch(e.target.value)}
                  onKeyDown={handleKeyDown}
                />
                {isPhone ? (
                  <button onClick={() => setIsModalOpen(false)} className="-me-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted" aria-label={t('settings.cancel')}>
                    <Icon name="x" size={18} />
                  </button>
                ) : (
                  <button onClick={() => setIsModalOpen(false)} className="v-kbd shrink-0" aria-label={t('settings.cancel')}>
                    Esc
                  </button>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 md:max-h-[min(460px,62vh)]">
                {pickerGroups.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted">{t('platformPicker.empty')}</p>}
                {pickerGroups.map((group) => (
                  <div key={group.key} className="pb-1">
                    <p className="px-2.5 pb-1 pt-2 text-2xs font-medium text-faint">{t(`platformPicker.categories.${group.key}`)}</p>
                    <div className="grid gap-0.5 sm:grid-cols-2">
                      {group.items.map((plat) => {
                        const current = visiblePlatforms[highlightedIndex];
                        const isHighlighted = current?.key === plat.key && current?.group === plat.group;
                        const isDisabled = plat.key === 'SAVE_CONTACT' && actions.some((a) => a.type === 'SAVE_CONTACT');
                        const isFav = favorites.includes(plat.key);
                        return (
                          <div
                            key={`${group.key}-${plat.key}`}
                            role="button"
                            tabIndex={-1}
                            aria-disabled={isDisabled}
                            onClick={() => !isDisabled && handleSelectPlatform(plat)}
                            className={`group/item flex h-12 cursor-pointer items-center gap-3 rounded-lg px-2.5 md:h-11 ${
                              isHighlighted ? 'bg-elevated' : 'hover:bg-elevated'
                            } ${isDisabled ? 'cursor-not-allowed opacity-40' : ''}`}
                          >
                            <BrandBubble kind={plat} size={30} />
                            <span className="min-w-0 flex-1 truncate text-sm text-ink">{pickerLabel(plat)}</span>
                            <button
                              onClick={(e) => handleToggleFav(e, plat.key)}
                              aria-pressed={isFav}
                              title={isFav ? t('platformPicker.unfavorite') : t('platformPicker.favorite')}
                              aria-label={isFav ? t('platformPicker.unfavorite') : t('platformPicker.favorite')}
                              className={`flex h-7 w-7 items-center justify-center rounded-md ${
                                isFav ? 'text-amber-500' : 'text-faint opacity-0 hover:text-ink focus-visible:opacity-100 group-hover/item:opacity-100'
                              }`}
                            >
                              <Icon name="star" size={14} className={isFav ? 'fill-current' : undefined} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden border-t border-line bg-elevated px-4 py-2.5 text-xs text-faint sm:block">{t('platformPicker.hint')}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}

/** On a phone, a set of choices as one row that scrolls sideways, instead of rows stacked down the page. */
const ROW_ON_PHONE =
  'max-md:-mx-5 max-md:flex max-md:overflow-x-auto max-md:px-5 max-md:pb-1 no-scrollbar max-md:[&>*]:w-28 max-md:[&>*]:shrink-0';
const ROW_ON_PHONE_FLEX = 'flex-wrap max-md:-mx-5 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5 max-md:py-1 no-scrollbar';

/** The first designs a phone shows: six, with the one in use always among them. */
function firstDesigns(current: string): Template[] {
  const first = TEMPLATES.slice(0, 6);
  if (first.some((x) => x.id === current)) return first;
  const inUse = TEMPLATES.find((x) => x.id === current);
  return inUse ? [inUse, ...first.slice(0, 5)] : first;
}

/** Up to two letters for a card without a photo, as the card itself shows. */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase() || '?';
}

/**
 * On a phone's "More", a part shown as one closed row: its name and what it
 * is for, opened with a tap. Elsewhere, the part as it is.
 */
function Fold({ on, title, description, children }: { on: boolean; title: string; description?: string; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <details className="group rounded-xl ring-1 ring-inset ring-line [&_summary::-webkit-details-marker]:hidden" data-testid="studio-fold">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{title}</span>
          {description && <span className="mt-0.5 line-clamp-1 block text-xs text-faint">{description}</span>}
        </span>
        <Icon name="chevron-down" size={15} className="shrink-0 text-faint transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-line px-4 py-4 [&_h2+p]:hidden [&_h2]:sr-only">{children}</div>
    </details>
  );
}

function StudioSection({
  id,
  title,
  description,
  action,
  children,
  fold = false,
}: {
  id?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  /** Folded to one row on a phone's "More". */
  fold?: boolean;
}) {
  if (fold) {
    return (
      <div id={id} className="scroll-mt-16">
        <Fold on title={title} description={description}>
          {action && <div className="mb-3">{action}</div>}
          {children}
        </Fold>
      </div>
    );
  }
  return (
    <section id={id} className="scroll-mt-16">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-[-0.012em] text-ink rtl:tracking-normal">{title}</h2>
          {description && <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, error, errorId, children }: { label: string; hint?: string; error?: string | null; errorId?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline gap-1.5 text-xs text-muted">
        {label}
        {hint && <span className="text-xs text-faint">· {hint}</span>}
      </span>
      {children}
      {errorId && <FieldError id={errorId}>{error}</FieldError>}
    </label>
  );
}

function RowButton({
  label,
  onClick,
  disabled,
  pressed,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors disabled:opacity-30 sm:h-8 sm:w-8 ${
        danger ? 'text-muted hover:bg-red-500/10 hover:text-red-600' : 'text-muted hover:bg-elevated hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}

/** A cover pattern in small, as the card draws it (see CoverArt). */
function CoverSwatch({ type, accent, className = 'h-12 rounded-md ring-1 ring-inset ring-black/10' }: { type: CoverStyle; accent: string; className?: string }) {
  const background =
    type === 'solid'
      ? accent
      : type === 'gradient'
        ? `linear-gradient(160deg, ${shade(accent, 18)}, ${accent} 45%, ${shade(accent, -40)})`
        : type === 'mesh'
          ? `radial-gradient(60% 90% at 12% 10%, ${shade(accent, 45)}, transparent 70%), radial-gradient(70% 100% at 95% 100%, ${shade(accent, -45)}, transparent 70%), ${accent}`
          : type === 'lines'
            ? `repeating-linear-gradient(135deg, rgba(255,255,255,0.12) 0 1px, transparent 1px 7px), linear-gradient(160deg, ${shade(accent, 10)}, ${shade(accent, -30)})`
            : 'radial-gradient(rgba(255,255,255,0.5) 1px, transparent 1px) 0 0 / 10px 10px, #0b0b10';
  return <span className={`block ${className}`} style={{ background }} />;
}

/** Where the photo, name and buttons sit, in small. */
function LayoutSketch({ layout, accent }: { layout: Layout; accent: string }) {
  const bar = (w: string, strong = false) => <span className={`block h-1.5 rounded-full ${strong ? 'bg-ink/60' : 'bg-ink/15'}`} style={{ width: w }} />;
  const buttons = (
    <span className="mt-2 grid grid-cols-2 gap-1">
      <span className="h-2.5 rounded-[3px]" style={{ background: accent }} />
      <span className="h-2.5 rounded-[3px] ring-1 ring-inset ring-ink/15" />
    </span>
  );
  const photo = (size: number, extra = '') => (
    <span className={`block shrink-0 rounded-full ring-2 ring-surface ${extra}`} style={{ width: size, height: size, background: shade(accent, -30) }} />
  );
  return (
    <span className="block h-[104px] overflow-hidden rounded-lg bg-surface ring-1 ring-inset ring-line" aria-hidden>
      {layout === 'classic' && (
        <>
          <span className="block h-7" style={{ background: accent }} />
          <span className="block px-2">
            {photo(20, '-mt-2.5')}
            <span className="mt-1.5 block space-y-1">{bar('60%', true)}{bar('40%')}</span>
            {buttons}
          </span>
        </>
      )}
      {layout === 'centered' && (
        <>
          <span className="block h-7" style={{ background: accent }} />
          <span className="flex flex-col items-center px-2">
            {photo(22, '-mt-3')}
            <span className="mt-1.5 flex w-full flex-col items-center space-y-1">{bar('55%', true)}{bar('35%')}</span>
            <span className="w-full">{buttons}</span>
          </span>
        </>
      )}
      {layout === 'spotlight' && (
        <>
          <span className="relative block h-[62px]" style={{ background: `linear-gradient(180deg, ${shade(accent, 20)}, ${shade(accent, -60)})` }}>
            <span className="absolute bottom-1.5 start-2 block w-[70%] space-y-1">
              <span className="block h-1.5 w-[70%] rounded-full bg-white/90" />
              <span className="block h-1.5 w-[45%] rounded-full bg-white/50" />
            </span>
          </span>
          <span className="block px-2">{buttons}</span>
        </>
      )}
      {layout === 'minimal' && (
        <span className="block px-2 pt-2">
          <span className="flex items-center justify-between">
            <span className="block h-1.5 w-8 rounded-full bg-ink/15" />
            <span className="block h-2.5 w-2.5 rounded-full ring-1 ring-inset ring-ink/20" />
          </span>
          <span className="mt-2.5 flex items-center gap-1.5">
            <span className="block h-5 w-5 shrink-0 rounded-[6px]" style={{ background: shade(accent, -30) }} />
            <span className="block flex-1 space-y-1">{bar('70%', true)}{bar('45%')}</span>
          </span>
          <span className="mt-2 block h-[2px] w-4 rounded-full" style={{ background: accent }} />
          {buttons}
        </span>
      )}
    </span>
  );
}

function OptionCard({
  selected,
  onClick,
  label,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-[10px] p-2 text-start transition-shadow ${
        selected ? 'shadow-[inset_0_0_0_1.5px_var(--v-accent),0_0_0_3px_rgba(var(--v-accent-rgb),0.15)]' : 'ring-1 ring-inset ring-line hover:bg-elevated'
      }`}
    >
      {children}
      <span className="mt-2 block px-0.5 text-xs font-medium text-ink">{label}</span>
    </button>
  );
}

/** A ready-made design in small: its cover, colour and light or dark, as the card wears it. */
function TemplateTile({ tpl, selected, busy, onClick }: { tpl: Template; selected: boolean; busy: boolean; onClick: () => void }) {
  const dark = tpl.mode === 'dark';
  const cover: CoverStyle = tpl.cover ?? (dark ? 'constellation' : 'gradient');
  const line = dark ? 'rgba(255,255,255,' : 'rgba(0,0,0,';
  return (
    <button type="button" role="radio" aria-checked={selected} aria-label={tpl.name} onClick={onClick} className="group min-w-0 text-start" data-testid={`template-${tpl.id}`}>
      <span
        className={`relative block overflow-hidden rounded-xl transition-shadow ${
          selected ? 'shadow-[0_0_0_2px_hsl(var(--v-surface)),0_0_0_4px_var(--v-accent)]' : 'ring-1 ring-inset ring-line group-hover:ring-line-strong'
        }`}
        style={{ background: dark ? '#141416' : '#ffffff' }}
      >
        <CoverSwatch type={cover} accent={tpl.accent} className="h-9" />
        <span className="block px-2.5 pb-2.5">
          <span className="-mt-3.5 block h-7 w-7 rounded-full" style={{ background: tpl.accent, boxShadow: `0 0 0 2px ${dark ? '#141416' : '#ffffff'}` }} />
          <span className="mt-2 block h-1.5 w-3/4 rounded-full" style={{ background: `${line}0.6)` }} />
          <span className="mt-1 block h-1 w-1/2 rounded-full" style={{ background: `${line}0.2)` }} />
          <span className="mt-2 block h-2.5 rounded" style={{ background: tpl.accent }} />
        </span>
        {(selected || busy) && (
          <span className="absolute end-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
            <Icon name={busy ? 'loader' : 'check'} size={12} className={busy ? 'animate-spin' : undefined} />
          </span>
        )}
      </span>
      <span className={`mt-1.5 block truncate text-xs ${selected ? 'font-medium text-ink' : 'text-muted'}`}>{tpl.name}</span>
    </button>
  );
}

/** At the end of a part: the next one, so a card is made by going down the list. */
function NextPart({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="mt-10 flex justify-end border-t border-line pt-5">
      <button type="button" onClick={onClick} className="v-btn v-btn-ghost">
        {label}
        <Icon name="arrow" size={14} className="rtl:rotate-180" />
      </button>
    </div>
  );
}

/** Card completeness as a small ring. */
function ScoreRing({ value }: { value: number }) {
  const r = 14;
  const c = 2 * Math.PI * r;
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" className="shrink-0 -rotate-90" aria-hidden>
      <circle cx="17" cy="17" r={r} fill="none" stroke="hsl(var(--v-border))" strokeWidth="3.5" />
      <circle
        cx="17"
        cy="17"
        r={r}
        fill="none"
        stroke="var(--v-accent)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={`${(value / 100) * c} ${c}`}
      />
    </svg>
  );
}

/** A small drawing of each link layout, so the choice reads before its name. */
/** The networks' own colours, as the card now draws its links. */
const SKETCH_COLORS = ['#1877F2', '#E1306C', '#0A66C2', '#25D366'];

function LinkStyleSketch({ style }: { style: LinkStyle }) {
  return (
    <span aria-hidden className="flex h-12 flex-col justify-center gap-1.5 rounded-lg bg-elevated px-2.5 ring-1 ring-inset ring-line">
      {style === 'icons' ? (
        <span className="flex gap-1.5">
          {SKETCH_COLORS.map((c) => (
            <span key={c} className="h-4 w-4 rounded-[5px]" style={{ background: c }} />
          ))}
        </span>
      ) : style === 'buttons' ? (
        SKETCH_COLORS.slice(0, 2).map((c) => (
          <span key={c} className="flex h-3.5 w-full items-center rounded-[4px] bg-ink/[0.07] px-0.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c }} />
          </span>
        ))
      ) : (
        SKETCH_COLORS.slice(0, 2).map((c) => (
          <span key={c} className="flex items-center gap-1.5">
            <span className="h-3 w-3 shrink-0 rounded-[3px]" style={{ background: c }} />
            <span className="h-1.5 w-2/3 rounded-full bg-ink/15" />
          </span>
        ))
      )}
    </span>
  );
}

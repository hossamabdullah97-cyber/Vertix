'use client';

import { useCallback, useEffect, useRef, useState, useMemo, use } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { offerUndo } from '@/lib/undo';
import { problemOf, useChecks } from '@/lib/validate';
import { authFetch, getToken, peek, remember, type Card as CardType, type Section, type CardAction, type NfcTag } from '@/lib/client';

import { CardProfiles } from '@/components/CardProfiles';
import PaymentLinksManager, { type PaymentLinkRow } from '@/components/cards/PaymentLinksManager';
import { LinkComposer, type LinkDraft } from '@/components/cards/LinkComposer';
import { configFor, kindOf, quickByDefault, valueProblem, type Found, type LinkKind } from '@/lib/link-kinds';
import QuickStart from '@/components/cards/QuickStart';
import NfcProgrammer from '@/components/nfc/NfcProgrammer';
import AppShell from '@/components/AppShell';
import { PublishedSheet } from '@/components/cards/PublishedSheet';
import { coverOf, fontOf, layoutOf, linkStyleOf, modeOf, type CardFont, type CoverStyle, type Layout, type LinkStyle, type ThemeMode } from '@/lib/profile';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { MeetingHours } from '@/components/cards/MeetingHours';
import { paletteFromImage } from '@/lib/palette';
import { PresenceBadge, useCardPresence } from '@/components/cards/Presence';
import { Icon } from '@/components/Icon';
import { MoveCard } from '@/components/cards/MoveCard';
import { useIsPhone, useMediaQuery } from '@/lib/useIsPhone';
import { contactAfter, sameNumber } from '@/lib/contact-sync';
import { keptCover, withCover } from '@/lib/covers';
import { CardStage, type StagePart } from '@/components/studio/CardStage';
import { PhoneStudio } from '@/components/studio/PhoneStudio';
import { CoverPicker } from '@/components/studio/CoverPicker';
import { InfoPane } from '@/components/studio/InfoPane';
import { AppsPane } from '@/components/studio/AppsPane';
import { ContentPane } from '@/components/studio/ContentPane';
import { LookOptions } from '@/components/studio/LookOptions';
import { Field, Fold } from '@/components/studio/parts';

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

/** The card's four parts, in the order it is made; its settings are apart, in the menu. */
const PARTS = ['cover', 'info', 'apps', 'content'] as const;
type TabId = (typeof PARTS)[number] | 'settings';
/** Older addresses (`?tab=links` …) still open the part that now holds what they showed. */
const LEGACY_TABS: Record<string, TabId> = {
  settings: 'settings',
  profiles: 'settings',
  nfc: 'settings',
  card: 'cover',
  design: 'cover',
  templates: 'cover',
  profile: 'info',
  links: 'apps',
  extras: 'content',
  sections: 'content',
};
function tabFromUrl(): TabId {
  if (typeof window === 'undefined') return 'cover';
  const q = new URLSearchParams(window.location.search).get('tab') ?? '';
  return (PARTS as readonly string[]).includes(q) ? (q as TabId) : (LEGACY_TABS[q] ?? 'cover');
}
const PART_ICONS: Record<(typeof PARTS)[number], string> = { cover: 'image', info: 'user', apps: 'grid', content: 'list' };
/** What the card beside the tools shows while a part is open. */
const PART_SHOWN: Record<TabId, StagePart> = { cover: 'cover', info: 'identity', apps: 'apps', content: 'content', settings: 'cover' };

export default function CardBuilderStudio(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { t } = useTranslation('cardEditor');
  const router = useRouter();
  const id = params.id;

  // Visual Builder States
  const [justPublished, setJustPublished] = useState(false);
  const isPhone = useIsPhone();
  // Beside the tools on a wide screen; on a phone or a tablet the card is the screen, and a tool opens over it.
  const wide = useMediaQuery('(min-width: 1024px)', true);
  const [windowHeight, setWindowHeight] = useState(800);
  useEffect(() => {
    const update = () => setWindowHeight(window.innerHeight);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  // While something is typed on a phone, the keyboard takes half the screen: the card shrinks to the part being written.
  const [typing, setTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setTypingSoon = (on: boolean) => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    // A moment later, so the tap that moved the focus still lands where it was aimed.
    typingTimer.current = setTimeout(() => setTyping(on), on ? 60 : 180);
  };
  // Payments and meeting times under Content, opened by the ways in from elsewhere (back from connecting a calendar, for one).
  const [openFold, setOpenFold] = useState<'payments' | 'meetings' | null>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('connected') ? 'meetings' : null,
  );
  // The part open, kept in the address (?tab=) so a reload or a link comes back to it.
  const [activeTab, setActiveTab] = useState<TabId>(tabFromUrl);
  // On a phone, whether its tool is open over the card: from the start when the address asks for a part.
  const [toolOpen, setToolOpen] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('tab'));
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
  // The About text as it is typed; null while it is what the card holds.
  const [aboutDraft, setAboutDraft] = useState<string | null>(null);
  // Colours taken from the card's own pictures (and the workspace logo), offered as accents.
  const [photoColors, setPhotoColors] = useState<string[]>([]);
  const addColors = useCallback((colors: string[]) => setPhotoColors((prev) => [...new Set([...colors, ...prev])].slice(0, 6)), []);

  // Local changes editing states
  const [slug, setSlug] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [vcard, setVcard] = useState<Record<string, string>>({});
  const [accent, setAccent] = useState('#2563eb');
  const [mode, setMode] = useState<ThemeMode>('light');
  const [cover, setCover] = useState<CoverStyle>('solid');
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
  const [linkStyle, setLinkStyle] = useState<LinkStyle>('icons');
  // Teammates with this card open right now.
  const others = useCardPresence(id);
  const [openInApp, setOpenInApp] = useState(false);
  const [font, setFont] = useState<CardFont>('modern');
  const editorRef = useRef<HTMLDivElement>(null);
  /** What each section will hold once the saves on their way land. */
  const sectionSaves = useRef(new Map<string, Record<string, unknown>>());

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
    const coverV: CoverStyle = coverOf(th.cover);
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

  // Opening the cover's part, the colours of the photo, cover and workspace logo already on the card are read
  // (a picture another site will not share is skipped).
  const avatarUrl = vcard.avatar ?? '';
  const coverUrl = vcard.coverImage ?? '';
  useEffect(() => {
    if (activeTab !== 'cover') return;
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

  // Opened from the getting-started guide to share the card: its ways to be shared open at once.
  const cardLoaded = !!card;
  useEffect(() => {
    if (!cardLoaded || new URLSearchParams(window.location.search).get('share') !== '1') return;
    setJustPublished(true);
  }, [cardLoaded]);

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

  // What the editor holds right now, for work that outlives the render it started in.
  const bodyRef = useRef('');
  bodyRef.current = JSON.stringify(identityPayload(slug, templateId, vcard, { accent, mode, cover, lang, links: linkStyle, openInApp, layout, brand: showBrand, font }));
  const heldVcard = () => (JSON.parse(bodyRef.current) as ReturnType<typeof identityPayload>).vcardData;

  /**
   * Persist any pending identity/theme edit immediately (used before a
   * structural mutation pulls fresh server state, so nothing is lost).
   */
  const flushIdentity = async () => {
    const body = bodyRef.current;
    if (body === lastSavedRef.current) return;
    await authFetch(`/cards/${id}`, { method: 'PATCH', body });
    lastSavedRef.current = body;
    pushHistory(body);
  };

  /**
   * The card read again after a change, laid under what was typed meanwhile:
   * a field changed since is kept as it is (its own save is on the way), and
   * the rest is the server's.
   */
  const applyUnder = (c: CardType, base: string) => {
    const [was, now] = [base, bodyRef.current].map((x) => JSON.parse(x) as ReturnType<typeof identityPayload>);
    const theirs = (c.vcardData as Record<string, string>) ?? {};
    const mine = Object.entries(now.vcardData).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was.vcardData[k]));
    setCard(c);
    setSections([...(c.sections ?? [])].sort((a, b) => a.order - b.order));
    setActions([...(c.actions ?? [])].sort((a, b) => a.order - b.order));
    lastSavedRef.current = JSON.stringify({ ...was, slug: c.slug, vcardData: theirs });
    setVcard({ ...theirs, ...Object.fromEntries(mine) });
    if (now.slug === was.slug) setSlug(c.slug);
  };

  // Structural mutation helper (sections / actions / publish). Flushes identity
  // first, then re-reads the authoritative card so the editor mirrors the DB.
  // One at a time, in order, so an earlier answer never lands on a later one.
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const run = (fn: () => Promise<unknown>): Promise<CardType> => {
    setError('');
    setAutoSaveStatus('Saving...');
    const turn = queueRef.current.then(async () => {
      try {
        await flushIdentity();
        const base = lastSavedRef.current;
        await fn();
        const c = await authFetch<CardType>(`/cards/${id}`);
        if (bodyRef.current === base) {
          applyCard(c);
          pushHistory(lastSavedRef.current);
          setAutoSaveStatus('Saved');
        } else applyUnder(c, base);
        return c;
      } catch (e) {
        setError((e as Error).message);
        setAutoSaveStatus('Offline');
        throw e;
      }
    });
    queueRef.current = turn.catch(() => undefined);
    return turn;
  };

  const reorder = (res: 'sections' | 'actions', ids: string[]) =>
    run(() => authFetch(`/cards/${id}/${res}/reorder`, { method: 'PATCH', body: JSON.stringify({ ids }) }));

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
  /** What "Done" does while an app is open in the panel. */
  const finishApp = useRef<(() => void) | null>(null);
  /** The new order shows at once; the card's own comes back if it is refused. */
  const reorderApps = (ids: string[]) => {
    const before = actions;
    setActions(ids.flatMap((x) => before.find((a) => a.id === x) ?? []).map((a, order) => ({ ...a, order })));
    void reorder('actions', ids).catch(() => setActions(before));
  };

  /**
   * A button from the composer, made or changed in one go. The number and
   * email people save with the contact follow the button they came from.
   */
  const saveLink = async ({ config }: LinkDraft) => {
    if (!composer) return;
    const { kind, action } = composer;
    const fill = contactAfter(vcard, actions, action, kind, config);
    await run(async () => {
      if (action) await authFetch(`/cards/${id}/actions/${action.id}`, { method: 'PATCH', body: JSON.stringify({ config }) });
      else await authFetch(`/cards/${id}/actions`, { method: 'POST', body: JSON.stringify({ type: kind.type, config }) });
      if (Object.keys(fill).length) await authFetch(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify({ vcardData: { ...heldVcard(), ...fill } }) });
    });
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
      if (Object.keys(fill).length) await authFetch(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify({ vcardData: { ...heldVcard(), ...fill } }) });
    });
  };

  /** An app picked: added at once when the card already knows its number or address, else asked for. */
  const addApp = (kind: LinkKind, initial?: string) => {
    const known = kind.type === 'CALL' || kind.type === 'WHATSAPP' ? vcard.phone : kind.type === 'EMAIL' ? vcard.email : '';
    if (initial === undefined && known?.trim() && !valueProblem(kind, known) && !actions.some((a) => kindOf(a).key === kind.key)) {
      void addMany([{ kind, value: known.trim() }]).catch(() => {});
      return;
    }
    openComposer(kind, undefined, initial ?? known ?? undefined);
  };

  /** The number or email changed in the details: the apps that carried the old one carry the new. */
  const followContact = (key: 'phone' | 'email', from: string, to: string) => {
    if (problemOf(to, { kind: 'email' }) && key === 'email') return;
    if (key === 'phone' && (to.replace(/\D/g, '').length < 7 || !/^[+\d\s().-]+$/.test(to))) return;
    const held = actions.filter((a) => {
      const v = typeof a.config?.[key] === 'string' ? (a.config[key] as string) : '';
      return key === 'phone' ? (a.type === 'CALL' || a.type === 'WHATSAPP') && sameNumber(v, from) : a.type === 'EMAIL' && v.trim().toLowerCase() === from.toLowerCase();
    });
    if (!held.length) return;
    void run(() => Promise.all(held.map((a) => authFetch(`/cards/${id}/actions/${a.id}`, { method: 'PATCH', body: JSON.stringify({ config: { ...a.config, [key]: to } }) })))).catch(() => {});
  };

  /** A new piece of content, and its id, to open it. */
  const addSection = async (type: string): Promise<string | null> => {
    const had = new Set(sections.map((s) => s.id));
    const c = await run(() => authFetch(`/cards/${id}/sections`, { method: 'POST', body: JSON.stringify({ type, content: {} }) }));
    return c?.sections?.find((s) => !had.has(s.id))?.id ?? null;
  };

  if (!card && !error) {
    // The studio's own outline while the card loads: beside its tools, or alone over them on a phone.
    return (
      <AppShell title={t('shell.loadingTitle')} bleed screen>
        <div role="status" aria-label={t('shell.loading')} className="flex h-[100dvh] flex-col bg-surface lg:h-[calc(100vh-72px)] lg:flex-row">
          <div className="flex min-h-0 flex-1 justify-center pt-14 lg:order-2 lg:items-center lg:bg-canvas lg:pt-0">
            <span className="v-skeleton block h-full w-full max-w-[640px] lg:h-[80%] lg:w-[340px] lg:rounded-[36px]" />
          </div>
          <div className="flex h-[78px] items-center justify-around px-4 lg:h-auto lg:w-[430px] lg:shrink-0 lg:items-start lg:border-e lg:border-line lg:px-6 lg:pt-6">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="v-skeleton block h-5 w-14 rounded-md" />
            ))}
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
      <AppShell title={t('shell.title')} bleed mobileTitle={false} focus screen>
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
  const linkedTags = tags.filter((tag) => tag.cardId === id);

  const title = (
    <>
      <Link href="/cards" className="v-hit shrink-0 font-normal text-faint transition-colors hover:text-ink max-lg:hidden">
        {t('commandBar.backToCards')}
      </Link>
      <span className="shrink-0 font-normal text-faint max-lg:hidden" aria-hidden>
        /
      </span>
      <span className="min-w-0 truncate">{cardName}</span>
      <span className={`v-badge shrink-0 ${card.isPublished ? 'v-badge-success' : 'v-badge-neutral'}`}>
        {card.isPublished ? t('status.live') : t('status.draft')}
      </span>
      <PresenceBadge people={others} />
    </>
  );

  // Share: a draft goes live first, which ends on the same sheet.
  const share = () => (card.isPublished ? setJustPublished(true) : void togglePublish());
  const saveIcon = (size: number) => (
    <Icon
      name={autoSaveStatus === 'Saved' ? 'check' : saving ? 'loader' : 'x'}
      size={size}
      className={saving ? 'animate-spin' : autoSaveStatus === 'Offline' ? 'text-red-500' : ''}
    />
  );
  const menu = [
    // As visitors open it, in a page of its own.
    ...(wide ? [] : [{ key: 'view', label: t('commandBar.viewProfile'), icon: 'eye', onSelect: () => void window.open(card.isPublished ? `/c/${card.slug}` : `/preview/${id}`, '_blank', 'noopener') }]),
    { key: 'settings', label: t('settingsPart.open'), icon: 'settings', onSelect: () => switchTab('settings') },
    ...(card.isPublished ? [{ key: 'unpublish', label: t('commandBar.unpublish'), icon: 'eye-off', onSelect: () => void togglePublish() }] : []),
    { key: 'delete', label: t('settings.deleteCard'), icon: 'trash', onSelect: () => setShowDeleteConfirm(true), danger: true, separated: true },
  ];

  const headerActions = (
    <div className="flex items-center gap-1.5">
      <span role="status" title={statusLabel} className="me-1 flex items-center gap-1.5 text-xs text-faint">
        {saveIcon(13)}
        <span className="sr-only sm:not-sr-only">{statusLabel}</span>
      </span>
      {(
        [
          ['undo', handleUndo, historyIndex <= 0],
          ['redo', handleRedo, historyIndex >= history.length - 1],
        ] as const
      ).map(([key, go, off]) => (
        <button
          key={key}
          onClick={go}
          disabled={off}
          className="hidden h-9 w-9 items-center justify-center rounded-[12px] text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-30 lg:flex"
          title={t(`commandBar.${key}`)}
          aria-label={t(`commandBar.${key}`)}
        >
          <Icon name={key} size={16} />
        </button>
      ))}
      <a href={card.isPublished ? `/c/${card.slug}` : `/preview/${id}`} target="_blank" rel="noreferrer" className="v-btn v-btn-ghost max-lg:!hidden">
        <Icon name="eye" size={15} />
        {t('commandBar.viewProfile')}
      </a>
      <button onClick={share} className="v-btn px-5" data-testid="studio-share">
        {card.isPublished ? t('phoneBar.share') : t('commandBar.publish')}
      </button>
      <ActionMenu bordered label={t('commandBar.more')} items={menu} />
    </div>
  );

  // A new part starts at its top and the address says which part is open.
  const switchTab = (next: TabId, focus?: string) => {
    setActiveTab(next);
    setToolOpen(true);
    if (next !== 'apps') setComposer(null);
    const url = new URL(window.location.href);
    if (next === 'cover') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    if (focus) {
      setTimeout(() => {
        const el = document.getElementById(focus);
        if (el?.matches('input, textarea')) el.focus();
        else el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
      return;
    }
    if (editorRef.current) editorRef.current.scrollTop = 0;
  };
  /** Puts the tool away, on a phone: the card alone again. */
  const closeTool = () => {
    // An app open in the panel first: what was changed is saved, and its place is the list again.
    if (composer && finishApp.current) return finishApp.current();
    (document.activeElement as HTMLElement | null)?.blur?.();
    setToolOpen(false);
    if (activeTab === 'settings') setActiveTab('cover');
    const url = new URL(window.location.href);
    url.searchParams.delete('tab');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  };
  const openContent = (fold: 'payments' | 'meetings') => {
    setOpenFold(fold);
    switchTab('content', `studio-${fold}`);
  };

  // What a tap on a part of the card opens.
  const editPart = (target: string) => {
    if (target.startsWith('action:')) {
      const a = actions.find((x) => x.id === target.slice(7));
      if (!a) return;
      if (activeTab !== 'apps') switchTab('apps');
      return openComposer(kindOf(a), a);
    }
    if (target === 'cover') return switchTab('cover');
    if (target === 'photo') return switchTab('info');
    if (target === 'identity') return switchTab('info', 'info-fullName');
    if (target === 'details') return switchTab('info', 'info-location');
    if (target === 'about') return switchTab('info', 'info-about');
    if (target === 'main') return switchTab('info', 'info-phone');
    if (target === 'payments') return openContent('payments');
    if (target === 'sections') return switchTab('content');
  };

  // Content is saved whole, so a field left while the one before it is still being saved is laid over it, not over what the card held.
  const patchSection = async (s: Section, key: string, value: unknown) => {
    const content = { ...(sectionSaves.current.get(s.id) ?? s.content), [key]: value };
    sectionSaves.current.set(s.id, content);
    try {
      return await run(() => authFetch(`/cards/${id}/sections/${s.id}`, { method: 'PATCH', body: JSON.stringify({ content }) }));
    } finally {
      if (sectionSaves.current.get(s.id) === content) sectionSaves.current.delete(s.id);
    }
  };

  // About: the card's first About section, written with the details; every other section is under Content.
  const bio = sections.find((s) => s.type === 'BIO') ?? null;
  const storedAbout = typeof bio?.content.body === 'string' ? (bio.content.body as string) : '';
  const about = aboutDraft ?? storedAbout;
  const saveAbout = async () => {
    if (aboutDraft === null) return;
    const text = aboutDraft.trim();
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
  /** One place earlier or later among the apps, for whoever does not drag them. */
  const placesOf = (appId: string) => {
    const ids = actions.map((a) => a.id);
    const i = ids.indexOf(appId);
    const to = (j: number) => () => {
      const next = ids.filter((x) => x !== appId);
      next.splice(j, 0, appId);
      reorderApps(next);
    };
    return { back: i > 0 ? to(i - 1) : undefined, forward: i < ids.length - 1 ? to(i + 1) : undefined };
  };
  const extras = sections.filter((s) => s.id !== bio?.id);
  const moveSection = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= extras.length) return;
    const ids = sections.map((x) => x.id);
    const [x, y] = [ids.indexOf(extras[i].id), ids.indexOf(extras[j].id)];
    [ids[x], ids[y]] = [ids[y], ids[x]];
    void reorder('sections', ids).catch(() => {});
  };
  // The preview shows the About as it is typed, before it is saved.
  const shownSections: Section[] =
    aboutDraft === null
      ? sections
      : bio
        ? sections.map((s) => (s.id === bio.id ? { ...s, content: { ...s.content, body: aboutDraft } } : s))
        : aboutDraft.trim()
          ? [{ id: 'about-draft', type: 'BIO', order: -1, isVisible: true, content: { body: aboutDraft } }, ...sections]
          : sections;

  const shownCard = {
    ...card,
    vcardData: vcard,
    theme: { ...card.theme, accent, mode, cover, lang, links: linkStyle, openInApp, layout, brand: showBrand, font },
  } as CardType;
  const stage = { card: shownCard, sections: shownSections, actions, paymentLinks };
  const settingsOpen = activeTab === 'settings';
  const tabs = (
    <div role="tablist" aria-label={t('tabs.heading')} className="grid grid-cols-4 px-2 lg:px-5">
      {PARTS.map((part) => {
        const active = activeTab === part;
        return (
          <button
            key={part}
            role="tab"
            aria-selected={active}
            onClick={() => switchTab(part)}
            data-testid={`tab-${part}`}
            className={`relative flex min-h-12 min-w-0 items-center justify-center px-1 text-md transition-colors ${active ? 'font-semibold text-ink' : 'text-muted hover:text-ink'}`}
          >
            <span className="relative flex h-full max-w-full items-center">
              <span className="truncate">{t(`tabs.${part}`)}</span>
              {active && <span className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-ink" />}
            </span>
          </button>
        );
      })}
    </div>
  );
  const settingsBar = (
    <div className="flex min-h-12 items-center gap-1 px-2 lg:px-3">
      <button type="button" onClick={() => (wide ? switchTab('cover') : closeTool())} aria-label={t('settingsPart.back')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-muted hover:bg-elevated hover:text-ink">
        <Icon name="arrow" size={17} className="rotate-180 rtl:rotate-0" />
      </button>
      <h2 className="text-lg font-semibold text-ink">{t('settingsPart.title')}</h2>
    </div>
  );

  const pane = (
    <div
      className="px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-5 max-lg:mx-auto max-lg:max-w-[620px] lg:px-6 [&_input]:scroll-mt-12 [&_textarea]:scroll-mt-12"
      data-testid={`pane-${activeTab}`}
      onFocusCapture={(e) => !wide && (e.target as HTMLElement).matches('textarea, input:not([type=file]):not([type=color]):not([type=checkbox])') && setTypingSoon(true)}
      onBlurCapture={() => setTypingSoon(false)}
    >
      {activeTab === 'cover' && (
        <div className="space-y-6">
          <CoverPicker
            photo={vcard.coverImage ?? ''}
            kept={keptCover(vcard)}
            own={vcard.coverOwn ?? ''}
            onPhoto={(url) => setVcard(withCover(vcard, url))}
            accent={accent}
            onAccent={setAccent}
            offered={photoColors}
            onColors={addColors}
          />
          <Fold title={t('lookPart.title')} hint={t('lookPart.hint')} testId="look-more">
            <LookOptions
              accent={accent}
              hasPhoto={!!vcard.coverImage}
              mode={mode}
              onMode={setMode}
              font={font}
              onFont={setFont}
              cover={cover}
              onCover={setCover}
              layout={layout}
              onLayout={setLayout}
              linkStyle={linkStyle}
              onLinkStyle={setLinkStyle}
              lang={lang}
              onLang={setLang}
              brand={personalWorkspace ? null : showBrand}
              onBrand={() => setShowBrand((v) => !v)}
            />
          </Fold>
        </div>
      )}

      {activeTab === 'info' && (
        <InfoPane
          vcard={vcard}
          onChange={setVcard}
          about={about}
          onAbout={setAboutDraft}
          onAboutDone={() => void saveAbout()}
          onColors={addColors}
          say={say}
          bind={checks.bind}
          onNumber={followContact}
          lang={lang}
        />
      )}

      {activeTab === 'apps' && (
        <>
          {/* An app opens in the list's place, and the list comes back as it was. */}
          <div className={composer ? 'hidden' : undefined}>
            <AppsPane
              actions={actions}
              onAdd={addApp}
              onAddMany={addMany}
              onEdit={(a) => openComposer(kindOf(a), a)}
              onReorder={reorderApps}
              onPayments={() => openContent('payments')}
            />
          </div>
          <LinkComposer
            inline
            finish={finishApp}
            kind={composer?.kind ?? null}
            // As it is now: it may have been hidden or changed since it was picked.
            action={composer?.action && (actions.find((a) => a.id === composer.action!.id) ?? composer.action)}
            initial={composer?.initial}
            onClose={() => setComposer(null)}
            onSubmit={saveLink}
            onDelete={
              composer?.action &&
              (() => {
                const a = composer.action!;
                setComposer(null);
                void removeWithUndo('actions', a.id, t('links.removed'));
              })
            }
            onHide={
              composer?.action &&
              (() => {
                const a = composer.action!;
                setComposer(null);
                void run(() => authFetch(`/cards/${id}/actions/${a.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !a.isActive }) })).catch(() => {});
              })
            }
            onMove={composer?.action && placesOf(composer.action.id)}
          />
        </>
      )}

      {activeTab === 'content' && (
        <ContentPane
          sections={extras}
          onAdd={addSection}
          onPatch={(s, key, value) => void patchSection(s, key, value).catch(() => {})}
          onShow={(s, visible) => void run(() => authFetch(`/cards/${id}/sections/${s.id}`, { method: 'PATCH', body: JSON.stringify({ isVisible: visible }) })).catch(() => {})}
          onMove={moveSection}
          onRemove={(s) => void removeWithUndo('sections', s.id, t('sections.removed'))}
        >
          <Fold id="studio-payments" title={t('paymentLinks:title')} hint={t('contentPart.payments')} icon="wallet" open={openFold === 'payments'} onOpen={(o) => setOpenFold((f) => (o ? 'payments' : f === 'payments' ? null : f))}>
            <PaymentLinksManager cardId={id} onChange={setPaymentLinks} compact />
          </Fold>
          <Fold id="studio-meetings" title={t('meetings.title')} hint={t('contentPart.meetings')} icon="clock" open={openFold === 'meetings'} onOpen={(o) => setOpenFold((f) => (o ? 'meetings' : f === 'meetings' ? null : f))}>
            <MeetingHours cardId={id} slug={card.slug} lang={lang} stored={(card.theme as Record<string, unknown> | null)?.availability} />
          </Fold>
        </ContentPane>
      )}

      {settingsOpen && (
        <div className="space-y-6">
          <Field label={t('settings.title')} error={say('slug')} errorId="studio-slug-err">
            <div dir="ltr" className={`flex items-center rounded-[15px] bg-elevated ring-1 ring-inset focus-within:ring-accent ${say('slug') ? 'ring-red-600/70' : 'ring-transparent'}`}>
              <span className="ps-4 font-mono text-sm text-faint">/c/</span>
              <input
                className="h-[3.25rem] min-w-0 flex-1 bg-transparent pe-3 font-mono text-sm text-ink outline-none sm:h-12"
                value={slug}
                {...checks.bind('slug', 'studio-slug-err')}
                aria-invalid={!!say('slug') || undefined}
                aria-describedby={say('slug') ? 'studio-slug-err' : undefined}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
              />
            </div>
            <span className="mt-1.5 block text-xs text-muted">{t('settings.slugHint')}</span>
          </Field>

          <div>
            <p className="mb-1.5 text-sm text-muted">{t('settings.visibility')}</p>
            <div className="grid grid-cols-2 gap-2">
              {([true, false] as const).map((published) => {
                const selected = card.isPublished === published;
                return (
                  <button
                    key={String(published)}
                    onClick={() => !selected && void run(() => authFetch(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify({ isPublished: published }) })).catch(() => {})}
                    aria-pressed={selected}
                    className={`flex flex-col rounded-[15px] p-3.5 text-start transition-shadow ${selected ? 'bg-surface shadow-[inset_0_0_0_2px_hsl(var(--v-fg))]' : 'bg-elevated hover:bg-line'}`}
                  >
                    <span className="flex items-center gap-2 text-md font-medium text-ink">
                      <span className={`h-2 w-2 rounded-full ${published ? 'bg-emerald-500' : 'bg-faint'}`} />
                      {published ? t('settings.published') : t('settings.draft')}
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted">{published ? t('settings.publishedHint') : t('settings.draftHint')}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <Fold title={t('nfc.provisioning')} hint={t('nfc.subtitle')} icon="tag">
              {/* Write a blank tag from this phone — Chromium on Android only,
                  and the component says so itself everywhere else. */}
              <NfcProgrammer cardId={id} onProgrammed={() => void load()} />

              <div className="mb-2 mt-6 flex items-center justify-between gap-3">
                <h3 className="text-md font-medium text-ink">{t('nfc.title')}</h3>
                <Link href="/tags" className="v-hit text-sm font-medium text-accent">
                  {t('nfc.manage')}
                </Link>
              </div>
              {linkedTags.length === 0 ? (
                <p className="text-sm text-muted">{t('nfc.empty')}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {linkedTags.map((tag) => (
                    <li key={tag.id} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p dir="ltr" className="truncate text-start font-mono text-xs text-ink rtl:text-right">
                          {tag.uid}
                        </p>
                        <p className="text-xs text-faint">
                          {tag.hardwareType.toLowerCase()} · {t('nfc.scanCount')} <span className="tabular">{tag.activationCount}</span>
                        </p>
                      </div>
                      <span className="v-badge v-badge-success">{t('nfc.bound')}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-faint">{t('nfc.explain')}</p>
            </Fold>

            <Fold title={t('variants.title')} hint={t('settingsPart.variants')} icon="users">
              <CardProfiles cardId={id} slug={card.slug} />
            </Fold>
          </div>

          <MoveCard cardId={card.id} cardName={(card.vcardData as { fullName?: string } | null)?.fullName || card.slug} />

          <div className="border-t border-line pt-5">
            <button onClick={() => setShowDeleteConfirm(true)} className="v-btn v-btn-ghost !text-red-700 dark:!text-red-400" data-testid="studio-delete">
              <Icon name="trash" size={15} /> {t('settings.deleteCard')}
            </button>
            <p className="mt-2 text-xs leading-relaxed text-muted">{t('settings.dangerZone')}</p>
          </div>
        </div>
      )}
    </div>
  );

  const problem = error && (
    <div role="alert" className="flex items-center gap-2 bg-red-50 px-5 py-2.5 text-sm text-red-700 max-lg:rounded-[16px] max-lg:shadow-lg dark:bg-[#3a1717] dark:text-red-200">
          <Icon name="x" size={14} />
          <span className="min-w-0 flex-1">{error}</span>
          <button onClick={() => setError('')} className="v-hit text-xs font-medium hover:underline">
            {t('settings.cancel')}
          </button>
        </div>
  );

  return (
    <AppShell title={title} action={headerActions} bleed mobileTitle={false} focus={!wide} screen>
      {wide && problem}

      {wide ? (
        <div className="flex h-[calc(100vh-72px)]">
          <div ref={editorRef} className="w-[430px] shrink-0 overflow-y-auto border-e border-line bg-surface">
            <div className="sticky top-0 z-10 bg-surface pt-2">{settingsOpen ? settingsBar : tabs}</div>
            {pane}
          </div>
          <aside aria-label={t('phonePreview.title')} className="flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-canvas">
            <CardStage {...stage} height={Math.max(420, Math.min(780, windowHeight - 72 - 48))} part={PART_SHOWN[activeTab]} onEdit={editPart} />
          </aside>
        </div>
      ) : (
        <PhoneStudio
          notice={problem}
          bar={
            <>
              <Link href="/cards" aria-label={t('commandBar.backToCards')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-ink active:bg-elevated">
                <Icon name="arrow" size={18} className="rotate-180 rtl:rotate-0" />
              </Link>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-semibold leading-tight text-ink">{cardName}</span>
                <span className="flex items-center gap-1.5 text-xs text-muted" role="status">
                  {saveIcon(11)}
                  {statusLabel}
                </span>
              </span>
              {/* While a tool is open, the way back to the whole card; then the way to send it. */}
              {toolOpen && !settingsOpen ? (
                <button type="button" onClick={closeTool} className="v-btn !h-11 px-6 text-md" data-testid="studio-done">
                  {t('phoneBar.done')}
                </button>
              ) : (
                <button type="button" onClick={share} className="v-btn !h-11 px-5 text-md" data-testid="studio-share">
                  {card.isPublished ? t('phoneBar.share') : t('commandBar.publish')}
                </button>
              )}
              <ActionMenu label={t('commandBar.more')} items={menu} />
            </>
          }
          tools={PARTS.map((id) => ({ id, label: t(`tabs.${id}`), icon: PART_ICONS[id] }))}
          open={toolOpen ? activeTab : null}
          onOpen={(part) => switchTab(part as TabId)}
          onClose={closeTool}
          onBack={composer ? () => setComposer(null) : undefined}
          alone={toolOpen && settingsOpen ? settingsBar : undefined}
          typing={typing}
          stage={{ ...stage, part: PART_SHOWN[activeTab], onEdit: editPart }}
        >
          {pane}
        </PhoneStudio>
      )}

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

      <PublishedSheet open={justPublished} onClose={() => setJustPublished(false)} slug={card.slug} name={cardName} />
    </AppShell>
  );
}

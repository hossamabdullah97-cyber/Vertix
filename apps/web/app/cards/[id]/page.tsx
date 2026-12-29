'use client';

import { useCallback, useEffect, useRef, useState, useMemo, use } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { offerUndo } from '@/lib/undo';
import { problemOf, useChecks } from '@/lib/validate';
import { authFetch, getToken, peek, remember, type Card as CardType, type Me, type Section, type CardAction, type NfcTag } from '@/lib/client';
import { can } from '@/lib/permissions';
import { ORG_UPDATED } from '@/components/OrgMark';

import { CardProfiles } from '@/components/CardProfiles';
import PaymentLinksManager, { type PaymentLinkRow } from '@/components/cards/PaymentLinksManager';
import { LinkComposer, type LinkDraft } from '@/components/cards/LinkComposer';
import { configFor, kindOf, isQuickAction, quickByDefault, valueProblem, type Found, type LinkKind } from '@/lib/link-kinds';
import QuickStart from '@/components/cards/QuickStart';
import { LinkChip } from '@/components/nfc/LinkChip';
import AppShell from '@/components/AppShell';
import { PublishedSheet } from '@/components/cards/PublishedSheet';
import { lookOf, type Look, type MainAction, type OwnPart } from '@/lib/look';
import { teamLookFrom, teamLookOf, withTeamLook, type TeamLock } from '@vertex/shared';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { MeetingHours } from '@/components/cards/MeetingHours';
import { logoColors } from '@/lib/logo';
import { PresenceBadge, useCardPresence } from '@/components/cards/Presence';
import { Icon } from '@/components/Icon';
import { MoveCard } from '@/components/cards/MoveCard';
import { useMediaQuery } from '@/lib/useIsPhone';
import { useBackStep } from '@/lib/useBackStep';
import { contactAfter, sameNumber } from '@/lib/contact-sync';
import { withCover } from '@/lib/covers';
import type { StagePart } from '@/components/studio/CardStage';
import { EditorFrame, type EditorPage } from '@/components/studio/EditorFrame';
import { BrandPane, type EditorOrg } from '@/components/studio/BrandPane';
import { ColorsAndFont, Details, LOOK_GROUPS, ReadyDesigns, type LookDetail, type LookGroup, type LookPaneProps } from '@/components/studio/LookPane';
import { InfoPane } from '@/components/studio/InfoPane';
import { AppsPane } from '@/components/studio/AppsPane';
import { WorkPane, type WorkDraft } from '@/components/studio/WorkPane';
import { amountOf, bookLabel, isWorkKind, menuLabel, projectsLabel, TRADE_WORK, workOrder, type WorkKind } from '@/lib/work';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { useStudioProfile } from '@/components/preview/useStudioProfile';
import { surprise } from '@/lib/look';
import { Field, Fold } from '@/components/studio/parts';

/** The parts of the theme this editor holds: the look, and three switches beside it. */
type CardTheme = Look & { lang: 'en' | 'ar'; openInApp: boolean; brand: boolean };

/**
 * The single canonical shape persisted for a card's identity + theme. Both the
 * auto-save effect and the manual save build the request body from this helper,
 * so there is exactly one serialization of "what the editor holds".
 */
function identityPayload(
  slug: string,
  templateId: string,
  vcard: Record<string, string>,
  theme: CardTheme,
) {
  return { slug, templateId, theme, vcardData: vcard };
}

/** Where in the editor an address opens (`?tab=`): a page, a part of the form, or a group of the look. */
type Place = { page: EditorPage; part?: DataPart; group?: LookGroup; settings?: boolean };
const DATA_PARTS = ['info', 'apps', 'content'] as const;
type DataPart = (typeof DATA_PARTS)[number];
/** Older addresses still open what now holds what they showed. */
const PLACES: Record<string, Place> = {
  info: { page: 'data', part: 'info' },
  profile: { page: 'data', part: 'info' },
  apps: { page: 'data', part: 'apps' },
  links: { page: 'data', part: 'apps' },
  content: { page: 'data', part: 'content' },
  extras: { page: 'data', part: 'content' },
  sections: { page: 'data', part: 'content' },
  look: { page: 'look' },
  cover: { page: 'look' },
  card: { page: 'look' },
  design: { page: 'look' },
  templates: { page: 'look' },
  brand: { page: 'look', group: 'brand' },
  colors: { page: 'look', group: 'colors' },
  details: { page: 'look', group: 'details' },
  settings: { page: 'data', settings: true },
  profiles: { page: 'data', settings: true },
  nfc: { page: 'data', settings: true },
};
const placeOf = (tab: string | null): Place => PLACES[tab ?? ''] ?? { page: 'data' };

export default function CardBuilderStudio(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const router = useRouter();
  const id = params.id;

  // Visual Builder States
  const [justPublished, setJustPublished] = useState(false);
  // The card stands beside the form on a wide screen; on a phone or a tablet it is on the page itself.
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
  // The page open, kept in the address (?tab=) so a reload or a link comes back to it.
  // Read from the router: on the way here from another page, the window's own address is still that page's.
  const asked = useSearchParams();
  const [start] = useState(() => placeOf(asked.get('tab')));
  const [page, setPage] = useState<EditorPage>(start.page);
  const [group, setGroup] = useState<LookGroup>(start.group ?? 'ready');
  const [detail, setDetail] = useState<LookDetail | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(!!start.settings);
  // The whole card, over the page, on a phone.
  const [preview, setPreview] = useState(false);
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
  const [look, setLook] = useState<Look>(() => lookOf(null));
  // The workspace's name and logo on the card.
  const [showBrand, setShowBrand] = useState(true);
  // The workspace behind the card: its logo, and what its cards share.
  const [org, setOrg] = useState<EditorOrg | null>(null);
  const [manages, setManages] = useState(false);
  useEffect(() => {
    authFetch<EditorOrg>('/orgs/current')
      .then(setOrg)
      .catch(() => undefined);
    authFetch<Me>('/auth/me')
      .then((me) => setManages(can(me, 'workspace', 'full')))
      .catch(() => undefined);
  }, []);
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  // Teammates with this card open right now.
  const others = useCardPresence(id);
  const [openInApp, setOpenInApp] = useState(false);
  /** What the About will hold once the saves on their way land. */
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
    const th = (c.theme ?? {}) as Record<string, unknown>;
    const lookV = lookOf(th, vc);
    const brandV = th.brand !== false;
    const langV = th.lang === 'ar' ? 'ar' : 'en';
    const inAppV = th.openInApp === true;
    setCard(c);
    setSlug(c.slug);
    setTemplateId(c.templateId);
    setVcard(vc);
    setLook(lookV);
    setShowBrand(brandV);
    setLang(langV);
    setOpenInApp(inAppV);
    setSections([...(c.sections ?? [])].sort((a, b) => a.order - b.order));
    setActions([...(c.actions ?? [])].sort((a, b) => a.order - b.order));
    lastSavedRef.current = JSON.stringify(
      identityPayload(c.slug, c.templateId, vc, { ...lookV, lang: langV, openInApp: inAppV, brand: brandV }),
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
    const body = JSON.stringify(identityPayload(slug, templateId, vcard, { ...look, lang, openInApp, brand: showBrand }));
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
  }, [slug, templateId, vcard, look, lang, openInApp, showBrand, id]);

  // On the look's page, the colours of the photo, cover and logo already on the card are read
  // (a picture another site will not share is skipped).
  const avatarUrl = vcard.avatar ?? '';
  const coverUrl = vcard.coverImage ?? '';
  const orgLogo = typeof org?.branding?.logo === 'string' ? org.branding.logo : '';
  const logoUrl = look.logo ?? orgLogo;
  useEffect(() => {
    if (page !== 'look') return;
    let cancelled = false;
    void Promise.all([logoUrl, avatarUrl, coverUrl].map((src) => (src ? logoColors(src) : []))).then((all) => {
      const found = all.flatMap((c) => c.slice(0, 3));
      if (!cancelled && found.length) addColors(found);
    });
    return () => {
      cancelled = true;
    };
  }, [page, logoUrl, avatarUrl, coverUrl, addColors]);

  // The page open is said in the address, so a reload or a shared link comes back to it.
  const openedAt = settingsOpen ? 'settings' : page === 'look' ? (group === 'ready' ? 'look' : group) : '';
  const arrived = useRef(false);
  useEffect(() => {
    // An address that named a part of the form keeps it until something else is opened.
    if (!arrived.current) return void (arrived.current = true);
    const at = setTimeout(() => {
      const url = new URL(window.location.href);
      if (openedAt) url.searchParams.set('tab', openedAt);
      else url.searchParams.delete('tab');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }, 200);
    return () => clearTimeout(at);
  }, [openedAt]);

  // The phone's Back closes an app's finer choices before it leaves the card.
  useBackStep(!!composer && !wide, () => setComposer(null));

  // Opened from the getting-started guide to share the card: its ways to be shared open at once.
  const cardLoaded = !!card;
  useEffect(() => {
    if (!cardLoaded || new URLSearchParams(window.location.search).get('share') !== '1') return;
    setJustPublished(true);
  }, [cardLoaded]);
  // An address naming a part of the form, or back from connecting a calendar: straight to it.
  useEffect(() => {
    const to = openFold === 'meetings' ? 'studio-meetings' : start.part && start.part !== 'info' ? `part-${start.part}` : '';
    if (!cardLoaded || guided !== false || !to) return;
    const at = setTimeout(() => document.getElementById(to)?.scrollIntoView({ block: 'start' }), 60);
    return () => clearTimeout(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardLoaded, guided]);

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
    setLook(lookOf(th as unknown as Record<string, unknown>, vcardData));
    setLang(th.lang === 'ar' ? 'ar' : 'en');
    setOpenInApp(th.openInApp);
    setShowBrand(th.brand);
  };
  const handleUndo = () => {
    // A change still on its way to being saved is the last one: it is what goes.
    if (historyIndex >= 0 && bodyRef.current !== history[historyIndex] && restoringRef.current === null) return restoreSnapshot(historyIndex);
    if (historyIndex <= 0) return;
    restoreSnapshot(historyIndex - 1);
  };
  const handleRedo = () => {
    if (historyIndex >= history.length - 1) return;
    restoreSnapshot(historyIndex + 1);
  };

  // What the editor holds right now, for work that outlives the render it started in.
  const bodyRef = useRef('');
  bodyRef.current = JSON.stringify(identityPayload(slug, templateId, vcard, { ...look, lang, openInApp, brand: showBrand }));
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
  const saveApp = async (kind: LinkKind, config: Record<string, unknown>, action?: CardAction) => {
    const fill = contactAfter(vcard, actions, action, kind, config);
    await run(async () => {
      if (action) await authFetch(`/cards/${id}/actions/${action.id}`, { method: 'PATCH', body: JSON.stringify({ config }) });
      else await authFetch(`/cards/${id}/actions`, { method: 'POST', body: JSON.stringify({ type: kind.type, config }) });
      if (Object.keys(fill).length) await authFetch(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify({ vcardData: { ...heldVcard(), ...fill } }) });
    });
  };
  const saveLink = async ({ config }: LinkDraft) => {
    if (!composer) return;
    await saveApp(composer.kind, config, composer.action);
    setComposer(null);
  };
  /** A line of the form: its number or username made into an app, or changed in the one it holds. */
  const saveRow = (kind: LinkKind, value: string, action?: CardAction) => {
    const kept = { ...((action?.config ?? {}) as Record<string, unknown>) };
    // The value's own keys are replaced whole (a username may have become a link).
    for (const k of ['phone', 'email', 'url', 'query']) delete kept[k];
    return saveApp(kind, { ...kept, ...configFor(kind, value), isQuick: action ? isQuickAction(action) : quickByDefault(kind) }, action);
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

  /** What the open section holds as it is written, so the card shows it before it is saved. */
  const [workDraft, setWorkDraft] = useState<WorkDraft | null>(null);
  /** The section to open among them: one tapped on the card. */
  const [askedSection, setAskedSection] = useState<string | null>(null);
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  /** A section saved, or made in the place its trade gives it; its id. */
  const saveWork = async (sectionId: string | null, type: WorkKind, content: Record<string, unknown>): Promise<string> => {
    let made = sectionId ?? '';
    await run(async () => {
      if (sectionId) return authFetch(`/cards/${id}/sections/${sectionId}`, { method: 'PATCH', body: JSON.stringify({ content }) });
      made = (await authFetch<Section>(`/cards/${id}/sections`, { method: 'POST', body: JSON.stringify({ type, content }) })).id;
      const order = workOrder(look.trade);
      const now = sectionsRef.current;
      // Before the first that comes after it; at the end when none does.
      const at = now.findIndex((s) => s.type !== 'BIO' && isWorkKind(s.type) && order.indexOf(s.type) > order.indexOf(type));
      if (at < 0) return;
      const ids = now.map((s) => s.id);
      ids.splice(at, 0, made);
      await authFetch(`/cards/${id}/sections/reorder`, { method: 'PATCH', body: JSON.stringify({ ids }) });
    });
    return made;
  };
  const leaveWork = ({ id: sectionId, type, content }: WorkDraft) =>
    void authFetch(`/cards/${id}/sections${sectionId ? `/${sectionId}` : ''}`, { method: sectionId ? 'PATCH' : 'POST', body: JSON.stringify(sectionId ? { content } : { type, content }), keepalive: true }).catch(() => {});

  if (!card && !error) {
    // The studio's own outline while the card loads: beside its tools, or alone over them on a phone.
    return (
      <AppShell title={t('shell.loadingTitle')} bleed screen>
        <div role="status" aria-label={t('shell.loading')} className="mx-auto flex max-w-[620px] flex-col items-center gap-5 bg-surface px-4 pt-20 lg:mx-0 lg:max-w-none lg:flex-row-reverse lg:items-start lg:justify-between lg:p-0">
          <span className="v-skeleton block h-[280px] w-[140px] rounded-[16px] lg:mx-auto lg:mt-12 lg:h-[640px] lg:w-[320px]" />
          <div className="w-full space-y-4 lg:h-[calc(100vh-72px)] lg:w-[470px] lg:border-e lg:border-line lg:p-6">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="v-skeleton block h-[54px] w-full rounded-[15px]" />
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
    ...(wide ? [] : [{ key: 'share', label: card.isPublished ? t('phoneBar.share') : t('commandBar.publish'), icon: 'share', onSelect: share }]),
    // As visitors open it, in a page of its own.
    ...(wide ? [] : [{ key: 'view', label: t('commandBar.viewProfile'), icon: 'eye', onSelect: () => void window.open(card.isPublished ? `/c/${card.slug}` : `/preview/${id}`, '_blank', 'noopener') }]),
    { key: 'signature', label: t('signature.open'), icon: 'mail', href: `/cards/${id}/signature` },
    { key: 'backdrop', label: t('backdrop.open'), icon: 'monitor', href: `/cards/${id}/backdrop` },
    { key: 'chip', label: t('nfc.link'), icon: 'tag', href: `/tags?add=1&card=${id}` },
    { key: 'settings', label: t('settingsPart.open'), icon: 'settings', onSelect: () => openPlace({ page, settings: true }) },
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

  /** Goes to a page of the editor, and to one part or field of it. */
  const openPlace = (to: Place, focus?: string) => {
    setSettingsOpen(!!to.settings);
    setPage(to.page);
    if (to.group) setGroup(to.group);
    setPreview(false);
    if (to.page !== 'data') setComposer(null);
    const target = focus ?? (to.part && `part-${to.part}`);
    if (!target) return;
    setTimeout(() => {
      const el = document.getElementById(target);
      if (el?.matches('input, textarea')) {
        // What is folded away opens first.
        el.closest('details')?.setAttribute('open', '');
        el.focus();
      }
      el?.scrollIntoView({ block: focus && !focus.startsWith('part-') ? 'center' : 'start' });
    }, 90);
  };
  const openContent = (fold: 'payments' | 'meetings') => {
    setOpenFold(fold);
    openPlace({ page: 'data' }, `studio-${fold}`);
  };

  // What a tap on a part of the card opens.
  const editPart = (target: string) => {
    if (target.startsWith('action:')) {
      const a = actions.find((x) => x.id === target.slice(7));
      if (!a) return;
      openPlace({ page: 'data', part: 'apps' });
      // Once the whole card has closed, and with it its step in the phone's Back.
      return void setTimeout(() => openComposer(kindOf(a), a), preview ? 160 : 0);
    }
    const detailOf: Record<string, LookDetail> = { cover: 'cover', main: 'buttons' };
    if (detailOf[target]) {
      setDetail(detailOf[target]);
      return openPlace({ page: 'look', group: 'details' });
    }
    if (target === 'photo') return openPlace({ page: 'data', part: 'info' });
    if (target === 'identity') return openPlace({ page: 'data' }, 'info-fullName');
    if (target === 'details') return openPlace({ page: 'data' }, 'info-location');
    if (target === 'about') return openPlace({ page: 'data' }, 'info-about');
    if (target === 'payments') return openContent('payments');
    if (target.startsWith('section:')) {
      openPlace({ page: 'data' }, 'part-content');
      setAskedSection(target.slice(8));
    }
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
  // The card shows what is typed before it is saved: the About, and the section that is open.
  const withDraft: Section[] = !workDraft
    ? sections
    : workDraft.id
      ? sections.map((s) => (s.id === workDraft.id ? { ...s, content: workDraft.content } : s))
      : [...sections, { id: DRAFT_SECTION, type: workDraft.type, order: 9999, isVisible: true, content: workDraft.content }];
  const shownSections: Section[] =
    aboutDraft === null
      ? withDraft
      : bio
        ? withDraft.map((s) => (s.id === bio.id ? { ...s, content: { ...s.content, body: aboutDraft } } : s))
        : aboutDraft.trim()
          ? [{ id: 'about-draft', type: 'BIO', order: -1, isVisible: true, content: { body: aboutDraft } }, ...withDraft]
          : withDraft;

  // The company's part of the look: an admin edits their own card freely and sends it to the team; for anyone else it is laid over theirs here too.
  const company = !!org && org.kind !== 'PERSONAL';
  const theme: CardTheme = { ...look, lang, openInApp, brand: showBrand };
  const team = company ? teamLookOf(org.branding) : null;
  const inTeam = team ? withTeamLook<Record<string, unknown>, Record<string, unknown>>({ theme: { ...theme }, vcardData: vcard }, org!.branding) : null;
  const shown = inTeam && !manages ? inTeam : { theme: { ...theme } as Record<string, unknown>, vcardData: vcard as Record<string, unknown> };
  const locked: TeamLock[] = team && !manages ? (Object.keys(team.locks) as TeamLock[]) : [];
  /** An admin's card no longer matches what the company's cards share. */
  const apart = !!inTeam && manages && JSON.stringify([lookOf(inTeam.theme), inTeam.vcardData.coverImage || '']) !== JSON.stringify([lookOf(shown.theme), vcard.coverImage || '']);

  const shownCard = { ...card, vcardData: shown.vcardData, theme: { ...card.theme, ...shown.theme } } as CardType;
  const stage = { card: shownCard, sections: shownSections, actions, paymentLinks, part: STAGE_PART[page === 'look' ? 'look' : (composer && 'apps') || 'info'], section: page === 'data' && workDraft ? (workDraft.id ?? DRAFT_SECTION) : null, onEdit: editPart };

  const settingsPane = (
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
              <LinkChip cardId={id} onLinked={() => void load()} />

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

  const onLook = (patch: Partial<Look>, own?: OwnPart) =>
    setLook((l) => {
      const next = { ...l, ...patch, own: own && !l.own.includes(own) ? [...l.own, own] : l.own };
      // The words' light or dark follows the background, as the card will read it.
      return patch.bg !== undefined || patch.mode ? { ...next, mode: lookOf(next as unknown as Record<string, unknown>).mode } : next;
    });
  const onCover = (url: string, own = false) => {
    setVcard(withCover(vcard, url));
    setLook((l) => ({ ...l, own: own && url ? [...new Set([...l.own, 'photo' as const])] : l.own.filter((k) => k !== 'photo') }));
  };
  const onDressed = (next: Look, coverImage: string) => {
    setLook(next);
    if (coverImage !== (vcard.coverImage ?? '')) setVcard(withCover(vcard, coverImage));
  };
  const saveOrg = async (branding: Record<string, unknown>) => {
    try {
      const saved = await authFetch<EditorOrg>('/orgs/current', { method: 'PATCH', body: JSON.stringify({ branding }) });
      setOrg((o) => ({ ...(o ?? saved), ...saved }));
      window.dispatchEvent(new Event(ORG_UPDATED));
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  };
  const phoneOf = (type: 'CALL' | 'WHATSAPP') => actions.some((a) => a.isActive && a.type === type && !!a.config?.phone);
  const holds = (kind: WorkKind) => sections.some((s) => s.type === kind && s.isVisible && amountOf(kind, s.content) > 0);
  const mainReady: Record<MainAction, boolean> = {
    save: true,
    whatsapp: phoneOf('WHATSAPP'),
    call: phoneOf('CALL'),
    menu: holds('MENU'),
    booking: holds('BOOKING'),
    projects: holds('PROJECTS'),
  };
  // As the card decides it: the owner's own choice, else their trade's, and saving the number until that has something to open.
  const wantedMain = look.cta ?? (look.trade && TRADE_WORK[look.trade].main) ?? 'save';
  const main: MainAction = mainReady[wantedMain] ? wantedMain : 'save';
  const uiLang = locale === 'ar' ? 'ar' : 'en';
  const mainName = (m: MainAction) =>
    m === 'menu' ? menuLabel(look.trade, uiLang) : m === 'projects' ? projectsLabel(look.trade, uiLang) : m === 'booking' ? bookLabel(look.trade, uiLang) : t(`look.main.${m}`);

  const jump = (
    <div className="flex gap-2 px-4 py-2.5 lg:px-6">
      {DATA_PARTS.map((part) => (
        <button
          key={part}
          type="button"
          onClick={() => document.getElementById(`part-${part}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}
          data-testid={`jump-${part}`}
          className="h-11 min-w-0 flex-1 truncate rounded-[14px] bg-elevated px-2 text-md font-medium text-ink hover:bg-line"
        >
          {t(`pages.parts.${part}`)}
        </button>
      ))}
    </div>
  );
  const groups = (
    <div role="tablist" aria-label={t('pages.look')} className="flex gap-1.5 px-3 py-2.5 lg:px-6">
      {LOOK_GROUPS.map((g) => (
        <button
          key={g}
          type="button"
          role="tab"
          aria-selected={group === g}
          onClick={() => setGroup(g)}
          data-testid={`look-${g}`}
          className={`h-11 flex-auto whitespace-nowrap rounded-[14px] px-2 text-base font-medium transition-colors max-[380px]:px-1.5 max-[380px]:text-sm ${group === g ? 'bg-ink text-surface' : 'bg-elevated text-ink hover:bg-line'}`}
        >
          {t(`look.groups.${g}`)}
        </button>
      ))}
    </div>
  );
  const settingsBar = (
    <div className="flex min-h-12 items-center gap-1 px-2 lg:px-3">
      <button type="button" onClick={() => setSettingsOpen(false)} aria-label={t('settingsPart.back')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-muted hover:bg-elevated hover:text-ink">
        <Icon name="arrow" size={17} className="rotate-180 rtl:rotate-0" />
      </button>
      <h2 className="text-lg font-semibold text-ink">{t('settingsPart.title')}</h2>
    </div>
  );
  const heading = (part: DataPart, hint?: string) => (
    <div className="mb-3">
      <h2 className="text-xl font-semibold text-ink">{t(`pages.titles.${part}`)}</h2>
      {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
    </div>
  );
  const PART_BOX = 'scroll-mt-[180px] lg:scroll-mt-[124px]';

  const data = (pane: LookPaneProps) => (
    <div className="space-y-10">
      <section id="part-info" className={PART_BOX} data-testid="pane-info">
        {heading('info')}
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
      </section>
      <section id="part-apps" className={PART_BOX} data-testid="pane-apps">
        {/* An app's finer choices open in the list's place, and the list comes back as it was. */}
        <div className={composer ? 'hidden' : undefined}>
          {heading('apps', t('appsPart.formHint'))}
          <AppsPane
            actions={actions}
            onAdd={addApp}
            onAddMany={addMany}
            onSave={saveRow}
            onRemove={(a) => void removeWithUndo('actions', a.id, t('links.removed'))}
            onEdit={(a) => openComposer(kindOf(a), a)}
            onMore={(kind) => openComposer(kind)}
            onPayments={() => openContent('payments')}
          />
        </div>
        <LinkComposer
          inline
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
              // As it is now, which is what the button said: the copy picked may be older.
              const a = actions.find((x) => x.id === composer.action!.id) ?? composer.action!;
              setComposer(null);
              void run(() => authFetch(`/cards/${id}/actions/${a.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !a.isActive }) })).catch(() => {});
            })
          }
          onMove={composer?.action && placesOf(composer.action.id)}
        />
      </section>
      <section id="part-content" className={PART_BOX} data-testid="pane-content">
        {heading('content', t('contentPart.formHint'))}
        <WorkPane
          sections={extras}
          trade={look.trade}
          // Another trade starts from its own first button, not the one picked for the last.
          onTrade={(trade) => onLook({ trade, cta: null })}
          lang={lang}
          profile={pane.profile}
          onSave={saveWork}
          onLeave={leaveWork}
          onDraft={setWorkDraft}
          onShow={(s, visible) => void run(() => authFetch(`/cards/${id}/sections/${s.id}`, { method: 'PATCH', body: JSON.stringify({ isVisible: visible }) })).catch(() => {})}
          onRemove={(s) => void removeWithUndo('sections', s.id, t('sections.removed'))}
          asked={askedSection}
          onAsked={() => setAskedSection(null)}
          wide={wide}
          main={mainName(main)}
          onMain={() => {
            setDetail('buttons');
            openPlace({ page: 'look', group: 'details' });
          }}
        >
          <Fold id="studio-payments" title={t('paymentLinks:title')} hint={t('contentPart.payments')} icon="wallet" open={openFold === 'payments'} onOpen={(o) => setOpenFold((f) => (o ? 'payments' : f === 'payments' ? null : f))}>
            <PaymentLinksManager cardId={id} onChange={setPaymentLinks} compact />
          </Fold>
          <Fold id="studio-meetings" title={t('meetings.title')} hint={t('contentPart.meetings')} icon="clock" open={openFold === 'meetings'} onOpen={(o) => setOpenFold((f) => (o ? 'meetings' : f === 'meetings' ? null : f))}>
            <MeetingHours cardId={id} slug={card.slug} lang={lang} stored={(card.theme as Record<string, unknown> | null)?.availability} />
          </Fold>
        </WorkPane>
      </section>
      <button type="button" onClick={() => openPlace({ page: 'look' })} className="v-btn !h-14 w-full text-lg" data-testid="to-look">
        {t('pages.toLook')}
      </button>
    </div>
  );

  return (
    <AppShell title={title} action={headerActions} bleed mobileTitle={false} focus={!wide} screen>
      {wide && problem}
      <Editing
        card={shownCard}
        sections={shownSections}
        actions={actions}
        paymentLinks={paymentLinks}
        look={lookOf(shown.theme, shown.vcardData)}
        rest={{
          coverImage: (shown.vcardData.coverImage as string) ?? '',
          ownCover: vcard.coverOwn ?? '',
          onLook,
          onCover,
          onDressed,
          onReorder: reorderApps,
          mainReady,
          main,
          mainName,
          sections: extras,
          onMoveSection: moveSection,
          offered: photoColors,
          locked,
          lang,
          onLang: setLang,
          brand: company ? showBrand : null,
          onBrand: () => setShowBrand((v) => !v),
          open: detail,
          onOpen: setDetail,
        }}
      >
        {(pane) => (
          <EditorFrame
            wide={wide}
            page={page}
            onPage={(p) => openPlace({ page: p })}
            windowHeight={windowHeight}
            notice={problem}
            jump={jump}
            groups={groups}
            scrollKey={group}
            settings={settingsOpen ? settingsBar : undefined}
            typing={typing}
            stage={stage}
            undo={historyIndex > 0 || autoSaveStatus === 'Saving...' ? handleUndo : undefined}
            onSurprise={() => {
              const to = surprise(pane.look, pane.coverImage, !!pane.profile.brand?.mark);
              onDressed(to.look, to.coverImage);
            }}
            preview={preview}
            onPreview={setPreview}
            previewAction={
              <button type="button" onClick={share} className="v-btn !h-11 px-5 text-md" data-testid="studio-share">
                {card.isPublished ? t('phoneBar.share') : t('commandBar.publish')}
              </button>
            }
            bar={
              <>
                <Link href="/cards" aria-label={t('commandBar.backToCards')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-ink active:bg-elevated">
                  <Icon name="arrow" size={18} className="rotate-180 rtl:rotate-0" />
                </Link>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-semibold leading-tight text-ink">{cardName}</span>
                  <span className="flex items-center gap-1.5 text-sm text-muted" role="status">
                    {saveIcon(12)}
                    {statusLabel}
                  </span>
                </span>
                <button type="button" onClick={() => setPreview(true)} className="v-btn !h-11 px-4 text-md" data-testid="see-card">
                  {t('phoneBar.see')}
                </button>
                <ActionMenu label={t('commandBar.more')} items={menu} />
              </>
            }
          >
            <div
              className="[&_input]:scroll-mt-48 [&_textarea]:scroll-mt-48"
              onFocusCapture={(e) => !wide && (e.target as HTMLElement).matches('textarea, input:not([type=file]):not([type=color]):not([type=checkbox]):not([type=range])') && setTypingSoon(true)}
              onBlurCapture={() => setTypingSoon(false)}
            >
              {settingsOpen ? (
                settingsPane
              ) : page === 'data' ? (
                data(pane)
              ) : (
                <>
                  {apart && (
                    <div className="mb-6 rounded-[18px] bg-elevated p-4" data-testid="team-apart">
                      <p className="text-md text-ink">{t('look.team.apart')}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => void saveOrg({ team: teamLookFrom(theme, vcard, team!.locks) }).catch(() => {})} className="v-btn !h-11">
                          {t('look.team.apply')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDressed({ ...lookOf(inTeam!.theme, inTeam!.vcardData), own: look.own }, (inTeam!.vcardData.coverImage as string) ?? '')}
                          className="v-btn v-btn-ghost !h-11"
                        >
                          {t('look.team.return')}
                        </button>
                      </div>
                    </div>
                  )}
                  {group === 'ready' && <ReadyDesigns {...pane} />}
                  {group === 'brand' && <BrandPane {...pane} org={org} canManage={manages} onOrg={saveOrg} cardId={id} theme={{ ...theme }} vcard={vcard} />}
                  {group === 'colors' && <ColorsAndFont {...pane} />}
                  {group === 'details' && <Details {...pane} />}
                  {!wide && (
                    <button type="button" onClick={share} className="v-btn mt-10 !h-14 w-full text-lg" data-testid="look-share">
                      {card.isPublished ? t('phoneBar.share') : t('commandBar.publish')}
                    </button>
                  )}
                </>
              )}
            </div>
          </EditorFrame>
        )}
      </Editing>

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

      <PublishedSheet open={justPublished} onClose={() => setJustPublished(false)} id={id} slug={card.slug} name={cardName} />
    </AppShell>
  );
}

/** The section being written for the first time, before it has an id of its own. */
const DRAFT_SECTION = 'draft';

/** What the card beside the form shows: its top, or its apps while one is being changed. */
const STAGE_PART: Record<'look' | 'info' | 'apps', StagePart> = { look: 'cover', info: 'identity', apps: 'apps' };

/** The card as the look's pages draw it: made once here, for all their small pictures. */
function Editing({
  card,
  sections,
  actions,
  paymentLinks,
  look,
  rest,
  children,
}: {
  card: CardType;
  sections: Section[];
  actions: CardAction[];
  paymentLinks: PaymentLinkRow[];
  look: Look;
  rest: Omit<LookPaneProps, 'profile' | 'look' | 'actions'>;
  children: (pane: LookPaneProps) => React.ReactNode;
}) {
  // The small pictures are of the card's top: its sections would only be drawn to be cut off.
  const profile = useStudioProfile({ card, sections: sections.filter((s) => s.type === 'BIO'), actions, paymentLinks, slug: card.slug });
  return children({ ...rest, profile, look, actions });
}

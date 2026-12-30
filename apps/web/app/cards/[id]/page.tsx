'use client';

import { useCallback, useEffect, useRef, useState, useMemo, use } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useConnection } from '@/lib/outbox';
import { offerUndo } from '@/lib/undo';
import { problemOf, useChecks } from '@/lib/validate';
import { authFetch, getToken, peek, remember, type Card as CardType, type Me, type Section, type CardAction, type NfcTag } from '@/lib/client';
import { can } from '@/lib/permissions';
import { ORG_UPDATED } from '@/components/OrgMark';

import { CardProfiles } from '@/components/CardProfiles';
import PaymentLinksManager, { type PaymentLinkRow } from '@/components/cards/PaymentLinksManager';
import { LinkComposer, type LinkDraft } from '@/components/cards/LinkComposer';
import { configFor, kindOf, quickByDefault, shortName, valueProblem, type Found, type LinkKind } from '@/lib/link-kinds';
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
import { useBackSteps } from '@/lib/useBackStep';
import { contactAfter, sameNumber } from '@/lib/contact-sync';
import { withCover } from '@/lib/covers';
import { CardStage, type StagePart } from '@/components/studio/CardStage';
import { EditorFrame } from '@/components/studio/EditorFrame';
import { AskToSave } from '@/components/studio/AskToSave';
import { isHeld, placeOf, StepList, tabOf, type Page, type Step } from '@/components/studio/steps';
import { BrandPane, type EditorOrg } from '@/components/studio/BrandPane';
import { ColorsAndFont, Detail, LookStart, ReadyDesigns, type LookPaneProps, type LookStep } from '@/components/studio/LookPane';
import { AboutPane, InfoPane } from '@/components/studio/InfoPane';
import { AccountsPane, PickPane } from '@/components/studio/AppsPane';
import { useSectionSays, WORK_ICONS, WorkList, WorkPage, type WorkDraft, type WorkHandle } from '@/components/studio/WorkPane';
import { amountOf, bookLabel, isWorkKind, menuLabel, projectsLabel, TRADE_WORK, workName, workOrder, type WorkKind } from '@/lib/work';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { useStudioProfile } from '@/components/preview/useStudioProfile';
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

/** The two sections most cards have, offered on the list itself; the others are a press further. */
const FIRST_WORK: WorkKind[] = ['MENU', 'PORTFOLIO'];

/** Two bodies that say the same: a field typed in and emptied again is not a change. */
const sameBody = (a: string, b: string) => {
  const plain = (x: string) => JSON.stringify(JSON.parse(x, (_, v: unknown) => (v === '' || v === null ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([k], [l]) => (k < l ? -1 : 1))) : v)));
  return a === b || plain(a) === plain(b);
};

export default function CardBuilderStudio(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const router = useRouter();
  const id = params.id;

  // Visual Builder States
  const [justPublished, setJustPublished] = useState(false);
  // The card stands beside the steps on a wide screen; on a phone or a tablet it is a press away.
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
  // The pages open over the list of steps, the last on top. Said in the address (?tab=), so a reload or a link comes back to it.
  // Read from the router: on the way here from another page, the window's own address is still that page's.
  const asked = useSearchParams();
  // Back from connecting a calendar: to the meeting times it is for.
  const [pages, setPages] = useState<Page[]>(() => (asked.get('connected') !== null ? [{ on: 'meetings' }] : placeOf(asked.get('tab'))));
  const page = pages[pages.length - 1] ?? null;
  /** What the steps that wait for "Save" started from; none while there is no such step open. */
  const [start, setStart] = useState<{ body: string } | null>(null);
  const holdRef = useRef(isHeld(pages));
  /** A step being left with something not saved: where to, once that is settled. */
  const [leaving, setLeaving] = useState<{ to: Page[]; focus?: string } | null>(null);
  const [keeping, setKeeping] = useState(false);
  /** The section open, asked to save or to let go. */
  const work = useRef<WorkHandle | null>(null);
  /** A word that something was done, for a moment. */
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (!said) return;
    const at = setTimeout(() => setSaid(''), 1900);
    return () => clearTimeout(at);
  }, [said]);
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
      if (holdRef.current) setStart({ body: lastSavedRef.current });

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
      if (holdRef.current) setStart({ body: lastSavedRef.current });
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
    /** One more step to go back through, unless it is itself one being gone back to. */
    const step = () => (restoringRef.current === body ? (restoringRef.current = null) : pushHistory(body));
    if (body === lastSavedRef.current) {
      // Nothing to save: back to what the card already holds (e.g. the link put right again).
      pendingRef.current = null;
      if (holdRef.current) step();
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
    if (holdRef.current) {
      // Waits for "Save"; it can still be gone back through, and goes out if the page is closed.
      const at = setTimeout(step, 400);
      return () => clearTimeout(at);
    }
    setAutoSaveStatus('Saving...');
    const handle = setTimeout(async () => {
      try {
        const updated = await authFetch<CardType>(`/cards/${id}`, { method: 'PATCH', body });
        lastSavedRef.current = body;
        if (pendingRef.current === body) pendingRef.current = null;
        step();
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
  const dressing = page?.on === 'look' || page?.on === 'dress';
  useEffect(() => {
    if (!dressing) return;
    let cancelled = false;
    void Promise.all([logoUrl, avatarUrl, coverUrl].map((src) => (src ? logoColors(src) : []))).then((all) => {
      const found = all.flatMap((c) => c.slice(0, 3));
      if (!cancelled && found.length) addColors(found);
    });
    return () => {
      cancelled = true;
    };
  }, [dressing, logoUrl, avatarUrl, coverUrl, addColors]);

  // The page open is said in the address, so a reload or a shared link comes back to it.
  const openedAt = tabOf(pages);
  const arrived = useRef(false);
  useEffect(() => {
    // An older address keeps its own word until something else is opened.
    if (!arrived.current) return void (arrived.current = true);
    const at = setTimeout(() => {
      const url = new URL(window.location.href);
      if (openedAt) url.searchParams.set('tab', openedAt);
      else url.searchParams.delete('tab');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }, 200);
    return () => clearTimeout(at);
  }, [openedAt]);

  const stepBack = useRef<() => void>(() => undefined);
  useBackSteps(pages.length > 0 || preview, () => stepBack.current());
  const sectionSays = useSectionSays();
  // Without a connection a save waits on this device (lib/outbox.ts), and the line at the top says so: nobody is kept on the step for it.
  const waiting = useConnection().pending > 0;
  const saveTurn = useRef(0);
  const onHeld = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!keeping || !waiting || !onHeld.current) return;
    saveTurn.current++;
    setKeeping(false);
    onHeld.current();
    onHeld.current = null;
  }, [keeping, waiting]);

  // Opened from the getting-started guide to share the card: its ways to be shared open at once.
  const cardLoaded = !!card;
  useEffect(() => {
    if (!cardLoaded || new URLSearchParams(window.location.search).get('share') !== '1') return;
    setJustPublished(true);
  }, [cardLoaded]);
  // Undo / Redo Actions — both restore a full snapshot through applyCard, the
  // single entry point for turning a card object into editor state.
  /** What the editor holds is put back to an earlier body, as edits: it is then saved like any other. */
  const putBack = (body: string) => {
    const { slug: sl, templateId: tpl, theme: th, vcardData } = JSON.parse(body) as ReturnType<typeof identityPayload>;
    restoringRef.current = body;
    suppressSaveRef.current = false;
    setSlug(sl);
    setTemplateId(tpl);
    setVcard(vcardData);
    setLook(lookOf(th as unknown as Record<string, unknown>, vcardData));
    setLang(th.lang === 'ar' ? 'ar' : 'en');
    setOpenInApp(th.openInApp);
    setShowBrand(th.brand);
  };
  const restoreSnapshot = (index: number) => {
    const step = history[index];
    if (!step) return;
    setHistoryIndex(index);
    historyIndexRef.current = index;
    putBack(step);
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

  /** What waited for "Save", saved now, after whatever is already on its way. */
  const persist = () => {
    const turn = queueRef.current.then(async () => {
      if (bodyRef.current === lastSavedRef.current) return;
      const body = bodyRef.current;
      setError('');
      setAutoSaveStatus('Saving...');
      try {
        const updated = await authFetch<CardType>(`/cards/${id}`, { method: 'PATCH', body });
        lastSavedRef.current = body;
        if (pendingRef.current === body) pendingRef.current = null;
        pushHistory(body);
        setCard((prev) => (prev ? { ...prev, ...updated } : updated));
        setAutoSaveStatus('Saved');
      } catch (e) {
        setError((e as Error).message);
        setAutoSaveStatus('Offline');
        throw e;
      }
    });
    queueRef.current = turn.catch(() => undefined);
    return turn;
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
  /** The app's page, saved: back among the others, with it there. */
  const saveLink = async (of: Extract<Page, { on: 'app' }>, { config }: LinkDraft) => {
    await saveApp(of.kind, config, of.action);
    settle([{ on: 'apps' }]);
    setSaid(t(of.action ? 'steps.saved' : 'steps.added'));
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
      void addMany([{ kind, value: known.trim() }])
        .then(() => (settle([{ on: 'apps' }]), setSaid(t('steps.added'))))
        .catch(() => {});
      return;
    }
    go([...pages, { on: 'app', kind, initial: initial ?? known ?? undefined }]);
  };

  /** The number or email changed in the details: the apps that carried the old one carry the new. */
  const followContact = async (key: 'phone' | 'email', from: string, to: string) => {
    if (problemOf(to, { kind: 'email' }) && key === 'email') return;
    if (key === 'phone' && (to.replace(/\D/g, '').length < 7 || !/^[+\d\s().-]+$/.test(to))) return;
    const held = actions.filter((a) => {
      const v = typeof a.config?.[key] === 'string' ? (a.config[key] as string) : '';
      return key === 'phone' ? (a.type === 'CALL' || a.type === 'WHATSAPP') && sameNumber(v, from) : a.type === 'EMAIL' && v.trim().toLowerCase() === from.toLowerCase();
    });
    if (!held.length) return;
    await run(() => Promise.all(held.map((a) => authFetch(`/cards/${id}/actions/${a.id}`, { method: 'PATCH', body: JSON.stringify({ config: { ...a.config, [key]: to } }) }))));
  };

  /** What the open section holds as it is written, so the card shows it before it is saved. */
  const [workDraft, setWorkDraft] = useState<WorkDraft | null>(null);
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
  const statusLabel = () =>
    unsaved ? t('steps.unsaved') : autoSaveStatus === 'Saved' ? t('status.saved') : saving ? t('status.saving') : t('status.offline');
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
    { key: 'settings', label: t('settingsPart.open'), icon: 'settings', onSelect: () => go([{ on: 'settings' }]) },
    ...(card.isPublished ? [{ key: 'unpublish', label: t('commandBar.unpublish'), icon: 'eye-off', onSelect: () => void togglePublish() }] : []),
    { key: 'delete', label: t('settings.deleteCard'), icon: 'trash', onSelect: () => setShowDeleteConfirm(true), danger: true, separated: true },
  ];

  const headerActions = () => (
    <div className="flex items-center gap-1.5">
      <span role="status" title={statusLabel()} className="me-1 flex items-center gap-1.5 text-xs text-faint">
        {!unsaved && saveIcon(13)}
        <span className="sr-only sm:not-sr-only">{statusLabel()}</span>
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

  // What a tap on a part of the card opens.
  const editPart = (target: string) => {
    const [part, of] = target.split(/:(.*)/s);
    if (part === 'action') {
      const a = actions.find((x) => x.id === of);
      if (a) go([{ on: 'apps' }, { on: 'app', kind: kindOf(a), action: a }]);
    } else if (part === 'section') {
      const s = sections.find((x) => x.id === of);
      if (s && isWorkKind(s.type)) go([{ on: 'section', kind: s.type, row: sections.find((x) => x.type === s.type) === s ? s.type : s.id }]);
    } else if (part === 'cover') go([{ on: 'look' }, { on: 'dress', what: 'cover' }]);
    else if (part === 'main') go([{ on: 'look' }, { on: 'dress', what: 'buttons' }]);
    else if (part === 'photo') go([{ on: 'info' }]);
    else if (part === 'identity') go([{ on: 'info' }], 'info-fullName');
    else if (part === 'details') go([{ on: 'info' }], 'info-location');
    else if (part === 'about') go([{ on: 'about' }], 'info-about');
    else if (part === 'payments') go([{ on: 'payments' }]);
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
    if (text === storedAbout.trim()) return setAboutDraft(null);
    // A failure is said in the banner, and the text stays in the field to try again.
    if (bio) await patchSection(bio, 'body', text);
    else if (text) await run(() => authFetch(`/cards/${id}/sections`, { method: 'POST', body: JSON.stringify({ type: 'BIO', content: { body: text } }) }));
    setAboutDraft(null);
  };

  // ---------------------------------------------------------------- going about

  /** Something in the open step is not on the card yet. */
  const dirty = !!start && (!sameBody(start.body, bodyRef.current) || (aboutDraft !== null && aboutDraft.trim() !== storedAbout.trim()));
  const openSection = page?.on === 'section' ? page : null;
  const sectionOf = (x: { row: string; kind: WorkKind }) => sections.find((s) => (x.row === x.kind ? s.type === x.kind : s.id === x.row));
  const unsaved = dirty || (!!openSection && !!workDraft && JSON.stringify(workDraft.content) !== JSON.stringify(sectionOf(openSection)?.content ?? {}));

  /** There, with nothing left to ask about. */
  const settle = (to: Page[], focus?: string) => {
    // A link that cannot be used is not left waiting: nothing else on the card would save.
    if (page?.on === 'settings' && card && problemOf(slug, { required: true, min: 3 })) setSlug(card.slug);
    if (!isHeld(to)) {
      holdRef.current = false;
      setStart(null);
    } else if (!holdRef.current) {
      holdRef.current = true;
      setStart({ body: bodyRef.current });
    }
    setLeaving(null);
    setPreview(false);
    setPages(to);
    if (!focus) return;
    setTimeout(() => {
      const el = document.getElementById(focus);
      // What is folded away opens first.
      el?.closest('details')?.setAttribute('open', '');
      el?.focus();
      el?.scrollIntoView({ block: 'center' });
    }, 90);
  };
  /** To another page of the editor; what is not saved is asked about first. */
  function go(to: Page[], focus?: string) {
    const left = isHeld(pages) && !isHeld(to) && dirty;
    const closed = openSection && !to.some((x) => x.on === 'section' && x.row === openSection.row) && work.current?.dirty();
    if (left || closed) return setLeaving({ to, focus });
    settle(to, focus);
  }
  const back = () => go(pages.slice(0, -1));
  // Back closes one page at a time before it leaves the card.
  stepBack.current = () => (preview ? setPreview(false) : leaving ? setLeaving(null) : back());

  /** What the open step holds goes to the card; false when it was refused, and is still here to try again. */
  const keep = async (): Promise<boolean> => {
    setKeeping(true);
    try {
      if (openSection) return (await work.current?.save()) ?? true;
      const was = start && (JSON.parse(start.body) as ReturnType<typeof identityPayload>).vcardData;
      await saveAbout();
      await persist();
      // The apps that carried the old number or email carry the new.
      for (const key of ['phone', 'email'] as const) {
        const [from, to] = [(was?.[key] ?? '').trim(), (vcard[key] ?? '').trim()];
        if (from && to && from !== to) await followContact(key, from, to);
      }
      return true;
    } catch {
      return false;
    } finally {
      setKeeping(false);
    }
  };
  const saveStep = async (to: Page[], focus?: string) => {
    const mine = ++saveTurn.current;
    onHeld.current = () => settle(to, focus);
    const kept = await keep();
    // Gone on already, with the change waiting for a connection.
    if (mine !== saveTurn.current) return;
    onHeld.current = null;
    if (!kept) return void setLeaving(null);
    settle(to, focus);
    setSaid(t('steps.saved'));
  };
  const letGo = () => {
    if (!leaving) return;
    if (openSection) work.current?.drop();
    else if (start) {
      setAboutDraft(null);
      // To where it was before any of it, in what can be gone back through as well.
      const at = history.lastIndexOf(start.body);
      if (at >= 0) {
        setHistoryIndex(at);
        historyIndexRef.current = at;
      }
      if (bodyRef.current !== start.body) putBack(start.body);
    }
    settle(leaving.to, leaving.focus);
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
  const partOf = (): { part: StagePart; app?: string | null; section?: string | null; lit?: boolean } => {
    switch (page?.on) {
      case 'info':
        return { part: 'identity', lit: true };
      case 'about':
        return { part: 'about', lit: true };
      case 'apps':
      case 'pick':
        return { part: 'apps', lit: actions.some((a) => a.isActive) };
      case 'app':
        return { part: 'apps', app: page.action?.id ?? null, lit: !!page.action?.isActive };
      case 'payments':
        return { part: 'payments', lit: true };
      case 'section':
        return { part: 'content', section: workDraft ? (workDraft.id ?? DRAFT_SECTION) : null, lit: !!workDraft };
      case 'dress':
        return page.what === 'name' ? { part: 'identity' } : page.what === 'apps' ? { part: 'apps' } : page.what === 'sections' ? { part: 'content' } : page.what === 'buttons' ? { part: 'main' } : { part: 'cover' };
      default:
        return { part: 'cover' };
    }
  };
  const stage = { card: shownCard, sections: shownSections, actions, paymentLinks, ...partOf(), onEdit: editPart };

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

  // ---------------------------------------------------------------- the steps, and how far along they are

  const comma = locale === 'ar' ? '، ' : ', ';
  const [fullName, jobTitle] = [(vcard.fullName ?? '').trim(), (vcard.title ?? '').trim()];
  const ways = actions.filter((a) => a.isActive);
  const dressed = !!vcard.coverImage || look.own.length > 0 || look.layout !== 'classic' || look.accent.toLowerCase() !== '#2563eb';
  const amountHeld = (kind: WorkKind) => extras.filter((s) => s.type === kind && s.isVisible).reduce((n, s) => n + amountOf(kind, s.content), 0);
  const more = [...new Set(extras.filter((s) => isWorkKind(s.type) && !FIRST_WORK.includes(s.type) && amountHeld(s.type) > 0).map((s) => s.type as WorkKind))];
  const pays = paymentLinks.filter((l) => l.isActive !== false).length;
  const times = (card.theme as { availability?: { enabled?: boolean; days?: number[] } | null } | null)?.availability;
  const meets = !!times?.days?.length && times.enabled !== false;
  const basic: Step[] = [
    { key: 'info', title: t('steps.names.info'), done: !!(fullName && jobTitle), now: jobTitle ? [fullName, jobTitle].filter(Boolean).join(' · ') : t('steps.empty.info'), onOpen: () => go([{ on: 'info' }]) },
    // With none yet there is nothing to look at among them: straight to picking the first.
    { key: 'apps', title: t('steps.names.apps'), done: ways.length > 0, now: ways.length ? [...new Set(ways.map((a) => shortName(kindOf(a), uiLang)))].join(comma) : t('steps.empty.apps'), onOpen: () => go(actions.length ? [{ on: 'apps' }] : [{ on: 'apps' }, { on: 'pick' }]) },
    { key: 'about', title: t('steps.names.about'), done: !!storedAbout.trim(), now: storedAbout.trim().replace(/\s+/g, ' ') || t('steps.empty.about'), onOpen: () => go([{ on: 'about' }]) },
    { key: 'look', title: t('steps.names.look'), done: dressed, now: dressed ? t(`look.layouts.${look.layout}`) : t('steps.empty.look'), onOpen: () => go([{ on: 'look' }]) },
  ];
  const extra: Step[] = [
    ...FIRST_WORK.map((kind): Step => ({ key: kind, icon: WORK_ICONS[kind], title: workName(kind, look.trade, uiLang), done: amountHeld(kind) > 0, now: sectionSays(kind, sectionOf({ row: kind, kind })), onOpen: () => go([{ on: 'section', row: kind, kind }]) })),
    { key: 'payments', icon: 'wallet', title: t('steps.names.payments'), done: pays > 0, now: pays ? t('steps.onCard', { n: pays }) : t('steps.empty.payments'), onOpen: () => go([{ on: 'payments' }]) },
    { key: 'meetings', icon: 'clock', title: t('steps.names.meetings'), done: meets, now: t(meets ? 'steps.meetingsOn' : 'steps.empty.meetings'), onOpen: () => go([{ on: 'meetings' }]) },
    { key: 'more', icon: 'list', title: t('steps.names.more'), done: more.length > 0, now: more.length ? more.map((kind) => workName(kind, look.trade, uiLang)).join(comma) : t('steps.empty.more'), onOpen: () => go([{ on: 'work' }]) },
  ];

  // ---------------------------------------------------------------- the pages

  const titleOf = (x: Page) =>
    x.on === 'settings' ? t('settingsPart.title') : x.on === 'pick' ? t('steps.pick') : x.on === 'app' ? (locale === 'ar' ? x.kind.arLabel : x.kind.label) : x.on === 'dress' ? t(`steps.looks.${x.what}`) : x.on === 'section' ? workName(x.kind, look.trade, uiLang) : x.on === 'work' ? t('steps.names.more') : t(`steps.names.${x.on}`);
  const dress = (what: LookStep) => go([...pages, { on: 'dress', what }]);
  const inPage = (x: Page, pane: LookPaneProps) => {
    switch (x.on) {
      case 'info':
        return <InfoPane vcard={vcard} onChange={setVcard} onColors={addColors} say={say} bind={checks.bind} lang={lang} />;
      case 'about':
        return <AboutPane about={about} onAbout={setAboutDraft} />;
      case 'apps':
        return <AccountsPane actions={actions} onEdit={(a) => go([...pages, { on: 'app', kind: kindOf(a), action: a }])} onPick={() => go([...pages, { on: 'pick' }])} />;
      case 'pick':
        return (
          <PickPane
            actions={actions}
            onAdd={addApp}
            onAddMany={async (items) => {
              await addMany(items);
              settle([{ on: 'apps' }]);
              setSaid(t('steps.added'));
            }}
            onPayments={() => go([{ on: 'payments' }])}
          />
        );
      case 'app': {
        // As it is now: it may have been hidden or changed since it was picked.
        const now = x.action && (actions.find((a) => a.id === x.action!.id) ?? x.action);
        return (
          <LinkComposer
            inline
            kind={x.kind}
            action={now}
            initial={x.initial}
            onClose={back}
            onSubmit={(draft) => saveLink({ ...x, action: now }, draft)}
            onDelete={now && (() => (settle([{ on: 'apps' }]), void removeWithUndo('actions', now.id, t('links.removed'))))}
            onHide={now && (() => (settle([{ on: 'apps' }]), void run(() => authFetch(`/cards/${id}/actions/${now.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !now.isActive }) })).catch(() => {})))}
            onMove={now && placesOf(now.id)}
          />
        );
      }
      case 'payments':
        return <PaymentLinksManager cardId={id} onChange={setPaymentLinks} compact />;
      case 'meetings':
        return <MeetingHours cardId={id} slug={card.slug} lang={lang} stored={(card.theme as Record<string, unknown> | null)?.availability} onSaved={(availability) => setCard((c) => c && { ...c, theme: { ...(c.theme as Record<string, unknown>), availability } as CardType['theme'] })} />;
      case 'work':
        return (
          <WorkList
            sections={extras}
            trade={look.trade}
            // Another trade starts from its own first button, not the one picked for the last.
            onTrade={(trade) => onLook({ trade, cta: null })}
            onOpen={(row, kind) => go([...pages, { on: 'section', row, kind }])}
            main={mainName(main)}
            onMain={() => dress('buttons')}
          />
        );
      case 'section':
        return (
          <WorkPage
            key={x.row}
            kind={x.kind}
            section={sectionOf(x)}
            trade={look.trade}
            lang={lang}
            profile={pane.profile}
            handle={work}
            onSave={saveWork}
            onLeave={leaveWork}
            onDraft={setWorkDraft}
            onShow={(s, visible) => void run(() => authFetch(`/cards/${id}/sections/${s.id}`, { method: 'PATCH', body: JSON.stringify({ isVisible: visible }) })).catch(() => {})}
            onRemove={(s) => (settle(pages.slice(0, -1)), void removeWithUndo('sections', s.id, t('sections.removed')))}
            onAnother={(row) => settle([...pages.slice(0, -1), { on: 'section', row, kind: x.kind }])}
            wide={wide}
          />
        );
      case 'settings':
        return settingsPane;
      case 'look':
      case 'dress':
        return (
          <>
            {apart && (
              <div className="mb-6 rounded-[18px] bg-elevated p-4" data-testid="team-apart">
                <p className="text-md text-ink">{t('look.team.apart')}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void saveOrg({ team: teamLookFrom(theme, vcard, team!.locks) }).catch(() => {})} className="v-btn !h-11">
                    {t('look.team.apply')}
                  </button>
                  <button type="button" onClick={() => onDressed({ ...lookOf(inTeam!.theme, inTeam!.vcardData), own: look.own }, (inTeam!.vcardData.coverImage as string) ?? '')} className="v-btn v-btn-ghost !h-11">
                    {t('look.team.return')}
                  </button>
                </div>
              </div>
            )}
            {x.on !== 'dress' ? (
              <LookStart {...pane} onOpen={dress} />
            ) : x.what === 'ready' ? (
              <ReadyDesigns {...pane} />
            ) : x.what === 'colors' ? (
              <ColorsAndFont {...pane} />
            ) : x.what === 'brand' ? (
              <BrandPane {...pane} org={org} canManage={manages} onOrg={saveOrg} cardId={id} theme={{ ...theme }} vcard={vcard} />
            ) : (
              <Detail {...pane} what={x.what} />
            )}
          </>
        );
    }
  };

  /** What stands at the foot: the step saved, or left when there is nothing to save on it. */
  const footOf = () => {
    const button = (label: string, onClick: () => void, testId: string) => (
      <button type="button" onClick={onClick} disabled={keeping} className="v-btn !h-[52px] w-full text-lg" data-testid={testId}>
        {keeping && <Icon name="loader" size={17} className="animate-spin" />}
        {label}
      </button>
    );
    if (!page) return wide ? undefined : button(t(card.isPublished ? 'steps.share' : 'steps.publish'), share, 'editor-share');
    const waits = page.on === 'info' || page.on === 'about' || page.on === 'look' || page.on === 'section' || (page.on === 'dress' && !pages.some((x) => x.on === 'look'));
    if (waits) return button(t('steps.save'), () => void saveStep(pages.slice(0, -1)), 'step-save');
    if (page.on === 'dress' || page.on === 'payments' || page.on === 'meetings' || (page.on === 'apps' && actions.length > 0)) return button(t('steps.done'), back, 'step-done');
    return undefined;
  };

  return (
    <AppShell title={title} action={headerActions()} bleed mobileTitle={false} focus={!wide} screen>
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
        }}
      >
        {(pane) => (
          <EditorFrame
            wide={wide}
            at={pages.map((x) => (x.on === 'dress' ? x.what : x.on === 'section' ? x.row : x.on === 'app' ? `${x.kind.key}${x.action?.id ?? ''}` : x.on)).join('/')}
            title={page ? titleOf(page) : undefined}
            onBack={back}
            windowHeight={windowHeight}
            notice={problem}
            foot={footOf()}
            said={said}
            dressing={dressing}
            typing={typing}
            stage={stage}
            undo={historyIndex > 0 || dirty ? handleUndo : undefined}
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
                    {statusLabel()}
                  </span>
                </span>
                <button type="button" onClick={() => setPreview(true)} className="v-btn v-btn-ghost !h-11 px-3.5 text-md" data-testid="see-card">
                  <Icon name="eye" size={17} /> {t('steps.preview')}
                </button>
                <ActionMenu label={t('commandBar.more')} items={menu} />
              </>
            }
          >
            <div
              inert={keeping}
              onFocusCapture={(e) => !wide && (e.target as HTMLElement).matches('textarea, input:not([type=file]):not([type=color]):not([type=checkbox]):not([type=range])') && setTypingSoon(true)}
              onBlurCapture={() => setTypingSoon(false)}
            >
              {page ? (
                inPage(page, pane)
              ) : (
                <StepList
                  basic={basic}
                  extra={extra}
                  picture={
                    wide ? undefined : (
                      <button type="button" onClick={() => setPreview(true)} aria-label={t('phoneBar.see')} className="shrink-0 rounded-[14px]">
                        <span inert className="block">
                          <CardStage {...stage} lit={false} part="cover" onEdit={undefined} height={138} scale={98 / 390} still bare />
                        </span>
                      </button>
                    )
                  }
                />
              )}
            </div>
          </EditorFrame>
        )}
      </Editing>

      <AskToSave open={!!leaving} busy={keeping} onSave={() => leaving && void saveStep(leaving.to, leaving.focus)} onDiscard={letGo} onStay={() => setLeaving(null)} />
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

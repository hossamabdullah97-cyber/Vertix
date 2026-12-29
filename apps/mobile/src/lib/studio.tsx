import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import i18next from 'i18next';
import { toast } from '@/components/Toast';
import { contactAfter, sameNumber } from '@/web/contact-sync';
import { withCover } from '@/web/covers';
import { configFor, isQuickAction, quickByDefault, type Found, type LinkKind } from '@/web/link-kinds';
import { isDark, lookOf, type Dressed, type Look, type MainAction, type OwnPart } from '@/web/look';
import { can } from '@/web/permissions';
import { brandOf, buildProfile, type ProfileData } from '@/web/profile';
import { profileStrings } from '@/web/profileI18n';
import { teamLookOf, withTeamLook, type TeamLock } from '@/web/shared';
import { amountOf, isWorkKind, TRADE_WORK, workOrder, type Lang, type WorkKind } from '@/web/work';
import { api, ApiError } from './api';
import type { CardAction, CardSection, FullCard } from './card-editor';
import { currentLang } from './i18n';
import { useSession } from './session';

/**
 * One card being edited: the app's own copy of the website's Studio
 * (apps/web/app/cards/[id]/page.tsx), saving the same way to the same places,
 * so a card can be started in one and finished in the other.
 */

export interface PaymentLinkRow {
  id: string;
  platform: string;
  displayName: string;
  url: string;
  description: string | null;
  order: number;
  isActive: boolean;
}
export interface EditorOrg {
  id: string;
  name: string;
  kind?: string;
  plan?: string;
  branding: Record<string, unknown> | null;
}
export type Vcard = Record<string, unknown>;
export type WorkDraft = { id: string | null; type: WorkKind; content: Record<string, unknown> };
export type SaveState = 'saved' | 'saving' | 'failed';
/** The parts of the theme this editor holds: the look, and three switches beside it. */
type CardTheme = Look & { lang: Lang; openInApp: boolean; brand: boolean };
type Body = { slug: string; templateId: string; theme: CardTheme; vcardData: Vcard };

/** The section being written for the first time, before it has an id of its own. */
const DRAFT_SECTION = 'draft';
const byOrder = <T extends { order: number }>(list: T[] | undefined) => [...(list ?? [])].sort((a, b) => a.order - b.order);
const text = (v: unknown) => (typeof v === 'string' ? v : '');

const bodyOf = (c: FullCard): Body => {
  const theme = (c.theme ?? {}) as Record<string, unknown>;
  const vcardData = (c.vcardData ?? {}) as Vcard;
  return { slug: c.slug, templateId: c.templateId, theme: { ...lookOf(theme, vcardData), lang: theme.lang === 'ar' ? 'ar' : 'en', openInApp: theme.openInApp === true, brand: theme.brand !== false }, vcardData };
};
const themeRecord = (t: CardTheme) => t as unknown as Record<string, unknown>;

/** Why an address cannot be the card's, as the server would say it. */
export const slugProblem = (slug: string): 'short' | 'long' | 'chars' | null => (slug.length < 3 ? 'short' : slug.length > 60 ? 'long' : /^[a-z0-9-]+$/.test(slug) ? null : 'chars');

function useStudioState(initial: FullCard) {
  const id = initial.id;
  const { me } = useSession();
  const [card, setCard] = useState<FullCard>(initial);
  const [body, setBody] = useState<Body>(() => bodyOf(initial));
  const [sections, setSections] = useState<CardSection[]>(() => byOrder(initial.sections));
  const [actions, setActions] = useState<CardAction[]>(() => byOrder(initial.actions));
  const [paymentLinks, setPaymentLinks] = useState<PaymentLinkRow[] | null>(null);
  const [org, setOrg] = useState<EditorOrg | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [error, setError] = useState('');
  const [aboutDraft, setAboutDraft] = useState<string | null>(null);
  const [workDraft, setWorkDraft] = useState<WorkDraft | null>(null);
  const [offered, setOffered] = useState<string[]>([]);
  const offerColors = useCallback((colors: string[]) => setOffered((had) => [...new Set([...colors, ...had])].slice(0, 6)), []);
  const manages = can(me, 'workspace', 'full');

  useEffect(() => {
    void api<EditorOrg>('/orgs/current').then(setOrg, () => undefined);
    void api<PaymentLinkRow[]>(`/cards/${id}/payment-links`).then((l) => setPaymentLinks(byOrder(l)), () => setPaymentLinks([]));
  }, [id]);

  // ---------------------------------------------------------------- saving

  // What the editor holds right now, for work that outlives the render it started in.
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const held = () => JSON.stringify(bodyRef.current);
  const [first] = useState(() => JSON.stringify(bodyOf(initial)));
  const lastSaved = useRef(first);
  /** The saved steps, to take the last change back. */
  const [history, setHistory] = useState<string[]>([first]);
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const restoring = useRef<string | null>(null);
  const push = useCallback((step: string) => {
    setHistory((list) => {
      const base = list.slice(0, atRef.current + 1);
      if (base[base.length - 1] === step) return list;
      base.push(step);
      atRef.current = base.length - 1;
      setAt(atRef.current);
      return base;
    });
  }, []);

  // One request at a time, in order, so an earlier answer never lands on a later one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  /** An address somebody else has: said under its field, and never in the way of saving the rest. */
  const [taken, setTaken] = useState<string | null>(null);
  const takenRef = useRef<string | null>(null);
  const saveBody = useCallback(async () => {
    const now = held();
    if (now === lastSaved.current || slugProblem(bodyRef.current.slug)) return;
    const { slug: address, ...rest } = bodyRef.current;
    const send = (json: object) => api<FullCard>(`/cards/${id}`, { method: 'PATCH', json });
    const updated = await (address === takenRef.current
      ? send(rest)
      : send(bodyRef.current).catch((e: unknown) => {
          if (!(e instanceof ApiError) || e.status !== 409) throw e;
          takenRef.current = address;
          setTaken(address);
          return send(rest);
        }));
    lastSaved.current = now;
    if (restoring.current === now) restoring.current = null;
    else push(now);
    setCard((c) => ({ ...c, ...updated, sections: c.sections, actions: c.actions }));
  }, [id, push]);
  const queued = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    setSaveState('saving');
    const turn = queue.current.then(async () => {
      try {
        const out = await fn();
        setSaveState(held() === lastSaved.current ? 'saved' : 'saving');
        setError('');
        return out;
      } catch (e) {
        setSaveState('failed');
        setError((e as Error).message);
        throw e;
      }
    });
    queue.current = turn.catch(() => undefined);
    return turn;
  }, []);
  const retry = useCallback(() => void queued(saveBody).catch(() => undefined), [queued, saveBody]);

  // A moment after the last change, as typing settles.
  const now = JSON.stringify(body);
  useEffect(() => {
    if (now === lastSaved.current) return setSaveState((s) => (s === 'failed' ? 'saved' : s));
    // The address field says what to fix; saving now would only be refused.
    if (slugProblem(bodyRef.current.slug)) return setSaveState('failed');
    setSaveState('saving');
    const timer = setTimeout(retry, 700);
    return () => clearTimeout(timer);
  }, [now, retry]);

  // Leaving the editor, or the app, sends what is still waiting.
  useEffect(() => {
    const leave = () => {
      if (held() !== lastSaved.current) void queue.current.then(saveBody).catch(() => undefined);
    };
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && leave());
    return () => {
      sub.remove();
      leave();
    };
  }, [saveBody]);

  /** A change to what the card is made of: what was typed goes first, then the card is read again under what was typed meanwhile. */
  const run = useCallback(
    (fn: () => Promise<unknown>): Promise<FullCard> =>
      queued(async () => {
        await saveBody();
        const base = held();
        await fn();
        const c = await api<FullCard>(`/cards/${id}`);
        const [was, mine] = [JSON.parse(base) as Body, bodyRef.current];
        const theirs = bodyOf(c);
        const typed = Object.entries(mine.vcardData).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was.vcardData[k]));
        lastSaved.current = JSON.stringify({ ...was, slug: c.slug, vcardData: theirs.vcardData });
        const next: Body = { ...mine, slug: mine.slug === was.slug ? c.slug : mine.slug, vcardData: { ...theirs.vcardData, ...Object.fromEntries(typed) } };
        bodyRef.current = next;
        setBody(next);
        if (!typed.length) push(JSON.stringify(next));
        setCard(c);
        setSections(byOrder(c.sections));
        setActions(byOrder(c.actions));
        return c;
      }),
    [id, push, queued, saveBody],
  );

  const restore = (index: number) => {
    const step = history[index];
    if (!step) return;
    atRef.current = index;
    setAt(index);
    restoring.current = step;
    setBody(JSON.parse(step) as Body);
  };
  const undo = at > 0 || now !== lastSaved.current ? () => restore(now !== history[at] && restoring.current === null ? at : at - 1) : undefined;

  const redo = now === history[at] && at < history.length - 1 ? () => restore(at + 1) : undefined;

  // ---------------------------------------------------------------- who and how it looks

  const { slug, theme, vcardData: vcard } = body;
  const look: Look = useMemo(() => lookOf(themeRecord(theme), vcard), [theme, vcard]);
  const setVcard = useCallback((patch: Vcard | ((v: Vcard) => Vcard)) => setBody((b) => ({ ...b, vcardData: typeof patch === 'function' ? patch(b.vcardData) : { ...b.vcardData, ...patch } })), []);
  const setTheme = useCallback((patch: Partial<CardTheme>) => setBody((b) => ({ ...b, theme: { ...b.theme, ...patch } })), []);
  const onLook = useCallback((patch: Partial<Look>, own?: OwnPart) => {
    setBody((b) => {
      const l = b.theme;
      const next: CardTheme = { ...l, ...patch, own: own && !l.own.includes(own) ? [...l.own, own] : l.own };
      // The words' light or dark follows the background, as the card will read it.
      if (next.bg) next.mode = isDark(next.bg) ? 'dark' : 'light';
      return { ...b, theme: next };
    });
  }, []);
  const onCover = useCallback((url: string, own = false) => {
    setBody((b) => ({ ...b, vcardData: withCover(b.vcardData, url), theme: { ...b.theme, own: own && url ? [...new Set([...b.theme.own, 'photo' as const])] : b.theme.own.filter((k) => k !== 'photo') } }));
  }, []);
  const onDressed = useCallback((to: Dressed) => {
    setBody((b) => ({ ...b, theme: { ...b.theme, ...to.look }, vcardData: to.coverImage === text(b.vcardData.coverImage) ? b.vcardData : withCover(b.vcardData, to.coverImage) }));
  }, []);

  // ---------------------------------------------------------------- about

  const bio = sections.find((s) => s.type === 'BIO') ?? null;
  const storedAbout = text(bio?.content.body);
  const about = aboutDraft ?? storedAbout;
  const saveAbout = async () => {
    if (aboutDraft === null) return;
    const v = aboutDraft.trim();
    if (v !== storedAbout.trim()) {
      try {
        if (bio) await run(() => api(`/cards/${id}/sections/${bio.id}`, { method: 'PATCH', json: { content: { ...bio.content, body: v } } }));
        else if (v) await run(() => api(`/cards/${id}/sections`, { method: 'POST', json: { type: 'BIO', content: { body: v } } }));
      } catch {
        // The banner says why; the text stays in the field to try again.
        return;
      }
    }
    setAboutDraft(null);
  };
  const aboutRef = useRef({ draft: aboutDraft, bio });
  aboutRef.current = { draft: aboutDraft, bio };
  useEffect(
    () => () => {
      const { draft, bio: b } = aboutRef.current;
      if (draft === null || draft.trim() === text(b?.content.body).trim()) return;
      void api(b ? `/cards/${id}/sections/${b.id}` : `/cards/${id}/sections`, { method: b ? 'PATCH' : 'POST', json: b ? { content: { ...b.content, body: draft.trim() } } : { type: 'BIO', content: { body: draft.trim() } } }).catch(() => undefined);
    },
    [id],
  );

  // ---------------------------------------------------------------- apps

  const say = (key: string) => i18next.t(`cardEditor:${key}`) as string;
  const removeWithUndo = (kind: 'actions' | 'sections', itemId: string, message: string) =>
    run(() => api(`/cards/${id}/${kind}/${itemId}`, { method: 'DELETE' })).then(
      () => toast(message, () => run(() => api(`/cards/${id}/${kind}/${itemId}/restore`, { method: 'POST' }))),
      () => undefined,
    );
  const fillContact = (fill: Record<string, string>) => (Object.keys(fill).length ? api(`/cards/${id}`, { method: 'PATCH', json: { vcardData: { ...bodyRef.current.vcardData, ...fill } } }) : undefined);
  const saveApp = (kind: LinkKind, config: Record<string, unknown>, action?: CardAction) => {
    const fill = contactAfter(vcard, actions, action, kind, config);
    return run(async () => {
      if (action) await api(`/cards/${id}/actions/${action.id}`, { method: 'PATCH', json: { config } });
      else await api(`/cards/${id}/actions`, { method: 'POST', json: { type: kind.type, config } });
      await fillContact(fill);
    });
  };
  const saveRow = (kind: LinkKind, value: string, action?: CardAction) => {
    const kept = { ...action?.config };
    // The value's own keys are replaced whole (a username may have become a link).
    for (const k of ['phone', 'email', 'url', 'query']) delete kept[k];
    return saveApp(kind, { ...kept, ...configFor(kind, value), isQuick: action ? isQuickAction(action) : quickByDefault(kind) }, action);
  };
  const addMany = (items: Found[]) =>
    run(async () => {
      const fill: Record<string, string> = {};
      for (const f of items) {
        await api(`/cards/${id}/actions`, { method: 'POST', json: { type: f.kind.type, config: { ...configFor(f.kind, f.value), isQuick: quickByDefault(f.kind) } } });
        if ((f.kind.type === 'CALL' || f.kind.type === 'WHATSAPP') && !text(vcard.phone).trim() && !fill.phone) fill.phone = f.value;
        if (f.kind.type === 'EMAIL' && !text(vcard.email).trim() && !fill.email) fill.email = f.value;
      }
      await fillContact(fill);
    });
  /** The number or email changed in the details: the apps that carried the old one carry the new. */
  const followContact = (key: 'phone' | 'email', from: string, to: string) => {
    const holding = actions.filter((a) => {
      const v = text(a.config[key]);
      return key === 'phone' ? (a.type === 'CALL' || a.type === 'WHATSAPP') && sameNumber(v, from) : a.type === 'EMAIL' && v.trim().toLowerCase() === from.toLowerCase();
    });
    if (holding.length) void run(() => Promise.all(holding.map((a) => api(`/cards/${id}/actions/${a.id}`, { method: 'PATCH', json: { config: { ...a.config, [key]: to } } })))).catch(() => undefined);
  };
  const reorder = (what: 'sections' | 'actions', ids: string[]) => run(() => api(`/cards/${id}/${what}/reorder`, { method: 'PATCH', json: { ids } }));
  const reorderApps = (ids: string[]) => {
    const before = actions;
    setActions(ids.flatMap((x) => before.find((a) => a.id === x) ?? []).map((a, order) => ({ ...a, order })));
    void reorder('actions', ids).catch(() => setActions(before));
  };
  const showApp = (a: CardAction, isActive: boolean) => void run(() => api(`/cards/${id}/actions/${a.id}`, { method: 'PATCH', json: { isActive } })).catch(() => undefined);

  // ---------------------------------------------------------------- work

  const extras = sections.filter((s) => s.id !== bio?.id);
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  /** A section saved, or made in the place its trade gives it; its id. */
  const saveWork = async (sectionId: string | null, type: WorkKind, content: Record<string, unknown>): Promise<string> => {
    let made = sectionId ?? '';
    await run(async () => {
      if (sectionId) return void (await api(`/cards/${id}/sections/${sectionId}`, { method: 'PATCH', json: { content } }));
      made = (await api<CardSection>(`/cards/${id}/sections`, { method: 'POST', json: { type, content } })).id;
      const order = workOrder(bodyRef.current.theme.trade);
      const list = sectionsRef.current;
      // Before the first that comes after it; at the end when none does.
      const place = list.findIndex((s) => s.type !== 'BIO' && isWorkKind(s.type) && order.indexOf(s.type) > order.indexOf(type));
      if (place < 0) return;
      const ids = list.map((s) => s.id);
      ids.splice(place, 0, made);
      await api(`/cards/${id}/sections/reorder`, { method: 'PATCH', json: { ids } });
    });
    return made;
  };
  const leaveWork = ({ id: sectionId, type, content }: WorkDraft) =>
    void api(`/cards/${id}/sections${sectionId ? `/${sectionId}` : ''}`, { method: sectionId ? 'PATCH' : 'POST', json: sectionId ? { content } : { type, content } }).catch(() => undefined);
  const showWork = (s: CardSection, isVisible: boolean) => void run(() => api(`/cards/${id}/sections/${s.id}`, { method: 'PATCH', json: { isVisible } })).catch(() => undefined);
  const moveWork = (i: number, dir: -1 | 1) => {
    const [a, b] = [extras[i], extras[i + dir]];
    if (!a || !b) return;
    const ids = sections.map((x) => x.id);
    const [x, y] = [ids.indexOf(a.id), ids.indexOf(b.id)];
    [ids[x], ids[y]] = [ids[y]!, ids[x]!];
    const before = sections;
    setSections(ids.map((k, order) => ({ ...before.find((s) => s.id === k)!, order })));
    void reorder('sections', ids).catch(() => setSections(before));
  };

  // ---------------------------------------------------------------- the card as it stands

  const company = !!org && org.kind !== 'PERSONAL';
  const team = company ? teamLookOf(org.branding) : null;
  const inTeam = useMemo(() => (team ? withTeamLook<Record<string, unknown>, Vcard>({ theme: { ...theme }, vcardData: vcard }, org!.branding) : null), [team, theme, vcard, org]);
  // An admin edits their own card freely and sends it to the team; for anyone else the company's part is laid over theirs here too.
  const shown = inTeam && !manages ? inTeam : { theme: themeRecord(theme), vcardData: vcard };
  const locked: TeamLock[] = team && !manages ? (Object.keys(team.locks) as TeamLock[]) : [];
  const apart = !!inTeam && manages && JSON.stringify([lookOf(inTeam.theme), text(inTeam.vcardData.coverImage)]) !== JSON.stringify([lookOf(shown.theme), text(vcard.coverImage)]);

  // The card shows what is typed before it is saved: the About, and the section that is open.
  const drawnSections = useMemo<CardSection[]>(() => {
    const list = !workDraft
      ? sections
      : workDraft.id
        ? sections.map((s) => (s.id === workDraft.id ? { ...s, content: workDraft.content } : s))
        : [...sections, { id: DRAFT_SECTION, type: workDraft.type, order: 9999, isVisible: true, content: workDraft.content }];
    if (aboutDraft === null) return list;
    if (bio) return list.map((s) => (s.id === bio.id ? { ...s, content: { ...s.content, body: aboutDraft } } : s));
    return aboutDraft.trim() ? [{ id: 'about-draft', type: 'BIO', order: -1, isVisible: true, content: { body: aboutDraft } }, ...list] : list;
  }, [sections, workDraft, aboutDraft, bio]);
  const live = useMemo(
    () => ({
      card: { ...card, slug, templateId: body.templateId, vcardData: shown.vcardData, theme: { ...card.theme, ...shown.theme }, sections: drawnSections, actions } as FullCard,
      paymentLinks: paymentLinks ?? undefined,
      part: workDraft ? `section:${workDraft.id ?? DRAFT_SECTION}` : null,
      asIs: true,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [card, slug, body.templateId, JSON.stringify(shown), drawnSections, actions, paymentLinks, workDraft?.id, workDraft?.type],
  );
  const profile: ProfileData = useMemo(
    () =>
      buildProfile({
        slug,
        brand: org ? brandOf(org) : null,
        theme: live.card.theme,
        vcardData: live.card.vcardData,
        sections: drawnSections.filter((s) => s.type === 'BIO'),
        actions: actions.filter((a) => a.isActive),
        paymentLinks: [],
        fallbackName: profileStrings(theme.lang).yourName,
      }),
    [slug, org, live, drawnSections, actions, theme.lang],
  );

  const phoneOf = (type: 'CALL' | 'WHATSAPP') => actions.some((a) => a.isActive && a.type === type && !!a.config.phone);
  const holds = (kind: WorkKind) => sections.some((s) => s.type === kind && s.isVisible && amountOf(kind, s.content) > 0);
  const mainReady: Record<MainAction, boolean> = { save: true, whatsapp: phoneOf('WHATSAPP'), call: phoneOf('CALL'), menu: holds('MENU'), booking: holds('BOOKING'), projects: holds('PROJECTS') };
  // As the card decides it: the owner's own choice, else their trade's, and saving the number until that has something to open.
  const wantedMain = look.cta ?? (look.trade && TRADE_WORK[look.trade].main) ?? 'save';
  const main: MainAction = mainReady[wantedMain] ? wantedMain : 'save';

  return {
    id,
    card,
    slug,
    slugTaken: slug === taken,
    setSlug: (v: string) => setBody((b) => ({ ...b, slug: v })),
    vcard,
    setVcard,
    look: useMemo(() => (inTeam && !manages ? lookOf(inTeam.theme, inTeam.vcardData) : look), [inTeam, manages, look]),
    coverImage: text(shown.vcardData.coverImage),
    ownCover: text(vcard.coverOwn),
    lang: theme.lang,
    setLang: (lang: Lang) => setTheme({ lang }),
    brand: company ? theme.brand : null,
    setBrand: (brand: boolean) => setTheme({ brand }),
    onLook,
    onCover,
    onDressed,
    offered,
    offerColors,
    undo,
    redo,
    saveState,
    error,
    clearError: () => setError(''),
    retry,
    about,
    setAbout: setAboutDraft,
    saveAbout,
    actions,
    saveApp,
    saveRow,
    addMany,
    followContact,
    removeApp: (a: CardAction) => removeWithUndo('actions', a.id, say('links.removed')),
    reorderApps,
    showApp,
    sections: extras,
    saveWork,
    leaveWork,
    showWork,
    moveWork,
    removeWork: (s: CardSection) => removeWithUndo('sections', s.id, say('sections.removed')),
    setWorkDraft,
    paymentLinks,
    setPaymentLinks: (next: PaymentLinkRow[]) => setPaymentLinks(byOrder(next)),
    setPublished: (isPublished: boolean) => run(() => api(`/cards/${id}`, { method: 'PATCH', json: { isPublished } })),
    reload: () => run(async () => undefined).catch(() => undefined),
    org,
    company,
    manages,
    saveOrg: async (branding: Record<string, unknown>) => {
      try {
        const saved = await api<EditorOrg>('/orgs/current', { method: 'PATCH', json: { branding } });
        setOrg((o) => ({ ...(o ?? saved), ...saved }));
      } catch (e) {
        setError(e instanceof ApiError ? e.message : String(e));
        throw e;
      }
    },
    /** This card's look and details as they would be stored. */
    theme: themeRecord(theme),
    team,
    inTeam,
    apart,
    locked,
    live,
    profile,
    mainReady,
    main,
    uiLang: currentLang() as Lang,
  };
}

export type Studio = ReturnType<typeof useStudioState>;
const Ctx = createContext<Studio | null>(null);

export function StudioProvider({ initial, children }: { initial: FullCard; children: ReactNode }) {
  return <Ctx.Provider value={useStudioState(initial)}>{children}</Ctx.Provider>;
}

export function useStudio(): Studio {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStudio outside StudioProvider');
  return v;
}

'use client';

import type { LeadSummary } from '@/lib/lead-lists';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { keepFirstCard, readyCard } from '@/lib/first-card';
import { authFetch, createBlankCard, getToken, PlanLimitError, type Card, type Me, type Member, type NfcTag, peek } from '@/lib/client';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatNumber, formatRelativeTime } from '@/lib/format';
import { textOn } from '@/lib/color';
import { lookOf } from '@/lib/look';
import { Icon } from '@/components/Icon';
import AppShell from '@/components/AppShell';
import { ErrorBar, FirstOne, SearchField, Segments, Tabs } from '@/components/ui/Page';
import { CardThumb } from '@/components/cards/CardThumb';
import { ActionMenu, type ActionItem } from '@/components/ui/ActionMenu';
import { offerUndo } from '@/lib/undo';
import { useShortcut } from '@/lib/shortcuts';
import { can } from '@/lib/permissions';
import { useIsPhone } from '@/lib/useIsPhone';

/** The list endpoint returns a little more than the shared Card type declares. */
type ListCard = Card & { updatedAt?: string; _count?: { variants: number } };
/** All-time event counts for one card, from /analytics/cards/:id. */
type CardStats = { VIEW: number; CLICK: number; SAVE: number; SHARE: number; NFC_SCAN: number };
type Status = 'all' | 'live' | 'draft';
type Sort = 'updated' | 'created' | 'name' | 'views';
type Layout = 'grid' | 'table';

const LAYOUT_KEY = 'vertex_cards_layout';

/**
 * The card `?new=1` is making. The page can mount twice on the way in (the
 * workspace is added to the address right after sign-up), and each mount must
 * wait on the one card rather than ask for another, which a one-card plan
 * refuses. Kept briefly, for the remount, then forgotten.
 */
let autoCard: { at: number; card: Promise<Card> } | null = null;
function autoStartCard(): Promise<Card> {
  if (!autoCard || Date.now() - autoCard.at > 15_000) autoCard = { at: Date.now(), card: createBlankCard() };
  return autoCard.card;
}
const STATS_CONCURRENCY = 4;

const nameOf = (c: Card) => ((c.vcardData?.fullName as string) || '').trim();
const roleOf = (c: Card) =>
  [(c.vcardData?.title as string) || '', (c.vcardData?.org as string) || ''].filter(Boolean).join(' · ');
const editedAt = (c: ListCard) => c.updatedAt ?? c.createdAt;

function chipsPerCard(tags: NfcTag[]) {
  const by: Record<string, number> = {};
  for (const tag of tags) if (tag.cardId && tag.status !== 'DISABLED') by[tag.cardId] = (by[tag.cardId] ?? 0) + 1;
  return by;
}

const ownersOf = (members: Member[]) => Object.fromEntries(members.map((m) => [m.user.id, m.user]));

export default function CardsPage() {
  const router = useRouter();
  const { t } = useTranslation('cards');
  const { locale } = useLocale();

  // Opened again, the page starts from the list it showed last time and refreshes behind it.
  const [cards, setCards] = useState<ListCard[] | null>(() => peek<ListCard[]>('/cards') ?? null);
  // The numbers too start from their last answers, so a card's views do not blank out on each visit.
  const [stats, setStats] = useState<Record<string, CardStats | null>>(() => {
    const known: Record<string, CardStats | null> = {};
    for (const c of peek<ListCard[]>('/cards') ?? []) {
      const s = peek<CardStats>(`/analytics/cards/${c.id}`);
      if (s) known[c.id] = s;
    }
    return known;
  });
  const [leadsByCard, setLeadsByCard] = useState<Record<string, number> | null>(() => peek<LeadSummary>('/leads/summary')?.byCard ?? null);
  const [chipsByCard, setChipsByCard] = useState<Record<string, number> | null>(() => {
    const tags = peek<NfcTag[]>('/nfc/tags');
    return tags ? chipsPerCard(tags) : null;
  });
  const [owners, setOwners] = useState<Record<string, Member['user']>>(() => ownersOf(peek<Member[]>('/orgs/members') ?? []));
  const asked = useRef(new Set<string>());
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [creating, setCreating] = useState(false);
  // Making the card `?new=1` asked for: the list is not shown on the way to it.
  const [starting, setStarting] = useState(false);

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [sort, setSort] = useState<Sort>('updated');
  const [layout, setLayout] = useState<Layout>('grid');
  const phone = useIsPhone();

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 2000);
  }

  /** Straight into the guided start: the card exists before any questions. */
  const startNewCard = async () => {
    if (creating) return;
    setCreating(true);
    setError('');
    try {
      const card = await createBlankCard();
      router.push(`/cards/${card.id}`);
    } catch (e) {
      // Usually the plan's card limit; the API says which.
      setError((e as Error).message);
      setCreating(false);
    }
  };

  useShortcut('n', t('nav:shortcuts.newCard'), () => void startNewCard());

  // `?new=1` starts a card straight away. The Home checklist links here so
  // "Create your card" creates one; `replace` means Back never makes a second.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current || !getToken()) return;
    if (new URLSearchParams(window.location.search).get('new') !== '1') return;
    autoStarted.current = true;
    setStarting(true);
    autoStartCard()
      .then((card) => router.replace(`/cards/${card.id}`))
      .catch((e) => {
        // Usually the plan's card limit: say so, rather than land on the list in silence.
        autoCard = null;
        setStarting(false);
        setError((e as Error).message);
        // A full plan: the card made before signing in stays where it was begun, and is not asked for at every sign-in.
        const waiting = e instanceof PlanLimitError ? readyCard() : null;
        if (waiting) keepFirstCard({ ...waiting, ready: false });
        router.replace('/cards');
      });
  }, [router]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_KEY);
      if (saved === 'grid' || saved === 'table') setLayout(saved);
    } catch {
      // no storage: stay on the grid
    }
  }, []);

  function chooseLayout(next: Layout) {
    setLayout(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // the choice still holds for this visit
    }
  }

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    authFetch<ListCard[]>('/cards')
      .then(setCards)
      .catch((e) => setError(e.message));

    // Counts that live elsewhere. Each is optional: a role that cannot read
    // leads or members simply does not see that column.
    authFetch<LeadSummary>('/leads/summary')
      .then((x) => setLeadsByCard(x.byCard))
      .catch(() => setLeadsByCard(null));
    authFetch<NfcTag[]>('/nfc/tags')
      .then((tags) => setChipsByCard(chipsPerCard(tags)))
      .catch(() => setChipsByCard(null));
    // Whose card each is, for those whose role shows the team.
    authFetch<Me>('/auth/me')
      .then((me) => (can(me, 'people') ? authFetch<Member[]>('/orgs/members').then((members) => setOwners(ownersOf(members))) : setOwners({})))
      .catch(() => setOwners({}));
  }, [router]);

  // Per-card numbers, a few requests at a time so a large workspace does not
  // fire a hundred at once. A failed card shows a dash, not a zero.
  useEffect(() => {
    if (!cards?.length) return;
    let cancelled = false;
    // Each card is asked once per visit; a number from last time stays up until its answer is in.
    const queue = cards.map((c) => c.id).filter((id) => !asked.current.has(id));
    const worker = async () => {
      while (!cancelled && queue.length) {
        const id = queue.shift()!;
        asked.current.add(id);
        const s = await authFetch<CardStats>(`/analytics/cards/${id}`).catch(() => null);
        // Kept even if the list changed meanwhile: the card was marked asked.
        setStats((prev) => ({ ...prev, [id]: s ?? prev[id] ?? null }));
      }
    };
    Array.from({ length: STATS_CONCURRENCY }, worker);
    return () => {
      cancelled = true;
    };
  }, [cards]);

  const counts = useMemo(
    () => ({
      all: cards?.length ?? 0,
      live: cards?.filter((c) => c.isPublished).length ?? 0,
      draft: cards?.filter((c) => !c.isPublished).length ?? 0,
    }),
    [cards],
  );

  const shown = useMemo(() => {
    if (!cards) return [];
    const q = query.trim().toLowerCase();
    return cards
      .filter((c) => (status === 'all' ? true : status === 'live' ? c.isPublished : !c.isPublished))
      .filter((c) => !q || `${nameOf(c)} ${roleOf(c)} ${c.slug}`.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sort === 'name') return (nameOf(a) || a.slug).localeCompare(nameOf(b) || b.slug, locale);
        if (sort === 'views') return (stats[b.id]?.VIEW ?? -1) - (stats[a.id]?.VIEW ?? -1);
        const key = sort === 'created' ? (c: ListCard) => c.createdAt : editedAt;
        return new Date(key(b)).getTime() - new Date(key(a)).getTime();
      });
  }, [cards, query, status, sort, stats, locale]);

  // Only worth a column when more than one person owns cards here.
  const showOwner = useMemo(() => new Set(cards?.map((c) => c.ownerId)).size > 1 && Object.keys(owners).length > 0, [cards, owners]);

  const totalViews = useMemo(
    () => (cards ?? []).reduce((sum, c) => sum + (stats[c.id]?.VIEW ?? 0), 0),
    [cards, stats],
  );
  const statsReady = !!cards && cards.every((c) => c.id in stats);

  async function copyLink(card: ListCard) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/c/${card.slug}`);
      flash(t('toasts.linkCopied'));
    } catch {
      flash(t('toasts.copyFailed'));
    }
  }

  async function setPublished(card: ListCard, isPublished: boolean) {
    setCards((prev) => prev?.map((c) => (c.id === card.id ? { ...c, isPublished } : c)) ?? prev);
    try {
      await authFetch(`/cards/${card.id}`, { method: 'PATCH', body: JSON.stringify({ isPublished }) });
      flash(isPublished ? t('toasts.published') : t('toasts.unpublished'));
    } catch (e) {
      setCards((prev) => prev?.map((c) => (c.id === card.id ? { ...c, isPublished: !isPublished } : c)) ?? prev);
      setError((e as Error).message);
    }
  }

  // Gone at once, with Undo in its place of a "Are you sure?": the API keeps
  // a deleted card long enough to bring it back where it was.
  async function remove(card: ListCard) {
    const at = cards?.findIndex((c) => c.id === card.id) ?? -1;
    setCards((prev) => prev?.filter((c) => c.id !== card.id) ?? prev);
    try {
      await authFetch(`/cards/${card.id}`, { method: 'DELETE' });
    } catch (e) {
      setCards((prev) => (prev && at >= 0 ? [...prev.slice(0, at), card, ...prev.slice(at)] : prev));
      setError((e as Error).message);
      return;
    }
    offerUndo(t('toasts.deletedNamed', { name: nameOf(card) || card.slug }), async () => {
      await authFetch(`/cards/${card.id}/restore`, { method: 'POST' });
      setCards((prev) => (prev && !prev.some((c) => c.id === card.id) ? [...prev.slice(0, Math.max(0, at)), card, ...prev.slice(Math.max(0, at))] : prev));
    });
  }

  const filtersActive = query.trim() !== '' || status !== 'all';
  const clearFilters = () => {
    setQuery('');
    setStatus('all');
  };

  const rowProps = (card: ListCard): RowProps => ({
    card,
    stats: card.id in stats ? stats[card.id] : undefined,
    leads: leadsByCard ? leadsByCard[card.id] ?? 0 : null,
    chips: chipsByCard ? chipsByCard[card.id] ?? 0 : null,
    owner: showOwner ? owners[card.ownerId] ?? null : undefined,
    onCopy: () => copyLink(card),
    onPublish: (v) => setPublished(card, v),
    onDelete: () => void remove(card),
  });

  return (
    <AppShell
      title={t('title')}
      fluid
      action={
        <button onClick={startNewCard} disabled={creating} className="v-btn">
          <Icon name={creating ? 'loader' : 'plus'} size={16} className={creating ? 'animate-spin' : undefined} />
          {t('newCard')}
        </button>
      }
    >
      {starting ? (
        <div role="status" className="flex items-center justify-center gap-2 py-24 text-md text-muted">
          <Icon name="loader" size={16} className="animate-spin text-accent" /> {t('starting')}
        </div>
      ) : (
      <>
      {cards && cards.length > 0 && (
        <p className="text-md text-muted max-md:-mt-2">
          <span className="font-semibold text-ink">{t('summary.cards', { count: counts.all })}</span>
          <span className="mx-2 text-faint" aria-hidden>
            ·
          </span>
          {t('summary.live', { count: counts.live })}
          {statsReady && (
            <>
              <span className="mx-2 text-faint" aria-hidden>
                ·
              </span>
              {t('summary.views', { count: totalViews, value: formatNumber(totalViews, locale) })}
            </>
          )}
        </p>
      )}

      {error && <ErrorBar onDismiss={() => setError('')}>{error}</ErrorBar>}

      {cards === null ? (
        <GridSkeleton />
      ) : cards.length === 0 ? (
        <FirstOne
          title={t('first.title')}
          body={t('first.body')}
          steps={(['details', 'look', 'share'] as const).map((k) => t(`first.steps.${k}`))}
          action={
            <button onClick={startNewCard} disabled={creating} className="v-btn !h-12 px-6">
              <Icon name={creating ? 'loader' : 'plus'} size={16} className={creating ? 'animate-spin' : undefined} />
              {t('newCard')}
            </button>
          }
        />
      ) : (
        <>
          <Tabs
            className="mt-2"
            label={t('filters.status')}
            tabs={(['all', 'live', 'draft'] as const).map((id) => ({ id, label: t(`filters.${id}`), count: formatNumber(counts[id], locale) }))}
            value={status}
            onChange={setStatus}
          />

          {/* Nothing to search or order among a card or two. */}
          {(cards.length > 3 || filtersActive) && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <SearchField label={t('search')} value={query} onChange={setQuery} className="flex-1 max-sm:basis-full sm:max-w-[360px]" />
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={t('sort.label')} className="v-field !w-auto !pe-9 max-sm:flex-1 md:!bg-surface">
                <option value="updated">{t('sort.updated')}</option>
                <option value="created">{t('sort.created')}</option>
                <option value="name">{t('sort.name')}</option>
                <option value="views">{t('sort.views')}</option>
              </select>
              {filtersActive && (
                <>
                  <span className="text-sm text-muted">{t('results', { count: shown.length })}</span>
                  <button onClick={clearFilters} className="min-h-11 text-base font-medium text-accent hover:underline">
                    {t('clearFilters')}
                  </button>
                </>
              )}
              {/* On a phone the cards are a list either way. */}
              <span className="ms-auto max-md:hidden [&>div]:bg-surface [&_[aria-checked=true]]:bg-elevated [&_[aria-checked=true]]:shadow-none">
                <Segments
                  label={t('layout.label')}
                  options={(['grid', 'table'] as const).map((id) => ({ id, label: t(`layout.${id}`), icon: id === 'grid' ? 'grid' : 'list' }))}
                  value={layout}
                  onChange={chooseLayout}
                />
              </span>
            </div>
          )}

          <div className="mt-4">
            {shown.length === 0 ? (
              <div className="v-card flex flex-col items-center gap-3 px-6 py-14 text-center">
                <p className="text-md text-muted">{query.trim() ? t('empty.noMatchFor', { query: query.trim() }) : t('empty.noMatch')}</p>
                <button onClick={clearFilters} className="v-btn v-btn-ghost">
                  {t('clearFilters')}
                </button>
              </div>
            ) : layout === 'grid' || phone ? (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-md:gap-0 max-md:divide-y max-md:divide-line md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {shown.map((card) => (
                  <CardTile key={card.id} {...rowProps(card)} />
                ))}
              </div>
            ) : (
              <CardsTable rows={shown.map(rowProps)} showOwner={showOwner} />
            )}
          </div>
        </>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            role="status"
            className="fixed inset-x-0 bottom-[calc(1.5rem+var(--v-dock,0px))] z-[60] mx-auto flex w-fit items-center gap-2 rounded-[14px] bg-[#17171a] px-4 py-3 text-md font-medium ring-1 ring-white/10 text-white shadow-lg"
          >
            <Icon name="check" size={14} /> {toast}
          </motion.div>
        )}
      </AnimatePresence>
      </>
      )}
    </AppShell>
  );
}

interface RowProps {
  card: ListCard;
  /** undefined while loading, null when it could not be read. */
  stats: CardStats | null | undefined;
  /** null when this role cannot read leads or chips. */
  leads: number | null;
  chips: number | null;
  /** undefined when the owner column is not shown. */
  owner?: Member['user'] | null;
  onCopy: () => void;
  onPublish: (isPublished: boolean) => void;
  onDelete: () => void;
}

/**
 * The card's cover, as its visitors first see it: the photo with the name on a
 * dark panel, or the colour with the name written on it. Recognised faster
 * than a name in a list.
 */
function CardFace({ card }: { card: ListCard }) {
  const { t } = useTranslation('cards');
  const look = lookOf(card.theme, card.vcardData);
  const photo = typeof card.vcardData?.coverImage === 'string' ? card.vcardData.coverImage : '';
  const avatar = typeof card.vcardData?.avatar === 'string' ? card.vcardData.avatar : '';
  const name = nameOf(card) || t('untitled');
  const role = roleOf(card);
  const ink = photo ? '#ffffff' : textOn(look.accent);
  return (
    // The face reads in the card's own language, whatever the dashboard's is.
    <div
      dir={card.theme?.lang === 'ar' ? 'rtl' : 'ltr'}
      className="relative flex aspect-[1.62] flex-col justify-end overflow-hidden rounded-[18px] bg-cover bg-center p-3"
      style={photo ? { backgroundColor: '#0f141c', backgroundImage: `url(${JSON.stringify(photo)})`, color: ink } : { backgroundColor: look.accent, color: ink }}
      aria-hidden
    >
      <div className={`flex items-center gap-3 ${photo ? 'rounded-[15px] bg-[#0f141c]/70 px-3.5 py-3' : 'px-2 pb-1.5'}`}>
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-semibold leading-tight ${photo ? 'text-xl' : 'text-3xl'}`}>{name}</span>
          {role && <span className="mt-0.5 block truncate text-base opacity-85">{role}</span>}
        </span>
        {avatar && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" className="h-12 w-12 shrink-0 rounded-[14px] object-cover" />
        )}
      </div>
    </div>
  );
}

function StatusBadge({ live }: { live: boolean }) {
  const { t } = useTranslation('cards');
  return live ? (
    <span className="v-badge v-badge-success shrink-0">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {t('status.live')}
    </span>
  ) : (
    <span className="v-badge v-badge-neutral shrink-0">{t('status.draft')}</span>
  );
}

/** A number that may still be loading (undefined) or be unavailable (null). */
function Num({ value }: { value: number | null | undefined }) {
  const { locale } = useLocale();
  if (value === undefined) return <span className="v-skeleton inline-block h-3.5 w-7 align-middle" />;
  if (value === null) return <span className="text-faint">—</span>;
  return <>{formatNumber(value, locale)}</>;
}

function CardTile({ card, stats, leads, chips, owner, onCopy, onPublish, onDelete }: RowProps) {
  const { t } = useTranslation('cards');
  const { locale } = useLocale();
  const metrics: { key: string; value: number | null | undefined }[] = [
    { key: 'views', value: stats === undefined ? undefined : stats?.VIEW ?? null },
    { key: 'taps', value: stats === undefined ? undefined : stats?.NFC_SCAN ?? null },
    { key: 'leads', value: leads },
  ];

  const who = owner ? owner.name || owner.email : '';
  // Whose it is when that isn't the name on it, and the chips that open it.
  const more = [...(who && who !== nameOf(card) ? [who] : []), ...(chips ? [t('chips', { count: chips })] : [])].join(' · ');
  const menu = <RowMenu card={card} onCopy={onCopy} onPublish={onPublish} onDelete={onDelete} />;
  const open = t('actions.openNamed', { name: nameOf(card) || card.slug });

  return (
    <article className="relative">
      {/* On a phone, a line: the card in small, whose it is and how it does. */}
      <div className="flex items-center gap-1 md:hidden">
        <Link href={`/cards/${card.id}`} aria-label={open} className="flex min-w-0 flex-1 items-center gap-4 py-3.5">
          <CardThumb card={card} tall />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-lg font-semibold leading-snug text-ink">{nameOf(card) || t('untitled')}</span>
              {!card.isPublished && <StatusBadge live={false} />}
            </span>
            <span className="block truncate text-md text-muted">{who && who !== nameOf(card) ? who : roleOf(card) || `/c/${card.slug}`}</span>
            <span className="mt-0.5 flex gap-3 text-sm text-muted">
              {metrics.map((m) => (
                <span key={m.key} className="whitespace-nowrap">
                  <span className="tabular font-medium text-ink">
                    <Num value={m.value} />
                  </span>{' '}
                  {t(`metrics.${m.key}`)}
                </span>
              ))}
            </span>
          </span>
        </Link>
        {menu}
      </div>

      <div className="v-card flex flex-col p-3 max-md:hidden">
        <Link href={`/cards/${card.id}`} className="block rounded-[18px] outline-none focus-visible:shadow-[var(--v-ring)]" aria-label={open}>
          <CardFace card={card} />
        </Link>
        <div className="flex items-center gap-2 px-2 pt-3">
          <StatusBadge live={card.isPublished} />
          <span className="min-w-0 flex-1 truncate text-sm text-muted">{t('edited', { when: formatRelativeTime(editedAt(card), locale, 'short') })}</span>
          {menu}
        </div>
        <dl className="mt-2.5 grid grid-cols-3 gap-1 px-2 pb-1.5">
          {metrics.map((m) => (
            <div key={m.key} className="min-w-0">
              <dd className="tabular text-2xl font-semibold leading-tight text-ink">
                <Num value={m.value} />
              </dd>
              <dt className="text-sm text-muted">{t(`metrics.${m.key}`)}</dt>
            </div>
          ))}
        </dl>
        {more && <p className="truncate px-2 pb-1.5 pt-1 text-sm text-muted">{more}</p>}
      </div>
    </article>
  );
}

function CardsTable({ rows, showOwner }: { rows: RowProps[]; showOwner: boolean }) {
  const { t } = useTranslation('cards');
  const { locale } = useLocale();
  const router = useRouter();
  return (
    <div className="v-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="v-table">
          <thead>
            <tr>
              <th>{t('table.card')}</th>
              <th>{t('table.status')}</th>
              {showOwner && <th className="hidden md:table-cell">{t('table.owner')}</th>}
              <th className="!text-end">{t('metrics.views')}</th>
              <th className="hidden !text-end sm:table-cell">{t('metrics.taps')}</th>
              <th className="hidden !text-end sm:table-cell">{t('metrics.leads')}</th>
              <th className="hidden !text-end lg:table-cell">{t('table.chips')}</th>
              <th className="hidden lg:table-cell">{t('table.edited')}</th>
              <th className="w-12">
                <span className="sr-only">{t('table.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ card, stats, leads, chips, owner, onCopy, onPublish, onDelete }) => (
              <tr
                key={card.id}
                tabIndex={0}
                onClick={() => router.push(`/cards/${card.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.target === e.currentTarget) router.push(`/cards/${card.id}`);
                }}
                className="cursor-pointer outline-none focus-visible:[&>td]:bg-elevated"
              >
                <td className="w-full max-w-0">
                  <span className="flex items-center gap-3">
                    <CardThumb card={card} />
                    <span className="min-w-0">
                      <span className="block truncate text-md font-semibold text-ink">{nameOf(card) || t('untitled')}</span>
                      <span dir="ltr" className="block truncate text-start text-sm text-muted rtl:text-right">
                        /c/{card.slug}
                      </span>
                    </span>
                  </span>
                </td>
                <td>
                  <StatusBadge live={card.isPublished} />
                </td>
                {showOwner && <td className="hidden whitespace-nowrap text-muted md:table-cell">{owner ? owner.name || owner.email : '—'}</td>}
                <td className="text-end">
                  <Num value={stats === undefined ? undefined : stats?.VIEW ?? null} />
                </td>
                <td className="hidden text-end sm:table-cell">
                  <Num value={stats === undefined ? undefined : stats?.NFC_SCAN ?? null} />
                </td>
                <td className="hidden text-end sm:table-cell">
                  <Num value={leads} />
                </td>
                <td className="hidden text-end lg:table-cell">
                  <Num value={chips} />
                </td>
                <td className="hidden whitespace-nowrap text-muted lg:table-cell">{formatRelativeTime(editedAt(card), locale, 'short')}</td>
                <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  <RowMenu card={card} onCopy={onCopy} onPublish={onPublish} onDelete={onDelete} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Everything else you can do to a card, behind one button. */
function RowMenu({
  card,
  onCopy,
  onPublish,
  onDelete,
}: {
  card: ListCard;
  onCopy: () => void;
  onPublish: (isPublished: boolean) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation('cards');
  const items: ActionItem[] = [
    { key: 'edit', label: t('actions.edit'), icon: 'settings', href: `/cards/${card.id}` },
    ...(card.isPublished ? [{ key: 'view', label: t('actions.view'), icon: 'external-link', externalHref: `/c/${card.slug}` }] : []),
    { key: 'copy', label: t('actions.copyLink'), icon: 'copy', onSelect: onCopy },
    { key: 'signature', label: t('actions.signature'), icon: 'mail', href: `/cards/${card.id}/signature` },
    { key: 'backdrop', label: t('actions.backdrop'), icon: 'monitor', href: `/cards/${card.id}/backdrop` },
    { key: 'chip', label: t('actions.linkChip'), icon: 'tag', href: `/tags?add=1&card=${card.id}` },
    {
      key: 'publish',
      label: card.isPublished ? t('actions.unpublish') : t('actions.publish'),
      icon: card.isPublished ? 'eye-off' : 'globe',
      onSelect: () => onPublish(!card.isPublished),
    },
    { key: 'delete', label: t('actions.delete'), icon: 'trash', onSelect: onDelete, danger: true, separated: true },
  ];
  return <ActionMenu label={t('actions.more')} items={items} />;
}

function GridSkeleton() {
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="v-skeleton h-[88px] rounded-[18px] md:h-[330px] md:rounded-[24px]" />
      ))}
    </div>
  );
}

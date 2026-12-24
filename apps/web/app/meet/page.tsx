'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { authFetch, getToken, type Card, type Me } from '@/lib/client';
import { whatsappHref } from '@/lib/crm';
import type { Lead } from '@/lib/crm';
import type { Occasion } from '@/lib/occasions';
import { useStoredTheme } from '@/lib/useStoredTheme';
import { keepThisPage } from '@/lib/sw';
import { CardQR } from '@/components/QRCode';
import { Icon } from '@/components/Icon';
import { Stage } from '@/components/ui/Stage';
import { AddLead } from '@/components/crm/AddLead';

type Mode = 'qr' | 'card' | 'number';

const nameOf = (c: Card) => ((c.vcardData?.fullName as string) || '').trim();
const faceOf = (c: Card) => (typeof c.vcardData?.avatar === 'string' ? c.vcardData.avatar : '');
const colorOf = (c: Card) => { const a = (c.theme as Record<string, unknown> | null)?.accent; return typeof a === 'string' ? a : undefined; };
// The phone's own date: an evening event in Cairo is still today there.
const today = () => new Date().toLocaleDateString('en-CA');

/**
 * "I've just met someone": the one screen for the moment itself, at a stand
 * or across a table. Show them your card's QR code, photograph their paper
 * card, or just take their name and number, then send them your card on
 * WhatsApp before you part. Made for a phone held in one hand.
 */
export default function MeetPage() {
  const router = useRouter();
  const { t } = useTranslation('crm');
  const theme = useStoredTheme();
  const [mode, setMode] = useState<Mode>('qr');
  const [cards, setCards] = useState<Card[] | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const [occasion, setOccasion] = useState<Occasion | null>(null);
  const [origin, setOrigin] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [sheet, setSheet] = useState(false);
  const [saved, setSaved] = useState<Lead | null>(null);
  const camera = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login?next=/meet');
      return;
    }
    setOrigin(window.location.origin);
    // The last cards shown are kept on the phone, so the QR code still shows
    // at a stand with no signal (sw.js keeps the page itself).
    const MEET_KEPT = 'vertex_meet_cards';
    Promise.all([authFetch<Me>('/auth/me'), authFetch<Card[]>('/cards')])
      .then(([me, all]) => all.filter((c) => c.ownerId === me.sub && c.isPublished))
      .then(
        (mine) => {
          try {
            localStorage.setItem(MEET_KEPT, JSON.stringify(mine.map((c) => ({ id: c.id, slug: c.slug, ownerId: c.ownerId, isPublished: true, vcardData: { fullName: c.vcardData?.fullName ?? '' } }))));
          } catch {
            /* private mode */
          }
          keepThisPage();
          return mine;
        },
        () => {
          try {
            return JSON.parse(localStorage.getItem(MEET_KEPT) || '[]') as Card[];
          } catch {
            return [];
          }
        },
      )
      .then((mine) => {
        setCards(mine);
        let last: string | null = null;
        try {
          last = localStorage.getItem('vertex_meet_card');
        } catch {
          /* private mode */
        }
        setCardId(mine.find((c) => c.id === last)?.id ?? mine[0]?.id ?? null);
      })
      .catch(() => setCards([]));
    // The workspace's occasion running today, if any (a personal account has none).
    authFetch<Occasion[]>('/orgs/occasions')
      .then((list) => setOccasion(list.find((o) => o.startsOn <= today() && today() <= o.endsOn) ?? null))
      .catch(() => {});
  }, [router]);

  const card = cards?.find((c) => c.id === cardId) ?? null;
  const url = card && origin ? `${origin}/c/${card.slug}` : '';

  // The screen stays on while someone scans it.
  useEffect(() => {
    if (mode !== 'qr' || !('wakeLock' in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    const take = () =>
      (navigator as Navigator & { wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
        .request('screen')
        .then((l) => (lock = l))
        .catch(() => {});
    void take();
    const again = () => document.visibilityState === 'visible' && void take();
    document.addEventListener('visibilitychange', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
      void lock?.release().catch(() => {});
    };
  }, [mode]);

  function chooseCard(id: string) {
    setCardId(id);
    try {
      localStorage.setItem('vertex_meet_card', id);
    } catch {
      /* private mode */
    }
  }

  const note = occasion ? t('meet.metAt', { name: occasion.name }) : undefined;
  const greeting = useMemo(() => (url ? t('meet.greeting', { url }) : ''), [url, t]);

  async function shareLink() {
    if (!url) return;
    try {
      if (navigator.share) await navigator.share({ title: card ? nameOf(card) : undefined, text: t('meet.shareText'), url });
      else await navigator.clipboard.writeText(url);
    } catch {
      /* dismissed */
    }
  }

  function pick(m: Mode) {
    setSaved(null);
    if (m === 'card') {
      // The camera opens on the tap itself; browsers allow it only then.
      camera.current?.click();
      return;
    }
    setMode(m);
    if (m === 'number') {
      setPhoto(null);
      setSheet(true);
    }
  }

  return (
    <div data-theme={theme} className="v-calm flex min-h-[100dvh] flex-col bg-canvas text-ink">
      <header className="flex h-16 shrink-0 items-center gap-1 px-3">
        <Link href="/dashboard" aria-label={t('meet.back')} className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-elevated hover:text-ink">
          <Icon name="arrow-left" size={18} className="rtl:rotate-180" />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{t('meet.title')}</h1>
        {occasion && (
          <span className="flex max-w-[45%] items-center gap-1.5 truncate rounded-full bg-emerald-500/10 px-2.5 py-1 text-base font-medium text-emerald-700 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-500" />
            <span className="truncate">{occasion.name}</span>
          </span>
        )}
      </header>

      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        // Opened by the "their card" button below, which carries the name.
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setPhoto(f);
          setSheet(true);
        }}
      />

      <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-4 pb-5 pt-1">
        {saved ? (
          <SendCard lead={saved} url={url} greeting={greeting} onDone={() => setSaved(null)} />
        ) : cards === null ? (
          <div className="v-skeleton mx-auto mt-6 aspect-square w-full max-w-[320px] rounded-[30px]" />
        ) : !card ? (
          <div className="v-card mt-10 p-6 text-center">
            <p className="text-md leading-relaxed text-muted">{t('meet.noCard')}</p>
            <Link href="/cards" className="v-btn mt-4 inline-flex">
              {t('meet.makeCard')}
            </Link>
          </div>
        ) : (
          // The card's own colour around its code, as the phone app shows it.
          <Stage color={colorOf(card)} className="flex flex-col items-center px-4 pb-6 pt-16 sm:px-8">
            <div className="flex w-full max-w-[380px] flex-col items-center rounded-[30px] bg-white px-5 pb-6 text-[#0b0f19]">
              {faceOf(card) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={faceOf(card)} alt="" className="-mt-10 h-20 w-20 rounded-full border-4 border-white object-cover" />
              )}
              <p className={`text-center text-2xl font-bold leading-snug ${faceOf(card) ? 'mt-2' : 'mt-6'}`}>{nameOf(card) || card.slug}</p>
              <div className="mt-3 w-full max-w-[292px]">
                <CardQR key={card.slug} slug={card.slug} url={`${url}?via=qr`} size={292} />
              </div>
              <p className="mt-3 text-center text-md text-[#545d6c]">{t('meet.qrHint')}</p>
            </div>
            <p dir="ltr" className="mt-4 max-w-full truncate text-md">
              {url.replace(/^https?:\/\//, '')}
            </p>
            {cards.length > 1 && (
              <select aria-label={t('meet.whichCard')} className="v-field mt-3 !w-auto !bg-white !text-[#0b0f19]" value={card.id} onChange={(e) => chooseCard(e.target.value)}>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {nameOf(c) || c.slug}
                  </option>
                ))}
              </select>
            )}
            <button type="button" onClick={shareLink} className="v-over v-over-light mt-4 !min-h-12 !px-7">
              <Icon name="send" size={17} /> {t('meet.shareLink')}
            </button>
          </Stage>
        )}
      </main>

      {/* The three ways, within the thumb's reach. */}
      <nav aria-label={t('meet.title')} className="sticky bottom-0 bg-surface shadow-[var(--v-float)]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto grid max-w-[480px] grid-cols-3 gap-2 p-3">
          {(
            [
              ['qr', 'qr', t('meet.modes.qr')],
              ['card', 'camera', t('meet.modes.card')],
              ['number', 'user-plus', t('meet.modes.number')],
            ] as const
          ).map(([m, icon, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => pick(m)}
              aria-pressed={m === 'qr' && mode === 'qr' && !saved}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-[20px] px-1 text-sm font-medium transition-colors sm:text-base ${
                m === 'qr' && mode === 'qr' && !saved ? 'bg-accent-soft text-accent' : 'bg-elevated text-ink hover:bg-line'
              }`}
            >
              <Icon name={icon} size={20} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      <AddLead
        open={sheet}
        initialFile={photo}
        note={note}
        inPerson
        quick={!photo}
        onClose={() => {
          setSheet(false);
          setMode('qr');
          setPhoto(null);
        }}
        onAdded={(lead) => setSaved(lead)}
      />
    </div>
  );
}

/** Just saved: send them your card before you part. */
function SendCard({ lead, url, greeting, onDone }: { lead: Lead; url: string; greeting: string; onDone: () => void }) {
  const { t } = useTranslation('crm');
  const wa = lead.phone && url ? whatsappHref(lead.phone, greeting) : null;
  // Taken down without a signal: it waits on this phone until it can be sent.
  const waiting = lead.id.startsWith('pending-');
  const mail = lead.email && url ? `mailto:${lead.email}?subject=${encodeURIComponent(t('meet.mailSubject'))}&body=${encodeURIComponent(greeting)}` : null;
  return (
    <div className="mt-6 flex flex-col items-center text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
        <Icon name="check" size={26} />
      </span>
      <h2 className="mt-4 text-xl font-semibold">{t('meet.saved', { name: lead.name || lead.phone || lead.email || '' })}</h2>
      <p className="mt-1.5 text-md text-muted">{wa || mail ? t('meet.sendNow') : t('meet.savedNoContact')}</p>
      {waiting && (
        <p className="mt-3 flex items-center gap-2 rounded-[14px] bg-amber-500/[0.08] px-3 py-2 text-base text-amber-800 dark:text-amber-300">
          <Icon name="wifi-off" size={16} /> {t('meet.waiting')}
        </p>
      )}
      <div className="mt-6 grid w-full gap-2">
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" className="v-btn !h-12 !bg-[#25D366] !text-white hover:!bg-[#1ebe5b]">
            <Icon name="message" size={16} /> {t('meet.sendWhatsapp')}
          </a>
        )}
        {mail && (
          <a href={mail} className="v-btn v-btn-ghost !h-12">
            <Icon name="mail" size={16} /> {t('meet.sendEmail')}
          </a>
        )}
        {!waiting && (
          <Link href={`/leads?lead=${lead.id}`} className="v-btn v-btn-ghost !h-12">
            {t('meet.openLead')}
          </Link>
        )}
        <button type="button" onClick={onDone} className="v-btn v-btn-ghost !h-12">
          {t('meet.next')}
        </button>
      </div>
    </div>
  );
}

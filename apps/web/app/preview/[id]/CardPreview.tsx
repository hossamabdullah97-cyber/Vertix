'use client';

import { use, useEffect, useMemo, useRef, useState } from 'react';
import { toApp, useFromApp } from '@/lib/app-bridge';
import { authFetch, getActiveOrgId, getToken, type Card } from '@/lib/client';
import { PublicProfile } from '@/components/profile/PublicProfile';
import type { PaymentLinkRow } from '@/components/cards/PaymentLinksManager';
import { brandOf, buildProfile, type CardBrand, type ProfileData } from '@/lib/profile';
import { profileStrings } from '@/lib/profileI18n';
import { isPaidPlan, withTeamLook, type Plan } from '@vertex/shared';

/** What the phone app's editor sends while someone edits: the card as it stands, saved or not. */
interface LiveCard {
  card: Card;
  brand?: CardBrand | null;
  /** The card's payment links as they stand in the app's editor; read from the server when absent. */
  paymentLinks?: PaymentLinkRow[];
  /** The part being worked on, to bring into view: "action:<id>", "section:<id>", "payments"… */
  part?: string | null;
  /** Words for the buttons that add to the card, each standing where what it adds will be. */
  add?: { account: string; section: string };
  /** A small window on its look: without the buttons that stay at its foot. */
  bare?: boolean;
  /** How much of the page's foot the app stands on, in the page's own pixels: the card keeps to what is left. */
  covered?: number;
  /** The app has laid the company's shared look over it already, or is showing an admin their own. */
  asIs?: boolean;
}

/** Which line of the owner's details was pressed: the one whose words these are. */
function fieldOf(el: HTMLElement, profile: ProfileData): string | undefined {
  if (el.closest('h1')) return 'fullName';
  if (el.closest('[data-edit="about"]')) return 'about';
  const lines = { title: profile.title, company: profile.company, location: profile.meta.location, greeting: profile.greeting };
  for (let at: HTMLElement | null = el; at; at = at.parentElement) {
    const said = at.textContent?.trim();
    const found = said && Object.entries(lines).find(([, v]) => v?.trim() === said);
    if (found) return found[0];
    if (at.dataset.edit) return undefined;
  }
  return undefined;
}

/**
 * A card as its visitors see it, drafts included: what the phone app shows
 * at the top of its card editor and in its Preview. Built as the Studio's
 * live preview builds it, and `preview`, so nothing is tracked or sent.
 *
 * Outside the signed-in paths on purpose: the page holds nothing itself. The
 * card comes from the API with the app's session (handed to the page before
 * it loads), and with `?live=1` from the app as it is being edited.
 */
export default function CardPreview(props: { params: Promise<{ id: string }> }) {
  const { id } = use(props.params);
  const [live, setLive] = useState(false);
  const [saved, setSaved] = useState<Card | null>(null);
  const [edits, setEdits] = useState(false);
  const sent = useFromApp<LiveCard>();
  const [paymentLinks, setPaymentLinks] = useState<PaymentLinkRow[]>([]);
  const [brand, setBrand] = useState<CardBrand | null>(null);
  const [shared, setShared] = useState<Record<string, unknown> | null>(null);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');
  // The card's language on screen, when it has two; the switch on the card sets it.
  const [viewLang, setViewLang] = useState<'en' | 'ar' | null>(null);

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    const isLive = asked.get('live') === '1';
    setLive(isLive);
    setEdits(asked.get('edit') === '1');

    if (getToken()) {
      authFetch<Card>(`/cards/${id}`)
        .then(setSaved)
        .catch((e: Error) => !isLive && setError(e.message));
      authFetch<PaymentLinkRow[]>(`/cards/${id}/payment-links`)
        .then(setPaymentLinks)
        .catch(() => {});
      if (getActiveOrgId()) {
        authFetch<{ name: string; kind?: string; plan: Plan; branding: Record<string, unknown> | null }>('/orgs/current')
          .then((o) => {
            setBrand(brandOf(o));
            // As visitors get it: what the company shares laid over the card's own look.
            setShared(o.kind === 'PERSONAL' ? null : o.branding);
            // The verified badge, as the plan earns it on the published card.
            setVerified(isPaidPlan(o.plan));
          })
          .catch(() => {});
      }
    } else if (!isLive) {
      window.location.replace(`/login?next=${encodeURIComponent(`/preview/${id}`)}`);
    }
  }, [id]);

  const card = sent?.card ?? (live ? null : saved);
  const profile = useMemo(
    () =>
      card &&
      buildProfile({
        slug: card.slug,
        brand: sent?.brand !== undefined ? sent.brand : brand,
        verified,
        ...withTeamLook({ theme: card.theme, vcardData: card.vcardData }, sent?.asIs ? null : shared),
        sections: card.sections ?? [],
        actions: (card.actions ?? []).filter((a) => a.isActive),
        paymentLinks: (sent?.paymentLinks ?? paymentLinks)
          .filter((l) => l.isActive !== false)
          .map((l, i) => ({
            id: l.id,
            platform: l.platform,
            displayName: l.displayName,
            url: l.url ?? '#',
            description: l.description ?? null,
            order: l.order ?? i,
          })),
        fallbackName: profileStrings(card.theme?.lang === 'ar' ? 'ar' : 'en').yourName,
        viewLang,
      }),
    [card, sent, brand, shared, verified, paymentLinks, viewLang],
  );

  useEffect(() => {
    if (!profile) return;
    // Once it has been painted, not only made.
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => toApp({ type: 'drawn' })));
    return () => cancelAnimationFrame(frame);
    // The first time there is a card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!profile]);

  // The part being worked on in the app comes into view.
  const box = useRef<HTMLDivElement>(null);
  const part = sent?.part ?? null;
  const covered = sent?.covered ?? 0;
  const drawn = !!profile;
  useEffect(() => {
    const scroller = box.current?.querySelector<HTMLElement>('[data-card-scroll]');
    if (!scroller || !drawn) return;
    const target = part ? scroller.querySelector<HTMLElement>(`[data-edit="${CSS.escape(part)}"]`) : null;
    const top = target ? target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 60 : 0;
    if (part) scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [part, covered, drawn]);

  if (error) return <p className="px-6 py-16 text-center text-sm text-muted">{error}</p>;
  if (!profile) return <div className="h-[100dvh]" aria-busy />;
  return (
    <div
      ref={box}
      style={covered ? { height: `calc(100dvh - ${covered}px)` } : undefined}
      className={`h-[100dvh] ${edits ? 'v-stage v-stage-hints' : sent?.bare ? 'v-stage-bare' : ''}`}
      // In the app's editor a tap on a part opens where it is changed.
      onClickCapture={
        edits
          ? (e) => {
              const el = e.target as HTMLElement;
              if (el.closest('[data-lang-switch]')) return;
              e.preventDefault();
              e.stopPropagation();
              const picked = el.closest<HTMLElement>('[data-edit]')?.dataset.edit;
              if (picked) toApp({ type: 'edit', part: picked, field: viewLang && viewLang !== (card?.theme?.lang ?? 'en') ? undefined : fieldOf(el, profile) });
            }
          : undefined
      }
    >
      <PublicProfile profile={profile} preview onLang={setViewLang} add={edits ? sent?.add : undefined} />
    </div>
  );
}

'use client';

import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PublicProfile } from '@/components/profile/PublicProfile';
import { useStudioProfile, type PreviewPaymentLink } from '@/components/preview/useStudioProfile';
import type { Card, CardAction, Section } from '@/lib/client';

/** The width a phone lays the card out at; it is drawn at that width and scaled to fit. */
const CARD_WIDTH = 390;
/** As much of the card as a phone's screen shows, where there is room for it. */
const CARD_HEIGHT = 780;

/** The part of the card a tab is about, brought into view as the tab opens. */
export type StagePart = 'cover' | 'identity' | 'apps' | 'content' | 'about' | 'payments' | 'main';
const PART_ON_CARD: Record<StagePart, string> = {
  cover: '[data-edit="cover"]',
  identity: '[data-edit="identity"]',
  apps: '[data-edit^="action:"]',
  content: '[data-edit="about"], [data-edit="payments"], [data-edit^="section:"]',
  about: '[data-edit="about"]',
  payments: '[data-edit="payments"]',
  main: '[data-edit="main"]',
};

/**
 * The live card, as visitors see it, kept beside the tools that change it.
 * Alone on a phone, or beside the tools on a wide screen, it scrolls like the
 * real one. Above an open tool it is `still`: a window that shows the part
 * being worked on, never a second thing to scroll. A tap on a part says which
 * it was.
 */
export function CardStage({
  card,
  sections,
  actions,
  paymentLinks = [],
  height,
  scale,
  part = 'cover',
  section = null,
  app = null,
  lit = false,
  still = false,
  short = false,
  bare = false,
  hints = false,
  onEdit,
  className = '',
}: {
  /** The card as being edited (unsaved changes included). */
  card: Card;
  sections: Section[];
  actions: CardAction[];
  paymentLinks?: PreviewPaymentLink[];
  /** The height it is given, in pixels. */
  height: number;
  /** How large the card is drawn, 1 being a phone's own size; by default, as large as fits. */
  scale?: number;
  part?: StagePart;
  /** The section being written, brought into view rather than the part. */
  section?: string | null;
  /** The app being changed, rather than all of them. */
  app?: string | null;
  /** The part being worked on is marked, so it is plain what the form beside the card changes. */
  lit?: boolean;
  still?: boolean;
  /** Only a strip of it (the keyboard is up): the part being written, without the card's own buttons. */
  short?: boolean;
  /** Without the card's own buttons at its foot, which would cover what is looked at in a small window. */
  bare?: boolean;
  /** A pencil on each part, so it is plain what a tap changes. */
  hints?: boolean;
  /** The data-edit of the part tapped: "photo", "cover", "identity", "details", "about", "payments", "main", "section:<id>" or "action:<id>". */
  onEdit?: (part: string) => void;
  className?: string;
}) {
  const [viewLang, setViewLang] = useState<'en' | 'ar' | null>(null);
  // The card redraws after what is being typed or tapped, never in its way.
  const view = useDeferredValue({ card, sections, actions, paymentLinks });
  const profile = useStudioProfile({ ...view, slug: view.card.slug, viewLang });
  const ref = useRef<HTMLDivElement>(null);
  const z = scale ?? Math.min(1, height / CARD_HEIGHT);

  // Looks at the part being worked on.
  const look = (behavior: ScrollBehavior) => {
    const scroller = ref.current?.querySelector<HTMLElement>('[data-card-scroll]');
    if (!scroller) return;
    const target = scroller.querySelector<HTMLElement>(section ? `[data-edit="section:${CSS.escape(section)}"]` : PART_ON_CARD[part]);
    let top = 0;
    if (target && (section || part === 'apps' || part === 'content' || part === 'about' || part === 'payments' || short)) {
      // Counted in the card's own pixels: on screen it may still be on its way to its new size.
      for (let el: HTMLElement | null = target; el && el !== scroller; el = el.offsetParent as HTMLElement | null) top += el.offsetTop;
      top -= short ? 24 : part === 'apps' ? 60 : 40;
    }
    scroller.scrollTo({ top: Math.max(0, top), behavior });
  };
  // The one mark follows the part, and stays on it as the card is drawn again.
  useEffect(() => {
    const scroller = ref.current?.querySelector<HTMLElement>('[data-card-scroll]');
    if (!scroller || !lit) return;
    const all = [...scroller.querySelectorAll<HTMLElement>(section ? `[data-edit="section:${CSS.escape(section)}"]` : app ? `[data-edit="action:${CSS.escape(app)}"]` : PART_ON_CARD[part])];
    // Several apps are marked as one: what holds them all.
    let el: HTMLElement | null = all[0] ?? null;
    while (el && el !== scroller && !all.every((x) => el!.contains(x))) el = el.parentElement;
    if (!el || el === scroller) return;
    el.setAttribute('data-lit', '');
    return () => el!.removeAttribute('data-lit');
  }, [lit, part, section, app, view]);
  const first = useRef(true);
  useLayoutEffect(() => {
    // Alone on the screen, the card stays where its reader left it.
    if (hints && !first.current) return;
    look(first.current ? 'auto' : 'smooth');
    first.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [part, section, short, still, z]);
  // Something added to the part in view (an app, a section) is shown as it lands.
  const count = actions.length + sections.length;
  const had = useRef(count);
  useEffect(() => {
    if (count > had.current) {
      const id = setTimeout(() => {
        const scroller = ref.current?.querySelector<HTMLElement>('[data-card-scroll]');
        if (part === 'content') scroller?.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
        else look('smooth');
      }, 80);
      had.current = count;
      return () => clearTimeout(id);
    }
    had.current = count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  return (
    <div
      ref={ref}
      data-testid="card-stage"
      className={`v-stage relative shrink-0 overflow-hidden bg-white shadow-[0_18px_40px_-24px_rgb(15_28_58/0.35)] ${still ? 'v-stage-still' : ''} ${bare || short ? 'v-stage-bare' : ''} ${hints ? 'v-stage-hints' : ''} ${className}`}
      style={{ width: CARD_WIDTH * z, height, borderRadius: 40 * z }}
      onClickCapture={(e) => {
        const el = e.target as HTMLElement;
        // Its language switch works here as on the card.
        if (el.closest('[data-lang-switch]')) return;
        e.preventDefault();
        e.stopPropagation();
        const picked = el.closest<HTMLElement>('[data-edit]');
        if (!picked?.dataset.edit || !onEdit) return;
        // The part lights up as its place opens, so it is plain what was picked.
        picked.setAttribute('data-picked', '');
        setTimeout(() => picked.removeAttribute('data-picked'), 700);
        onEdit(picked.dataset.edit);
      }}
    >
      <div dir="ltr" className="absolute left-0 top-0 origin-top-left transition-transform duration-200 ease-out" style={{ width: CARD_WIDTH, height: height / z, transform: z === 1 ? undefined : `scale(${z})` }}>
        <PublicProfile profile={profile} preview onLang={setViewLang} />
      </div>
    </div>
  );
}

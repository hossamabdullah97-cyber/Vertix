'use client';

import { useDeferredValue, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicProfile } from '@/components/profile/PublicProfile';
import { Icon } from '@/components/Icon';
import type { Card, CardAction, Section } from '@/lib/client';
import type { PreviewPaymentLink } from '@/components/preview/LivePreview';
import { useStudioProfile } from '@/components/preview/useStudioProfile';

const HINT_KEY = 'vx:oncard-hint';

/**
 * What can be changed, named once above the card: each opens the same as a
 * tap on the card, and reaches what the card does not show yet (an empty
 * About, a cover never set).
 */
const PARTS = [
  { target: 'photo', icon: 'camera' },
  { target: 'cover', icon: 'image' },
  { target: 'identity', icon: 'user' },
  { target: 'accounts', icon: 'instagram' },
  { target: 'buttons', icon: 'link' },
  { target: 'about', icon: 'file-text' },
  { target: 'details', icon: 'map-pin' },
] as const;

/**
 * The phone's way to edit a card: the card itself, as visitors see it, where
 * a tap on a part (the photo, the name, a button, the About) opens just that
 * part to change. The card marks its parts with data-edit; nothing on the
 * public page changes, since only here are those taps caught.
 */
export function OnCardEditor({
  card,
  sections,
  actions,
  paymentLinks,
  onEdit,
  children,
}: {
  /** The card as being edited (unsaved changes included). */
  card: Card;
  sections: Section[];
  actions: CardAction[];
  paymentLinks: PreviewPaymentLink[];
  /** What was tapped: "photo", "cover", "identity", "details", "about", "accounts", "buttons", "payments", "sections", "main" or "action:<id>". */
  onEdit: (target: string) => void;
  /** Shortcuts under the card (add a button, colours, every detail). */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  // The card redraws after what is being typed or tapped, never in its way.
  const view = useDeferredValue({ card, sections, actions, paymentLinks });
  const profile = useStudioProfile({ ...view, slug: view.card.slug });
  // The badges pulse on the first visit, so the eye finds them; they stay after.
  const [hint, setHint] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(HINT_KEY)) return;
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* no storage: shown each time, which does no harm */
    }
    setHint(true);
    const id = setTimeout(() => setHint(false), 2600);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className="space-y-3" data-testid="oncard">
      <p className="flex items-center gap-2 text-sm text-muted">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563eb] text-white" aria-hidden>
          <Icon name="edit" size={11} />
        </span>
        {t('onCard.hint')}
      </p>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 no-scrollbar" role="group" aria-label={t('onCard.can')} data-testid="oncard-parts">
        {PARTS.map((p) => (
          <button
            key={p.target}
            type="button"
            onClick={() => onEdit(p.target)}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-medium text-ink ring-1 ring-inset ring-line active:bg-elevated"
            data-testid={`oncard-part-${p.target}`}
          >
            <Icon name={p.icon} size={14} className="text-accent" />
            {t(`onCard.parts.${p.target}`)}
          </button>
        ))}
      </div>
      <div
        className={`v-oncard relative h-[min(70vh,680px)] min-h-[460px] overflow-hidden rounded-[22px] ring-1 ring-line ${hint ? 'v-oncard-hint' : ''}`}
        onClickCapture={(e) => {
          const part = (e.target as HTMLElement).closest<HTMLElement>('[data-edit]');
          // The card's own controls that are not parts (its share button, a language switch) do nothing here.
          e.preventDefault();
          e.stopPropagation();
          if (!part?.dataset.edit) return;
          // The part lights up as its editor opens, so it is plain what was picked.
          part.setAttribute('data-picked', '');
          setTimeout(() => part.removeAttribute('data-picked'), 700);
          onEdit(part.dataset.edit);
        }}
      >
        <PublicProfile profile={profile} preview />
      </div>
      {children}
    </div>
  );
}

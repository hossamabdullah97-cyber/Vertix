'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicProfile } from '@/components/profile/PublicProfile';
import { Icon } from '@/components/Icon';
import type { Card, CardAction, Section } from '@/lib/client';
import type { PreviewPaymentLink } from '@/components/preview/LivePreview';
import { useStudioProfile } from '@/components/preview/useStudioProfile';

const HINT_KEY = 'vx:oncard-hint';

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
  /** What was tapped: "photo", "cover", "identity", "details", "about", "payments", "sections", "main" or "action:<id>". */
  onEdit: (target: string) => void;
  /** Shortcuts under the card (add a button, colours, every detail). */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const profile = useStudioProfile({ card, sections, actions, paymentLinks, slug: card.slug });
  // The parts light up once, so it is plain they can be tapped; then only when touched.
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
        <Icon name="edit" size={14} className="shrink-0 text-accent" />
        {t('onCard.hint')}
      </p>
      <div
        className={`v-oncard relative h-[min(70vh,680px)] min-h-[460px] overflow-hidden rounded-[22px] ring-1 ring-line ${hint ? 'v-oncard-hint' : ''}`}
        onClickCapture={(e) => {
          const part = (e.target as HTMLElement).closest<HTMLElement>('[data-edit]');
          // The card's own controls that are not parts (its share button, a language switch) do nothing here.
          e.preventDefault();
          e.stopPropagation();
          if (part?.dataset.edit) onEdit(part.dataset.edit);
        }}
      >
        <PublicProfile profile={profile} preview />
      </div>
      {children}
    </div>
  );
}

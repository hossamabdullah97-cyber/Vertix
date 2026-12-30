'use client';

import type { Card, CardAction, Section } from '@/lib/client';
import { CardStage } from '@/components/studio/CardStage';
import type { FirstCard } from '@/lib/first-card';
import { cardOf } from '@/lib/first-card';

const NONE: Section[] = [];

/** The card just made, whole, beside the form that saves it. */
export default function KeptCard({ card }: { card: FirstCard }) {
  const { draft, actions } = cardOf(card);
  return (
    <div inert aria-hidden data-testid="kept-card">
      <CardStage card={draft as Card} sections={NONE} actions={actions as CardAction[]} height={640} />
    </div>
  );
}

import type { FullCard } from './card-editor';
import { isUnfinished } from '@/web/link-kinds';

/** What a card is still missing, what matters most to a visitor first. Each opens its place in the editor. */
export const STEPS = ['photo', 'title', 'ways', 'about', 'cover', 'publish'] as const;
export type Step = (typeof STEPS)[number];
/** Where in the editor each is done (`?open=`). */
export const STEP_OPENS: Record<Step, string> = { photo: 'profile', title: 'profile', ways: 'links', about: 'profile', cover: 'profile', publish: 'profile' };

const has = (v: unknown) => typeof v === 'string' && !!v.trim();

/** How much of the card is there, out of a hundred, and the next thing worth adding. */
export function progressOf(card: Pick<FullCard, 'vcardData' | 'sections' | 'actions' | 'isPublished'>): { percent: number; next: Step | null } {
  const v = card.vcardData ?? {};
  const about = card.sections?.find((s) => s.type === 'BIO')?.content ?? {};
  const done: Record<Step, boolean> = {
    photo: has(v.avatar),
    title: has(v.title) || has(v.org),
    ways: (card.actions ?? []).filter((a) => a.isActive && !isUnfinished(a)).length >= 2,
    about: has(about.body) || has(about.about),
    cover: has(v.coverImage),
    publish: card.isPublished,
  };
  // The name is the first of seven: every card with one has started.
  const count = STEPS.filter((s) => done[s]).length + (has(v.fullName) ? 1 : 0);
  return { percent: Math.round((count / (STEPS.length + 1)) * 100), next: STEPS.find((s) => !done[s]) ?? null };
}

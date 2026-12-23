'use client';

import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';

/** What is happening with the chip, as one picture: waiting for it, working on it, done, or not. */
export type StageMood = 'rest' | 'wait' | 'busy' | 'good' | 'bad';

const TONE: Record<StageMood, string> = {
  rest: 'bg-elevated text-ink',
  wait: 'bg-accent/[0.08] text-ink',
  busy: 'bg-accent/[0.08] text-ink',
  good: 'bg-emerald-500/[0.12] text-ink',
  bad: 'bg-red-500/[0.09] text-ink',
};

/**
 * The large panel everyone looks at while a chip is at the phone: a phone and
 * a card drawn as they should be held, and one line saying what is going on.
 * The words are read out as they change.
 */
export function ChipStage({ mood, title, body, children }: { mood: StageMood; title: string; body?: ReactNode; children?: ReactNode }) {
  return (
    <div data-testid="chip-stage" data-mood={mood} className={`rounded-[26px] px-5 pb-6 pt-7 text-center transition-colors duration-200 ${TONE[mood]}`}>
      <Drawing mood={mood} />
      <div role="status" aria-live="assertive" className="mt-5">
        <p className="text-2xl font-semibold leading-snug">{title}</p>
        {body && <div className="mx-auto mt-1.5 max-w-[340px] text-md leading-relaxed text-muted">{body}</div>}
      </div>
      {children}
    </div>
  );
}

function Drawing({ mood }: { mood: StageMood }) {
  if (mood === 'good' || mood === 'bad')
    return (
      <span aria-hidden className={`v-pop mx-auto flex h-[132px] w-[132px] items-center justify-center rounded-full text-white ${mood === 'good' ? 'bg-emerald-600' : 'bg-red-600'}`}>
        <Icon name={mood === 'good' ? 'check' : 'x'} size={64} />
      </span>
    );
  return (
    <span aria-hidden className={`v-tapart mx-auto block ${mood === 'wait' ? 'v-tapart-wait' : mood === 'busy' ? 'v-tapart-busy' : ''}`}>
      <span className="v-tapart-ring" />
      <span className="v-tapart-ring v-tapart-ring-2" />
      {/* The phone's back: the reader is at its top. */}
      <span className="v-tapart-phone">
        <span className="v-tapart-lens" />
      </span>
      <span className="v-tapart-card">
        <Icon name="tag" size={16} />
      </span>
    </span>
  );
}

/** The three things that happen to a chip, ticked as they do. */
export function ChipSteps({ steps }: { steps: { label: string; state: 'done' | 'now' | 'next' }[] }) {
  return (
    <ol className="mx-auto mt-5 max-w-[280px] space-y-2.5 text-start">
      {steps.map((s) => (
        <li key={s.label} aria-current={s.state === 'now' ? 'step' : undefined} className={`flex items-center gap-3 text-md ${s.state === 'next' ? 'text-muted' : 'text-ink'}`}>
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${s.state === 'done' ? 'bg-emerald-600 text-white' : s.state === 'now' ? 'bg-accent text-white' : 'bg-line'}`}>
            {s.state !== 'next' && <Icon name={s.state === 'done' ? 'check' : 'loader'} size={15} className={s.state === 'now' ? 'animate-spin' : undefined} />}
          </span>
          {s.label}
        </li>
      ))}
    </ol>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { DirectionalIcon } from '@/components/i18n/DirectionalIcon';
import { Icon } from '@/components/Icon';

/** The setup steps: the next one leads, with what it is for and the way to it; the others wait as one line each. */
export function Onboarding({
  steps,
  visible,
  onToggle,
  t,
}: {
  steps: { id: string; label: string; desc: string; completed: boolean; link: string; linkText: string }[];
  visible: boolean;
  onToggle: () => void;
  t: (key: string, opts?: Record<string, unknown>) => string;
}) {
  const [showDone, setShowDone] = useState(false);
  const [showRest, setShowRest] = useState(false);
  const done = steps.filter((s) => s.completed);
  const left = steps.filter((s) => !s.completed);
  if (left.length === 0) return null;

  if (!visible) {
    return (
      <button onClick={onToggle} className="min-h-11 text-start text-base font-medium text-accent hover:underline sm:min-h-0">
        {t('onboarding.show', { done: done.length, total: steps.length })}
      </button>
    );
  }

  // The next step leads, with what it is for and the way to it; the others
  // wait as one line each, folded until asked for.
  const [next, ...rest] = left;
  return (
    <section className="v-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3">
        <h3 className="text-lg font-semibold text-ink">{t('onboarding.title')}</h3>
        <span className="text-sm text-muted">{t('onboarding.progress', { done: done.length, total: steps.length })}</span>
        <span className="hidden gap-1 sm:flex" aria-hidden>
          {steps.map((s) => (
            <span key={s.id} className={`h-1 w-6 rounded-full ${s.completed ? 'bg-accent' : 'bg-line'}`} />
          ))}
        </span>
        <button onClick={onToggle} className="ms-auto min-h-11 min-w-11 px-1 text-base text-muted hover:text-ink sm:min-h-0 sm:min-w-0">
          {t('onboarding.hide')}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-base font-semibold text-accent">
          {steps.indexOf(next) + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-md font-medium text-ink">{next.label}</p>
          <p className="mt-0.5 text-base leading-relaxed text-muted">{next.desc}</p>
        </div>
        <Link href={next.link} className="v-btn shrink-0">
          {next.linkText}
          <DirectionalIcon name="arrow" size={13} />
        </Link>
      </div>
      {rest.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowRest((v) => !v)}
            aria-expanded={showRest}
            className="flex min-h-11 w-full items-center gap-2 border-t border-line px-4 text-start text-base text-muted hover:bg-elevated"
          >
            <span className="min-w-0 flex-1 truncate">{t('onboarding.more', { count: rest.length, value: rest.length })}</span>
            <Icon name={showRest ? 'chevron-up' : 'chevron-down'} size={16} />
          </button>
          {showRest && (
            <ol className="border-t border-line">
              {rest.map((s) => (
                <li key={s.id}>
                  <Link href={s.link} className="flex min-h-11 items-center gap-3 px-4 text-md text-ink hover:bg-elevated">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-muted ring-1 ring-inset ring-faint/40">
                      {steps.indexOf(s) + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{s.label}</span>
                    <span className="shrink-0 text-base font-medium text-accent">{s.linkText}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      {done.length > 0 && (
        <button
          type="button"
          onClick={() => setShowDone((v) => !v)}
          aria-expanded={showDone}
          className="flex min-h-11 w-full items-center gap-2 border-t border-line px-4 text-start text-base text-muted hover:bg-elevated"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
            <Icon name="check" size={16} />
          </span>
          <span className="min-w-0 flex-1 truncate">
            {showDone ? t('onboarding.hideDone') : t('onboarding.doneList', { count: done.length, value: done.length, steps: done.map((d) => d.label).join(t('onboarding.separator')) })}
          </span>
          <Icon name={showDone ? 'chevron-up' : 'chevron-down'} size={16} />
        </button>
      )}
      {showDone && (
        <ol className="border-t border-line">
          {done.map((s) => (
            <li key={s.id} className="flex min-h-10 items-center gap-3 px-4 text-md text-muted">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-white">
                <Icon name="check" size={16} />
              </span>
              <span className="min-w-0 flex-1 truncate line-through">{s.label}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

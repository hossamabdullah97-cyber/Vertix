'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';

/** The pieces the workspace's pages share, so a tab, a search or a choice looks and works the same on each. */

export interface TabItem<T extends string> {
  id: T;
  label: string;
  /** How many it holds, said after its name. */
  count?: string | number;
}

/** The parts of a page, in a line under its title; swiped on a phone when they don't fit. */
export function Tabs<T extends string>({ label, tabs, value, onChange, className = '' }: { label: string; tabs: TabItem<T>[]; value: T; onChange: (id: T) => void; className?: string }) {
  const bar = useRef<HTMLElement>(null);
  // Opened on a tab past the edge of a phone: the row moves to show it, and nothing else does.
  useEffect(() => {
    const nav = bar.current;
    const tab = nav?.querySelector<HTMLElement>('[aria-selected=true]');
    if (!nav || !tab || nav.scrollWidth <= nav.clientWidth) return;
    const a = nav.getBoundingClientRect();
    const b = tab.getBoundingClientRect();
    if (b.left < a.left + 20 || b.right > a.right - 20) nav.scrollBy({ left: b.left + b.width / 2 - (a.left + a.width / 2) });
  }, [value]);
  return (
    <nav ref={bar} role="tablist" aria-label={label} className={`no-scrollbar -mx-5 flex gap-6 overflow-x-auto border-b border-line px-5 md:mx-0 md:px-0 ${className}`}>
      {tabs.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 text-md transition-colors ${active ? 'font-semibold text-ink' : 'text-muted hover:text-ink'}`}
          >
            {tab.label}
            {tab.count !== undefined && <span className="tabular text-sm font-normal text-muted">{tab.count}</span>}
            {active && <span className="absolute inset-x-0 -bottom-px h-[2.5px] rounded-full bg-ink" />}
          </button>
        );
      })}
    </nav>
  );
}

/** One of a few, side by side: the one in use stands out. */
export function Segments<T extends string>({ label, options, value, onChange, disabled, full = false }: { label: string; options: { id: T; label: string; icon?: string }[]; value: T; onChange: (id: T) => void; disabled?: boolean; full?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={`${full ? 'flex' : 'inline-flex'} rounded-[14px] bg-elevated p-1`}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.id)}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[11px] px-4 text-base transition-colors disabled:cursor-not-allowed ${full ? 'min-w-0 flex-1' : ''} ${on ? 'bg-surface font-medium text-ink shadow-sm dark:bg-line' : 'text-muted hover:text-ink'}`}
          >
            {o.icon && <Icon name={o.icon} size={16} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** What to look for among what the page lists. */
export function SearchField({ label, value, onChange, className = '' }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <label className={`relative block min-w-0 ${className}`}>
      <span className="sr-only">{label}</span>
      <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-muted">
        <Icon name="search" size={17} />
      </span>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} enterKeyHint="search" className="v-field !ps-11 md:!bg-surface" />
    </label>
  );
}

/** What went wrong, at the top of the page until it is put away. */
export function ErrorBar({ children, onDismiss, className = 'mt-4' }: { children: ReactNode; onDismiss?: () => void; className?: string }) {
  const { t } = useTranslation('common');
  return (
    <div role="alert" className={`flex items-center gap-3 rounded-[16px] bg-red-500/[0.08] px-4 py-3 text-md text-red-700 dark:text-red-300 ${className}`}>
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label={t('close')} className="-my-1.5 -me-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] hover:bg-red-500/10">
          <Icon name="x" size={16} />
        </button>
      )}
    </div>
  );
}

/** A page with nothing on it yet: what it is for, how it goes, and the way to begin. */
export function FirstOne({ title, body, steps, action }: { title: string; body: string; steps: string[]; action: ReactNode }) {
  return (
    <div className="v-card mx-auto mt-4 max-w-[640px] px-6 py-10 text-center sm:px-10">
      <h2 className="text-2xl font-semibold text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-md leading-relaxed text-muted">{body}</p>
      <ol className="mt-7 grid gap-2.5 text-start sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-3 rounded-[18px] bg-elevated p-4 text-md leading-snug text-ink sm:flex-col sm:items-start">
            <span className="tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-accent text-base font-semibold text-white">{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <div className="mt-7 flex justify-center">{action}</div>
    </div>
  );
}

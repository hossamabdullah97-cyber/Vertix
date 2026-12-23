'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { Toggle } from '@/components/ui/Toggle';
import { HEX } from '@/lib/look';
import { sameColor } from '@/lib/covers';

export const RING = 'shadow-[0_0_0_3px_hsl(var(--v-surface)),0_0_0_5.5px_hsl(var(--v-fg))]';

export function Part({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-md font-semibold text-ink">{title}</h3>
      {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

/** Choices in a row that is swiped; the one in use is in sight as it opens. */
export function Swipe({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const on = box?.querySelector('[aria-pressed="true"]');
    if (!box || !on) return;
    const [a, b] = [box.getBoundingClientRect(), on.getBoundingClientRect()];
    if (b.left < a.left + 16 || b.right > a.right - 16) box.scrollLeft += (b.left + b.right - a.left - a.right) / 2;
  }, []);
  return (
    <div ref={ref} role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 py-1.5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&>*]:shrink-0">
      {children}
    </div>
  );
}

/** One choice said in a word. */
export function Word({ on, onPick, children, testId }: { on: boolean; onPick: () => void; children: React.ReactNode; testId?: string }) {
  return (
    <button type="button" onClick={onPick} aria-pressed={on} data-testid={testId} className={`min-h-12 rounded-[15px] bg-elevated px-[18px] text-md text-ink transition-shadow ${on ? RING : 'hover:bg-line'}`}>
      {children}
    </button>
  );
}

/** Colours to pick from, and any other by eye or by its code: a company knows its own. */
export function Colors({ name, value, offered, onPick, extra }: { name: string; value: string; offered: readonly string[]; onPick: (hex: string) => void; extra?: React.ReactNode }) {
  const { t } = useTranslation('cardEditor');
  const [code, setCode] = useState<string | null>(null);
  const list = [...new Set(offered.map((c) => c.toUpperCase()))];
  return (
    <>
      <Swipe label={name}>
        {extra}
        {list.map((c) => (
          <button key={c} type="button" onClick={() => onPick(c)} aria-label={c} aria-pressed={sameColor(c, value)} className={`h-11 w-11 rounded-[13px] ring-1 ring-inset ring-black/15 ${sameColor(c, value) ? RING : ''}`} style={{ background: c }} />
        ))}
      </Swipe>
      <div className="mt-1.5 flex h-[54px] items-center gap-2.5 rounded-[15px] bg-elevated ps-2 pe-4">
        <input type="color" aria-label={t('look.anyColor', { name })} value={value.toLowerCase()} onChange={(e) => onPick(e.target.value.toUpperCase())} className="h-10 w-11 shrink-0 cursor-pointer border-0 bg-transparent p-0" />
        <input
          dir="ltr"
          aria-label={t('look.colorCode', { name })}
          value={code ?? value.toUpperCase()}
          maxLength={7}
          spellCheck={false}
          autoCapitalize="characters"
          onChange={(e) => {
            const v = e.target.value.trim();
            setCode(v);
            const hex = v.startsWith('#') ? v : `#${v}`;
            if (HEX.test(hex)) onPick(hex.toUpperCase());
          }}
          onBlur={() => setCode(null)}
          className="h-full min-w-0 flex-1 bg-transparent text-md text-ink outline-none"
        />
        <span className="text-sm text-muted">{t('look.code')}</span>
      </div>
    </>
  );
}

export function Slide({ name, low, high, value, min, max, step = 1, onChange }: { name: string; low: string; high: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[auto_1fr_auto] items-center gap-3 text-sm text-muted">
      <span>{low}</span>
      <input type="range" aria-label={name} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full accent-[var(--v-accent)]" />
      <span>{high}</span>
    </label>
  );
}

export function Switch({ on, onChange, title, hint, testId }: { on: boolean; onChange: () => void; title: string; hint?: string; testId?: string }) {
  return (
    <div className="flex min-h-[60px] items-center justify-between gap-4 border-b border-line py-2 last:border-b-0" data-testid={testId}>
      <span className="min-w-0">
        <span className="block text-md font-medium text-ink">{title}</span>
        {hint && <span className="block text-sm leading-snug text-muted">{hint}</span>}
      </span>
      <Toggle on={on} onChange={onChange} label={title} />
    </div>
  );
}

/** One row of a list where one is open at a time, in its own place. */
export function Opens({ id, icon, title, now, open, onOpen, children }: { id: string; icon: string; title: string; now: string; open: boolean; onOpen: (open: boolean) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  // Opened low on the screen, or left above it as another closed, it is brought to its place: all it holds is then seen.
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (!open) return;
    const el = ref.current;
    const top = el?.getBoundingClientRect().top ?? 0;
    if (el && (top > window.innerHeight * 0.45 || top < parseFloat(getComputedStyle(el).scrollMarginTop))) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [open]);
  return (
    <div ref={ref} className="scroll-mt-[var(--ed-top,128px)] border-b border-line last:border-b-0" data-testid={`look-${id}`}>
      <button type="button" onClick={() => onOpen(!open)} aria-expanded={open} className="flex min-h-[70px] w-full items-center gap-3.5 text-start">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-elevated text-ink">
          <Icon name={icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-md font-medium text-ink">{title}</span>
          <span className="block truncate text-sm text-muted">{now}</span>
        </span>
        <Icon name="chevron-down" size={17} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="space-y-6 pb-6 pt-1">{children}</div>}
    </div>
  );
}

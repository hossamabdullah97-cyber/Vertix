'use client';

import { useState } from 'react';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatNumber } from '@/lib/format';
import type { ChartMarker } from '@/lib/occasions';

/**
 * A number a day as bars, oldest first, the best day in full colour. Each bar
 * says its number while there is room for it; with many days, the best one
 * does, and any other when pointed at.
 */
export function DayBars({ values, labels, names, height = 190, label, markers = [] }: { values: number[]; /** Short, under each bar ("21"). */ labels: string[]; /** In full, for a pointer and a screen reader ("21 December"). */ names: string[]; height?: number; /** What is counted. */ label: string; /** Occasions, as runs of days: their days are written in the accent and named below. */ markers?: ChartMarker[] }) {
  const { locale } = useLocale();
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(1, ...values);
  const best = values.indexOf(Math.max(...values));
  const few = values.length <= 14;
  const every = few ? 1 : Math.ceil(values.length / 8);
  const room = height - 46;
  const during = (i: number) => markers.find((m) => i >= m.from && i <= m.to)?.label;
  return (
    <>
    <ol
      aria-label={label}
      className="grid items-end"
      style={{ height, gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))`, columnGap: few ? 'clamp(4px, 1.1vw, 10px)' : 'clamp(1.5px, 0.35vw, 5px)' }}
      onPointerLeave={() => setAt(null)}
      data-testid="day-bars"
    >
      {values.map((v, i) => {
        const on = i === best && v > 0;
        const said = few ? v > 0 : at === null ? on : at === i;
        return (
          <li key={i} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} title={[`${names[i]}: ${formatNumber(v, locale)}`, during(i)].filter(Boolean).join(' · ')} className="flex h-full min-w-0 flex-col items-center justify-end">
            <span className="sr-only">{`${names[i]}: ${formatNumber(v, locale)}`}</span>
            <span aria-hidden className={`tabular h-5 whitespace-nowrap text-sm leading-5 ${on || at === i ? 'font-semibold text-ink' : 'text-muted'}`}>
              {said ? formatNumber(v, locale) : ''}
            </span>
            <span
              aria-hidden
              className={`w-full transition-colors ${few ? 'rounded-[6px]' : 'rounded-[4px]'} ${on ? 'bg-accent' : at === i ? 'bg-accent/50' : 'bg-accent/[0.23] dark:bg-accent/40'}`}
              style={{ height: v ? Math.max(5, Math.round((v / max) * room)) : 3 }}
            />
            <span aria-hidden className={`tabular mt-1.5 h-5 whitespace-nowrap text-sm leading-5 ${during(i) ? 'font-semibold text-accent' : 'text-muted'}`}>
              {few || i % every === 0 ? labels[i] : ''}
            </span>
          </li>
        );
      })}
    </ol>
    {markers.length > 0 && (
      <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {markers.map((m) => (
          <span key={`${m.from}-${m.label}`} className="flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-2 rounded-[3px] bg-accent" /> {m.label}: {m.from === m.to ? names[m.from] : `${names[m.from]} – ${names[m.to]}`}
          </span>
        ))}
      </p>
    )}
    </>
  );
}

'use client';

import Link from 'next/link';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatNumber } from '@/lib/format';

/** Title row of an analytics panel, the same shape as the panels on Home. */
export function PanelHeader({ title, meta, action }: { title: string; meta?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 px-5 pb-2 pt-5 md:px-[22px]">
      <h2 className="text-xl font-semibold text-ink">{title}</h2>
      {meta && <span className="tabular text-sm text-muted">{meta}</span>}
      {action && <span className="ms-auto">{action}</span>}
    </div>
  );
}

/** A box of its own on the page. */
export const PANEL = 'v-panel overflow-hidden !p-0';

/** A number that may still be loading (undefined) or be unavailable (null). */
export function Num({ value }: { value: number | null | undefined }) {
  const { locale } = useLocale();
  if (value === undefined) return <span className="v-skeleton inline-block h-3.5 w-7 align-middle" />;
  if (value === null) return <span className="text-faint">—</span>;
  return <>{formatNumber(value, locale)}</>;
}

export interface BarRow {
  key: string;
  label: React.ReactNode;
  value: number;
  /** Shown beside the label, e.g. a share or a money amount. */
  aside?: React.ReactNode;
  /** A logo before the row. */
  mark?: React.ReactNode;
  href?: string;
  /** What the row chooses, and whether it is the one chosen. */
  onPick?: () => void;
  picked?: boolean;
}

/** Ranked rows, each a bar sized against the largest value (or `max` when the rows are shares of a known whole). */
export function BarList({ rows, max }: { rows: BarRow[]; max?: number }) {
  const { locale } = useLocale();
  const top = Math.max(1, max ?? 0, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1 px-2.5 pb-4 md:px-3">
      {rows.map((r) => {
        const body = (
          <>
            {r.mark}
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className={`min-w-0 truncate text-md text-ink ${r.picked ? 'font-semibold' : ''}`}>{r.label}</span>
                {r.aside ? <span className="tabular ms-auto shrink-0 text-sm text-muted">{r.aside}</span> : null}
              </span>
              <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-ink/[0.09]" aria-hidden>
                <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(r.value > 0 ? 2 : 0, (r.value / top) * 100)}%` }} />
              </span>
            </span>
            <span className="tabular w-11 shrink-0 text-end text-lg font-semibold text-ink">{formatNumber(r.value, locale)}</span>
          </>
        );
        const cls = 'flex w-full items-center gap-3.5 rounded-[14px] px-2.5 py-2 text-start';
        return (
          <li key={r.key}>
            {r.href ? (
              <Link href={r.href} className={`${cls} hover:bg-ink/[0.04]`}>
                {body}
              </Link>
            ) : r.onPick ? (
              <button type="button" onClick={r.onPick} aria-pressed={!!r.picked} className={`${cls} transition-colors ${r.picked ? 'bg-ink/[0.05]' : 'hover:bg-ink/[0.03]'}`}>
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What a panel says when its period has nothing in it, with an optional way forward. */
export function PanelEmpty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="px-5 pb-6 pt-1 md:px-[22px]">
      <p className="text-md leading-relaxed text-muted">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

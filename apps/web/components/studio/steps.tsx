'use client';

import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import type { CardAction } from '@/lib/client';
import type { LinkKind } from '@/lib/link-kinds';
import { isWorkKind, type WorkKind } from '@/lib/work';
import type { LookStep } from './LookPane';

/** A page of the editor, over its list of steps. */
export type Page =
  | { on: 'info' | 'about' | 'apps' | 'pick' | 'look' | 'payments' | 'meetings' | 'work' | 'settings' }
  /** One app: being added, or changed. */
  | { on: 'app'; kind: LinkKind; action?: CardAction; initial?: string }
  /** One part of the look. */
  | { on: 'dress'; what: LookStep }
  /** One section of the card: the first of its kind goes by the kind, others by their id. */
  | { on: 'section'; row: string; kind: WorkKind };

/** What these write waits for "Save", and can be left without it. */
export const isHeld = (pages: Page[]) => pages.some((p) => p.on === 'info' || p.on === 'about' || p.on === 'look' || p.on === 'dress');

const dress = (what: LookStep): Page[] => [{ on: 'look' }, { on: 'dress', what }];
/** Where in the editor an address opens (`?tab=`); older addresses still open what now holds what they showed. */
const PLACES: Record<string, Page[]> = {
  info: [{ on: 'info' }],
  profile: [{ on: 'info' }],
  about: [{ on: 'about' }],
  apps: [{ on: 'apps' }],
  links: [{ on: 'apps' }],
  content: [{ on: 'work' }],
  extras: [{ on: 'work' }],
  sections: [{ on: 'work' }],
  payments: [{ on: 'payments' }],
  meetings: [{ on: 'meetings' }],
  look: [{ on: 'look' }],
  card: [{ on: 'look' }],
  design: [{ on: 'look' }],
  details: [{ on: 'look' }],
  cover: dress('cover'),
  templates: dress('ready'),
  ready: dress('ready'),
  brand: dress('brand'),
  colors: dress('colors'),
  settings: [{ on: 'settings' }],
  profiles: [{ on: 'settings' }],
  nfc: [{ on: 'settings' }],
};
export function placeOf(tab: string | null): Page[] {
  const kind = (tab ?? '').toUpperCase();
  return PLACES[tab ?? ''] ?? (isWorkKind(kind) ? [{ on: 'section', row: kind, kind }] : []);
}
/** The address of where the editor is; empty for the list. */
export function tabOf(pages: Page[]): string {
  const page = pages[pages.length - 1];
  if (!page) return '';
  if (page.on === 'pick' || page.on === 'app') return 'apps';
  if (page.on === 'dress') return PLACES[page.what] ? page.what : 'look';
  if (page.on === 'section') return page.kind.toLowerCase();
  return page.on === 'work' ? 'content' : page.on;
}

export interface Step {
  key: string;
  title: string;
  /** What it holds now, or what it is for while it holds nothing. */
  now: string;
  done: boolean;
  /** An extra's own icon; the basics are numbered. */
  icon?: string;
  onOpen: () => void;
}

/**
 * The editor's first page: what a card is made of, each with whether it is
 * there and one word for what a press does. The four that matter are
 * numbered, and the next of them stands out.
 */
export function StepList({ basic, extra, picture }: { basic: Step[]; extra: Step[]; /** The card in small, where it is not beside the list. */ picture?: React.ReactNode }) {
  const { t } = useTranslation('cardEditor');
  const count = basic.filter((s) => s.done).length;
  const next = basic.find((s) => !s.done);
  return (
    <div data-testid="steps">
      <div className="mb-7 flex items-center gap-4">
        {picture}
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold text-ink" data-testid="steps-done">
            {next ? t('steps.progress', { n: count }) : t('steps.complete')}
          </h2>
          <p className="mt-0.5 text-md text-muted">{t(next ? 'steps.progressHint' : 'steps.completeHint')}</p>
          <div className="mt-3 h-[7px] overflow-hidden rounded-full bg-elevated" aria-hidden>
            <div className="h-full rounded-full bg-[#0b7a53] transition-[width] duration-300 dark:bg-[#4cc38a]" style={{ width: `${count * 25}%` }} />
          </div>
        </div>
      </div>
      <Heading title={t('steps.basic')} hint={t('steps.basicHint')} />
      <Rows>
        {basic.map((s, i) => (
          <StepRow key={s.key} step={s} n={i + 1} next={s === next} />
        ))}
      </Rows>
      <Heading title={t('steps.extra')} hint={t('steps.extraHint')} />
      <Rows>
        {extra.map((s) => (
          <StepRow key={s.key} step={s} />
        ))}
      </Rows>
    </div>
  );
}

export function Heading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-2.5 mt-7 first:mt-0">
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {hint && <p className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

/** Rows in one quiet frame. */
export function Rows({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[20px] border border-line" data-testid={testId}>
      {children}
    </ul>
  );
}

function StepRow({ step, n, next = false }: { step: Step; n?: number; next?: boolean }) {
  const { t } = useTranslation('cardEditor');
  return (
    <ListRow
      testId={`step-${step.key}`}
      onOpen={step.onOpen}
      strong={next}
      lead={
        <span className={`flex h-8 w-8 items-center justify-center rounded-full text-md font-semibold ${step.done ? 'bg-[#0b7a53] text-white dark:bg-[#4cc38a] dark:text-[#0b0d10]' : next ? 'bg-accent text-white' : 'bg-elevated text-muted'}`}>
          {step.done ? <Icon name="check" size={16} /> : step.icon ? <Icon name={step.icon} size={16} /> : n}
        </span>
      }
      title={step.title}
      now={next ? t('steps.next', { what: step.now }) : step.now}
      word={
        next ? (
          <span className="rounded-[11px] bg-accent px-4 py-1.5 text-sm font-semibold text-white">{t('steps.add')}</span>
        ) : (
          <span className={`text-sm ${step.done ? 'font-medium text-muted' : 'font-semibold text-accent'}`}>{t(step.done ? 'steps.edit' : 'steps.add')}</span>
        )
      }
    />
  );
}

/** One row that opens a page: what it is, what it holds, and the word for what a press does. */
export function ListRow({ lead, title, now, word, onOpen, strong = false, ltr = false, testId, label }: { lead: React.ReactNode; title: string; now?: string; word?: React.ReactNode; onOpen: () => void; strong?: boolean; /** What it holds is a number or an address. */ ltr?: boolean; testId?: string; label?: string }) {
  return (
    <li>
      <button type="button" onClick={onOpen} aria-label={label} data-testid={testId} className={`flex min-h-[68px] w-full items-center gap-3.5 px-3.5 py-2.5 text-start transition-colors ${strong ? 'bg-accent/[0.08] hover:bg-accent/[0.12]' : 'hover:bg-elevated'}`}>
        <span className="shrink-0">{lead}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-md font-semibold text-ink">{title}</span>
          {now && (
            <span dir={ltr ? 'ltr' : undefined} className={`block truncate text-sm text-muted ${ltr ? 'text-start rtl:text-right' : ''}`}>
              {now}
            </span>
          )}
        </span>
        <span className="shrink-0">{word ?? <Icon name="arrow" size={15} className="text-faint rtl:rotate-180" />}</span>
      </button>
    </li>
  );
}

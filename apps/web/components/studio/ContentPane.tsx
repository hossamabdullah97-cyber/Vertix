'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { Toggle } from '@/components/ui/Toggle';
import type { Section } from '@/lib/client';
import { RowButton } from './parts';
import { SectionEditor } from './SectionEditor';

/** What can go under the apps, in the order offered. The About is written with the details, not here. */
const KINDS: { type: string; icon: string }[] = [
  { type: 'PORTFOLIO', icon: 'image' },
  { type: 'BOOKING', icon: 'calendar' },
  { type: 'VIDEO', icon: 'youtube' },
  { type: 'SOCIAL', icon: 'file-text' },
  { type: 'CREDENTIALS', icon: 'shield' },
  { type: 'CLIENTS', icon: 'briefcase' },
];
/** Those it makes sense to have twice: two galleries, two pieces of text. */
const REPEATS = ['PORTFOLIO', 'SOCIAL', 'VIDEO'];

/**
 * The card's content, one switch each: on puts it on the card and opens it to
 * fill in, off hides it with what it holds kept.
 */
export function ContentPane({
  sections,
  onAdd,
  onPatch,
  onShow,
  onMove,
  onRemove,
  children,
}: {
  /** What the card has, without its About. */
  sections: Section[];
  /** Makes one and gives back its id, to open it. */
  onAdd: (type: string) => Promise<string | null>;
  onPatch: (s: Section, key: string, value: unknown) => void;
  onShow: (s: Section, visible: boolean) => void;
  onMove: (index: number, dir: -1 | 1) => void;
  onRemove: (s: Section) => void;
  /** Payments and meeting times, which are kept apart from these. */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const add = async (type: string) => {
    if (adding) return;
    setAdding(type);
    try {
      setOpen(await onAdd(type));
    } catch {
      // The page's banner says why.
    } finally {
      setAdding(null);
    }
  };
  const label = (type: string) => t(`sections.types.${type as 'VIDEO'}.label`, type);
  const iconOf = (type: string) => KINDS.find((k) => k.type === type)?.icon ?? 'user';
  const has = new Set<string>(sections.map((s) => s.type));

  return (
    <div className="space-y-2.5" data-testid="content-rows">
      {sections.map((s, i) => {
        const isOpen = open === s.id;
        const name = label(s.type);
        const title = typeof s.content.title === 'string' ? s.content.title.trim() : '';
        return (
          <section key={s.id} className="rounded-[18px] bg-elevated" data-testid={`content-${s.type}`} aria-label={name}>
            <div className="flex min-h-[60px] items-center gap-3 pe-4">
              <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 rounded-[18px] ps-4 text-start">
                <Icon name={iconOf(s.type)} size={18} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-md font-medium text-ink">{name}</span>
                  <span className={`block truncate text-xs ${isEmpty(s) ? 'text-amber-700 dark:text-amber-400' : 'text-muted'}`}>{isEmpty(s) ? t('contentPart.empty') : title || t('contentPart.edit')}</span>
                </span>
                <Icon name="chevron-down" size={16} className={`shrink-0 text-faint transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              <Toggle on={s.isVisible} onChange={() => onShow(s, !s.isVisible)} label={t('contentPart.show', { name })} />
            </div>
            {isOpen && (
              <div className="mx-1.5 pb-1.5">
                <div className="rounded-[14px] bg-surface px-3.5 py-4">
                  <SectionEditor section={s} onPatch={(key, value) => onPatch(s, key, value)} />
                  <div className="mt-4 flex items-center gap-1">
                    {REPEATS.includes(s.type) && !isEmpty(s) && (
                      <button type="button" onClick={() => void add(s.type)} className="v-btn v-btn-ghost text-sm">
                        <Icon name="plus" size={14} /> {t('contentPart.another')}
                      </button>
                    )}
                    <span className="flex-1" />
                    <RowButton label={t('links.moveUp')} disabled={i === 0} onClick={() => onMove(i, -1)}>
                      <Icon name="chevron-down" size={16} className="rotate-180" />
                    </RowButton>
                    <RowButton label={t('links.moveDown')} disabled={i === sections.length - 1} onClick={() => onMove(i, 1)}>
                      <Icon name="chevron-down" size={16} />
                    </RowButton>
                    <RowButton label={t('sections.deleteBlock')} danger onClick={() => onRemove(s)}>
                      <Icon name="trash" size={15} />
                    </RowButton>
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })}

      {KINDS.filter((k) => !has.has(k.type)).map(({ type, icon }) => {
        const name = label(type);
        return (
          <div key={type} className="flex min-h-[60px] items-center gap-3 rounded-[18px] bg-elevated px-4" data-testid={`content-${type}`}>
            <Icon name={adding === type ? 'loader' : icon} size={18} className={`shrink-0 text-muted ${adding === type ? 'animate-spin' : ''}`} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-md font-medium text-ink">{name}</span>
              <span className="block truncate text-xs text-muted">{t(`sections.types.${type as 'VIDEO'}.desc`)}</span>
            </span>
            <Toggle on={false} onChange={() => void add(type)} label={t('contentPart.show', { name })} />
          </div>
        );
      })}

      {children}
    </div>
  );
}

/** Switched on but with nothing in it yet, so the card does not show it. */
function isEmpty(s: Section): boolean {
  const c = s.content ?? {};
  const text = (...keys: string[]) => keys.some((k) => typeof c[k] === 'string' && !!(c[k] as string).trim());
  const list = (k: string) => Array.isArray(c[k]) && (c[k] as unknown[]).length > 0;
  switch (s.type) {
    case 'PORTFOLIO':
      return !list('images');
    case 'VIDEO':
      return !text('videoUrl');
    case 'BOOKING':
      return !text('bookingUrl');
    case 'CREDENTIALS':
      return !list('items') || !(c.items as { name?: string }[]).some((x) => x?.name?.trim());
    case 'CLIENTS':
      return !list('logos');
    default:
      // A heading alone is not drawn on the card.
      return !text('body');
  }
}

'use client';

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { BrandTile } from '@/components/brand/BrandTile';
import { Toggle } from '@/components/ui/Toggle';
import { useLocale } from '@/components/i18n/LanguageProvider';
import type { CardAction } from '@/lib/client';
import {
  detectLink,
  detectMany,
  FIRST_APPS,
  isUnfinished,
  kindByKey,
  kindOf,
  LINK_CATEGORIES,
  LINK_KINDS,
  shortName,
  summaryOf,
  valueOf,
  type Found,
  type LinkKind,
} from '@/lib/link-kinds';
import { RowButton } from './parts';

/** The card's own "Save the number" is always there, so it is not offered as one more app. */
const OFFERED = LINK_KINDS.filter((k) => k.key !== 'SAVE_CONTACT');

/**
 * The card's apps, by their own logos: the ones on it, each with a tick and
 * changed with a tap; and the ones to add, each a tap away. One box finds an
 * app by its name or takes whatever is pasted (a link, a number, a whole bio).
 */
export function AppsPane({
  actions,
  onAdd,
  onAddMany,
  onEdit,
  onToggle,
  onReorder,
  onPayments,
}: {
  actions: CardAction[];
  /** An app picked, with a value to start from when one was pasted. */
  onAdd: (kind: LinkKind, initial?: string) => void;
  onAddMany: (items: Found[]) => Promise<void>;
  onEdit: (a: CardAction) => void;
  onToggle: (a: CardAction) => void;
  /** The whole order, as ids. */
  onReorder: (ids: string[]) => void;
  /** Where payment addresses are kept, which are not links like these. */
  onPayments: () => void;
}) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const [text, setText] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [everything, setEverything] = useState(false);
  const [arranging, setArranging] = useState(false);
  // A paste of several: what was found, each ticked unless the card has it already.
  const [many, setMany] = useState<(Found & { on: boolean; had: boolean })[] | null>(null);
  const [addingMany, setAddingMany] = useState(false);

  const query = text.trim().toLowerCase();
  const matches = useMemo(
    () => (query ? OFFERED.filter((k) => k.label.toLowerCase().includes(query) || k.arLabel.includes(query) || k.arShort?.includes(query)) : []),
    [query],
  );
  const name = (a: CardAction) => {
    const k = kindOf(a);
    return locale === 'ar' ? k.arLabel : k.label;
  };
  const has = (f: Found) =>
    actions.some((a) => {
      const k = kindOf(a);
      return k.key === f.kind.key && valueOf(k, a.config).trim().toLowerCase().replace(/\/+$/, '') === f.value.trim().toLowerCase().replace(/\/+$/, '');
    });

  const add = (kind: LinkKind, initial?: string) => {
    setText('');
    setPhone(null);
    setUnknown(false);
    onAdd(kind, initial);
  };
  /** What was typed or pasted: several things, one of them, or an app's name. */
  const take = (raw: string) => {
    setUnknown(false);
    setPhone(null);
    const all = detectMany(raw);
    // Things pasted, not buttons: a number is one, though it makes two.
    const things = new Set(all.map((f) => (f.kind.type === 'CALL' || f.kind.type === 'WHATSAPP' ? `phone:${f.value}` : `${f.kind.key}:${f.value}`))).size;
    if (things >= 2) {
      setMany(all.map((f) => ({ ...f, had: has(f), on: !has(f) })));
      setText('');
      return;
    }
    const found = detectLink(raw);
    if (found && 'phone' in found) return setPhone(found.phone);
    if (found) return add(found.kind, found.value);
    if (matches.length) return add(matches[0]);
    setUnknown(!!raw.trim());
  };
  const addAll = async () => {
    if (!many) return;
    setAddingMany(true);
    try {
      await onAddMany(many.filter((f) => f.on));
      setMany(null);
    } catch {
      // The page's banner says why; the list stays to try again.
    } finally {
      setAddingMany(false);
    }
  };
  const move = (i: number, dir: -1 | 1) => {
    const ids = actions.map((a) => a.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    onReorder(ids);
  };

  if (many) {
    const chosen = many.filter((f) => f.on).length;
    return (
      <section aria-labelledby="links-many" className="space-y-3" data-testid="links-many">
        <div>
          <h3 id="links-many" className="text-md font-semibold text-ink">
            {t('linksPanel.many.title', { count: many.length })}
          </h3>
          <p className="mt-0.5 text-sm text-muted">{t('linksPanel.many.hint')}</p>
        </div>
        <ul className="space-y-1">
          {many.map((f, i) => (
            <li key={`${f.kind.key}-${f.value}`}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 py-1.5">
                <input
                  type="checkbox"
                  checked={f.on}
                  onChange={(e) => setMany((list) => list && list.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))}
                  className="h-5 w-5 shrink-0 accent-[var(--v-accent)]"
                />
                <BrandTile icon={f.kind.icon} color={f.kind.color} size={42} radius={11} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-md font-medium text-ink">{locale === 'ar' ? f.kind.arLabel : f.kind.label}</span>
                  <span dir="ltr" className="block truncate text-start text-sm text-muted rtl:text-right">
                    {f.value}
                  </span>
                </span>
                {f.had && <span className="v-badge v-badge-neutral shrink-0">{t('linksPanel.many.had')}</span>}
              </label>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <button type="button" onClick={() => void addAll()} disabled={!chosen || addingMany} className="v-btn !h-12 flex-1 text-md" data-testid="links-many-add">
            {addingMany && <Icon name="loader" size={15} className="animate-spin" />}
            {t('linksPanel.many.add', { count: chosen })}
          </button>
          <button type="button" onClick={() => setMany(null)} disabled={addingMany} className="v-btn v-btn-ghost !h-12 text-md">
            {t('linksPanel.many.cancel')}
          </button>
        </div>
      </section>
    );
  }

  if (arranging) {
    return (
      <section aria-labelledby="apps-arrange">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 id="apps-arrange" className="text-md font-semibold text-ink">
            {t('appsPart.arrangeTitle')}
          </h3>
          <button type="button" onClick={() => setArranging(false)} className="v-btn text-sm">
            {t('linksPanel.doneArranging')}
          </button>
        </div>
        <ul data-testid="links-list">
          {actions.map((a, i) => (
            <li key={a.id} className="flex min-h-16 items-center gap-3 py-1.5">
              <span className={`flex min-w-0 flex-1 items-center gap-3 ${a.isActive ? '' : 'opacity-45'}`}>
                <BrandTile icon={kindOf(a).icon} color={kindOf(a).color} size={42} radius={11} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-md font-medium text-ink">{name(a)}</span>
                  <span dir="ltr" className="block truncate text-start text-sm text-muted rtl:text-right">
                    {summaryOf(a)}
                  </span>
                </span>
              </span>
              <Toggle on={a.isActive} onChange={() => onToggle(a)} label={t('links.toggleVisibility')} />
              <span className="flex shrink-0">
                <RowButton label={t('links.moveUp')} disabled={i === 0} onClick={() => move(i, -1)}>
                  <Icon name="chevron-down" size={16} className="rotate-180" />
                </RowButton>
                <RowButton label={t('links.moveDown')} disabled={i === actions.length - 1} onClick={() => move(i, 1)}>
                  <Icon name="chevron-down" size={16} />
                </RowButton>
              </span>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  const onCard = new Set(actions.map((a) => kindOf(a).key));
  const toAdd = FIRST_APPS.filter((key) => !onCard.has(key)).map((key) => kindByKey(key)!);

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          take(text);
        }}
      >
        <label className="relative block">
          <span className="sr-only">{t('appsPart.find')}</span>
          <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-muted">
            <Icon name="search" size={17} />
          </span>
          <input
            dir={text ? 'auto' : undefined}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setUnknown(false);
              setPhone(null);
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (!pasted || (!detectLink(pasted) && !detectMany(pasted).length)) return;
              e.preventDefault();
              setText(pasted.trim());
              take(pasted);
            }}
            placeholder={t('appsPart.find')}
            data-testid="link-paste"
            className="v-field !ps-11"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
          />
        </label>
        {phone && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted" role="status">
            <span className="me-1">{t('linksPanel.phoneAs')}</span>
            {(['WHATSAPP', 'CALL'] as const).map((key) => {
              const kind = kindByKey(key)!;
              return (
                <button key={key} type="button" onClick={() => add(kind, phone)} className="flex min-h-11 items-center gap-2 rounded-[13px] bg-elevated ps-1.5 pe-3.5 text-md font-medium text-ink hover:bg-line">
                  <BrandTile icon={kind.icon} color={kind.color} size={32} radius={9} />
                  {locale === 'ar' ? kind.arLabel : kind.label}
                </button>
              );
            })}
          </div>
        )}
        {unknown && (
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-400" role="status">
            {t('appsPart.unknown')}
          </p>
        )}
      </form>

      {query && !phone ? (
        matches.length > 0 && (
          <Grid>
            {matches.map((kind) => (
              <AppTile key={kind.key} kind={kind} label={shortName(kind, locale)} onClick={() => add(kind)} testId={`quick-add-${kind.key}`} />
            ))}
          </Grid>
        )
      ) : (
        <>
          {actions.length > 0 && (
            <section aria-labelledby="apps-on">
              <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
                <h3 id="apps-on" className="text-md font-semibold text-ink">
                  {t('appsPart.on')}
                </h3>
                {actions.length > 1 && (
                  <button type="button" onClick={() => setArranging(true)} className="v-hit text-sm font-medium text-accent" data-testid="apps-arrange">
                    {t('appsPart.arrange')}
                  </button>
                )}
              </div>
              <Grid testId="apps-on-card">
                {actions.map((a) => (
                  <AppTile
                    key={a.id}
                    kind={kindOf(a)}
                    label={shortName(kindOf(a), locale)}
                    title={t('linksPanel.editNamed', { name: name(a) })}
                    state={!a.isActive ? 'hidden' : isUnfinished(a) ? 'unfinished' : 'on'}
                    onClick={() => onEdit(a)}
                  />
                ))}
              </Grid>
            </section>
          )}

          <section aria-labelledby="apps-add">
            <h3 id="apps-add" className="mb-3 text-md font-semibold text-ink">
              {t(actions.length ? 'appsPart.add' : 'appsPart.addFirst')}
            </h3>
            {everything ? (
              <div className="space-y-5">
                {LINK_CATEGORIES.map((cat) => {
                  const kinds = OFFERED.filter((k) => k.category === cat);
                  return (
                    <div key={cat}>
                      <p className="mb-2.5 text-sm text-muted">{t(`platformPicker.categories.${cat}`)}</p>
                      <Grid>
                        {kinds.map((kind) => (
                          <AppTile key={kind.key} kind={kind} label={shortName(kind, locale)} onClick={() => add(kind)} testId={`quick-add-${kind.key}`} />
                        ))}
                      </Grid>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Grid>
                {toAdd.map((kind) => (
                  <AppTile key={kind.key} kind={kind} label={shortName(kind, locale)} onClick={() => add(kind)} testId={`quick-add-${kind.key}`} />
                ))}
                <button type="button" onClick={() => setEverything(true)} className="flex min-w-0 flex-col items-center gap-1.5" data-testid="apps-more">
                  <span className="flex h-14 w-14 items-center justify-center rounded-[14px] bg-elevated text-ink">
                    <Icon name="dots" size={22} />
                  </span>
                  <span className="max-w-full truncate text-sm text-ink">{t('appsPart.more')}</span>
                </button>
              </Grid>
            )}
          </section>

          <button type="button" onClick={onPayments} className="flex min-h-[60px] w-full items-center gap-3 rounded-[18px] bg-elevated px-4 text-start transition-colors hover:bg-line" data-testid="apps-payments">
            <span className="flex gap-1.5" aria-hidden>
              {['instapay', 'vodafone-cash'].map((b) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={b} src={`/brands/${b}.png`} alt="" className="h-9 w-9 rounded-[10px] bg-white object-contain p-0.5" />
              ))}
            </span>
            <span className="min-w-0 flex-1 text-md font-medium text-ink">{t('appsPart.payments')}</span>
            <Icon name="arrow" size={15} className="shrink-0 text-faint rtl:rotate-180" />
          </button>
        </>
      )}
    </div>
  );
}

export function Grid({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <div className="grid grid-cols-4 gap-x-1 gap-y-4" data-testid={testId}>
      {children}
    </div>
  );
}

/** One app: its logo, its name, and a tick when it is on the card. */
export function AppTile({
  kind,
  label,
  title,
  state,
  pressed,
  onClick,
  testId,
}: {
  kind: Pick<LinkKind, 'icon' | 'color'>;
  label: string;
  /** What a tap does, when it is more than the name. */
  title?: string;
  state?: 'on' | 'hidden' | 'unfinished';
  pressed?: boolean;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={title} title={title} aria-pressed={pressed} data-testid={testId} className="group flex min-w-0 flex-col items-center gap-1.5">
      <span className="relative transition-transform group-active:scale-95">
        <span className={`block ${state === 'hidden' ? 'opacity-35' : ''}`}>
          <BrandTile icon={kind.icon} color={kind.color} size={56} radius={14} />
        </span>
        {state && (
          <span
            aria-hidden
            className={`absolute -end-2 -top-2 flex h-[23px] w-[23px] items-center justify-center rounded-full ring-[3px] ring-surface ${
              state === 'unfinished' ? 'bg-amber-500 text-white' : state === 'hidden' ? 'bg-elevated text-muted' : 'bg-ink text-surface'
            }`}
          >
            <Icon name={state === 'on' ? 'check' : state === 'hidden' ? 'eye-off' : 'edit'} size={12} />
          </span>
        )}
      </span>
      <span className="max-w-full truncate text-sm text-ink">{label}</span>
    </button>
  );
}

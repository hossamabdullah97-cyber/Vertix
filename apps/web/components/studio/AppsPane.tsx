'use client';

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { BrandTile } from '@/components/brand/BrandTile';
import { useLocale } from '@/components/i18n/LanguageProvider';
import type { CardAction } from '@/lib/client';
import {
  detectLink,
  detectMany,
  FIRST_APPS,
  kindByKey,
  kindOf,
  LINK_CATEGORIES,
  LINK_KINDS,
  shortName,
  valueOf,
  type Found,
  type LinkKind,
} from '@/lib/link-kinds';
import { ListRow, Rows } from './steps';

/** The card's own "Save the number" is always there, so it is not offered as one more app. */
const OFFERED = LINK_KINDS.filter((k) => k.key !== 'SAVE_CONTACT');

/** What an app holds, as its row says it. */
const heldBy = (a: CardAction) => valueOf(kindOf(a), a.config);

/** The apps on the card, one under another: a press changes one, the button adds to them. */
export function AccountsPane({ actions, onEdit, onPick }: { actions: CardAction[]; onEdit: (a: CardAction) => void; onPick: () => void }) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  return (
    <div className="space-y-4">
      {actions.length ? (
        <Rows testId="apps-rows">
          {actions.map((a) => {
            const kind = kindOf(a);
            const name = locale === 'ar' ? (kind.arShort ?? kind.arLabel) : kind.label;
            return (
              <ListRow
                key={a.id}
                testId={`app-${kind.key}`}
                label={t('linksPanel.editNamed', { name })}
                onOpen={() => onEdit(a)}
                lead={
                  <span className={a.isActive ? undefined : 'opacity-35'}>
                    <BrandTile icon={kind.icon} color={kind.color} size={42} radius={12} />
                  </span>
                }
                title={name}
                now={a.isActive ? heldBy(a) || undefined : t('steps.hidden')}
                ltr={a.isActive}
                word={<span className="text-sm font-medium text-muted">{t('steps.edit')}</span>}
              />
            );
          })}
        </Rows>
      ) : (
        <p className="text-md text-muted">{t('steps.noApps')}</p>
      )}
      <button type="button" onClick={onPick} className="v-btn v-btn-ghost !h-[52px] w-full text-md !text-accent" data-testid="apps-add">
        <Icon name="plus" size={17} /> {t('steps.addApp')}
      </button>
    </div>
  );
}

/**
 * The apps to add, by their own logos. One box over them finds an app by its
 * name or takes whatever is pasted (a link, a number, a whole bio).
 */
export function PickPane({
  actions,
  onAdd,
  onAddMany,
  onPayments,
}: {
  actions: CardAction[];
  /** An app picked, with a value to start from when one was pasted. */
  onAdd: (kind: LinkKind, initial?: string) => void;
  onAddMany: (items: Found[]) => Promise<void>;
  /** Where payment addresses are kept, which are not links like these. */
  onPayments: () => void;
}) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const [text, setText] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [everything, setEverything] = useState(false);
  // A paste of several: what was found, each ticked unless the card has it already.
  const [many, setMany] = useState<(Found & { on: boolean; had: boolean })[] | null>(null);
  const [addingMany, setAddingMany] = useState(false);

  const query = text.trim().toLowerCase();
  const matches = useMemo(
    () => (query ? OFFERED.filter((k) => k.label.toLowerCase().includes(query) || k.arLabel.includes(query) || k.arShort?.includes(query)) : []),
    [query],
  );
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

  const on = new Set(actions.map((a) => kindOf(a).key));
  const first = FIRST_APPS.map((key) => kindByKey(key)!);
  const tile = (kind: LinkKind) => (
    <AppTile key={kind.key} kind={kind} label={shortName(kind, locale === 'ar' ? 'ar' : 'en')} state={on.has(kind.key) ? 'on' : undefined} onClick={() => add(kind)} testId={`add-${kind.key}`} />
  );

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
        matches.length > 0 && <Grid testId="apps-found">{matches.map(tile)}</Grid>
      ) : (
        <>
          <Grid testId="apps-first">{first.map(tile)}</Grid>
          {everything ? (
            LINK_CATEGORIES.map((cat) => {
              const kinds = OFFERED.filter((k) => k.category === cat && !first.includes(k));
              return (
                kinds.length > 0 && (
                  <div key={cat}>
                    <p className="mb-3 text-sm text-muted">{t(`platformPicker.categories.${cat}`)}</p>
                    <Grid>{kinds.map(tile)}</Grid>
                  </div>
                )
              );
            })
          ) : (
            <button type="button" onClick={() => setEverything(true)} className="v-btn v-btn-ghost !h-[52px] w-full text-md" data-testid="apps-more">
              {t('appsPart.moreApps')}
            </button>
          )}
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

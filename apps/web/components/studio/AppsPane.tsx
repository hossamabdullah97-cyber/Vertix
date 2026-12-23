'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { accountProblem, APP_HOME, isAccount, isLink, valueFromPaste } from '@/lib/accounts';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { BrandTile } from '@/components/brand/BrandTile';
import { useLocale } from '@/components/i18n/LanguageProvider';
import type { CardAction } from '@/lib/client';
import {
  detectLink,
  detectMany,
  FIRST_APPS,
  handlePrefix,
  inputOf,
  kindByKey,
  kindOf,
  LINK_CATEGORIES,
  LINK_KINDS,
  valueOf,
  valueProblem,
  type Found,
  type LinkKind,
} from '@/lib/link-kinds';

/** The card's own "Save the number" is always there, so it is not offered as one more app. */
const OFFERED = LINK_KINDS.filter((k) => k.key !== 'SAVE_CONTACT');

/** Rows shown before "More apps". */
const FIRST_SHOWN = 8;
type Row = { id: string; kind: LinkKind; action?: CardAction };

/**
 * The card's apps as a plain form: each has its own line to write the number
 * or username in, and only those written show on the card. One box over them
 * finds an app by its name or takes whatever is pasted (a link, a number, a
 * whole bio).
 */
export function AppsPane({
  actions,
  onAdd,
  onAddMany,
  onSave,
  onRemove,
  onEdit,
  onMore,
  onPayments,
}: {
  actions: CardAction[];
  /** An app picked, with a value to start from when one was pasted. */
  onAdd: (kind: LinkKind, initial?: string) => void;
  onAddMany: (items: Found[]) => Promise<void>;
  /** A row's value, made into an app or changed in the one it holds. */
  onSave: (kind: LinkKind, value: string, action?: CardAction) => Promise<void>;
  onRemove: (a: CardAction) => void;
  /** An app's finer choices (a first message, hiding it). */
  onEdit: (a: CardAction) => void;
  /** Help to find the account of an app not on the card yet. */
  onMore: (kind: LinkKind) => void;
  /** Where payment addresses are kept, which are not links like these. */
  onPayments: () => void;
}) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const [text, setText] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [everything, setEverything] = useState(false);
  // Where each row stands, kept while the page is open: a row filled in does not jump away.
  const places = useRef<string[]>([]);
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

  const row = (r: Row) => (
    <AppRow
      key={r.id}
      kind={r.kind}
      action={r.action}
      name={locale === 'ar' ? (r.kind.arShort ?? r.kind.arLabel) : r.kind.label}
      onSave={(value) => onSave(r.kind, value, r.action)}
      onRemove={() => r.action && onRemove(r.action)}
      onMore={() => (r.action ? onEdit(r.action) : onMore(r.kind))}
    />
  );
  // The row an app has: its kind's own for the first of each, so filling an empty row keeps it (and the keyboard) in place.
  const rows: Row[] = [];
  const taken = new Set<string>();
  for (const a of actions) {
    const kind = kindOf(a);
    rows.push({ id: taken.has(kind.key) ? a.id : kind.key, kind, action: a });
    taken.add(kind.key);
  }
  for (const key of FIRST_APPS) if (!taken.has(key)) rows.push({ id: key, kind: kindByKey(key)! });
  const placed = places.current;
  for (const x of rows) if (!placed.includes(x.id)) placed.push(x.id);
  rows.sort((a, b) => placed.indexOf(a.id) - placed.indexOf(b.id));
  const found = query ? matches.map((kind) => rows.find((x) => x.id === kind.key) ?? { id: kind.key, kind }) : [];
  const shown = everything ? rows : rows.filter((x, n) => x.action || n < Math.max(FIRST_SHOWN, actions.length));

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
        found.length > 0 && <div data-testid="apps-found">{found.map(row)}</div>
      ) : (
        <>
          <div data-testid="apps-rows">{shown.map(row)}</div>
          {everything ? (
            LINK_CATEGORIES.map((cat) => {
              const kinds = OFFERED.filter((k) => k.category === cat && !rows.some((x) => x.id === k.key));
              return (
                kinds.length > 0 && (
                  <div key={cat}>
                    <p className="mb-1 text-sm text-muted">{t(`platformPicker.categories.${cat}`)}</p>
                    {kinds.map((kind) => row({ id: kind.key, kind }))}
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

/** One app's line: saved as it is left, emptied to take the app off the card. */
function AppRow({ kind, action, name, onSave, onRemove, onMore }: { kind: LinkKind; action?: CardAction; name: string; onSave: (value: string) => Promise<void>; onRemove: () => void; onMore: () => void }) {
  const { t } = useTranslation('cardEditor');
  const errorId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const stored = action ? valueOf(kind, action.config) : '';
  const value = draft ?? stored;
  const input = inputOf(kind);
  const account = isAccount(kind.key) ? kind.key : null;
  const wrong = account && value.trim() ? accountProblem(account, value) : null;
  const missing = value.trim() ? valueProblem(kind, value) : null;
  const problem = wrong ? t(`accounts.problem.${wrong}`) : missing ? t(`composer.problems.${missing}`) : null;

  const done = async () => {
    if (draft === null || busy) return;
    const v = isLink(draft.trim()) ? valueFromPaste(kind, draft) : draft.trim();
    if (v === stored.trim()) return setDraft(null);
    if (!v) {
      setDraft(null);
      return onRemove();
    }
    setDraft(v);
    setChecked(true);
    if ((account && accountProblem(account, v)) || valueProblem(kind, v)) return;
    setBusy(true);
    try {
      await onSave(v);
      setDraft(null);
    } catch {
      // The page's banner says why; what was written stays to try again.
    } finally {
      setBusy(false);
    }
  };
  const help = !action && account && APP_HOME[account];
  return (
    <div className="py-[7px]" data-testid={`app-${kind.key}`}>
      <div className="flex items-center gap-3">
        <span className={action && !action.isActive ? 'opacity-35' : undefined}>
          <BrandTile icon={kind.icon} color={kind.color} size={50} radius={13} />
        </span>
        {input === 'none' ? (
          <span className="min-w-0 flex-1 truncate text-md text-ink">{name}</span>
        ) : (
          <label dir="ltr" className={`flex h-[54px] min-w-0 flex-1 items-center overflow-hidden rounded-[15px] bg-elevated ring-inset focus-within:ring-2 focus-within:ring-accent ${checked && problem ? 'ring-1 ring-red-600/70' : ''}`}>
            {input === 'handle' && <span className="max-w-[55%] shrink-0 select-none truncate ps-4 text-sm text-muted">{handlePrefix(kind)}</span>}
            <input
              aria-label={name}
              value={value}
              onChange={(e) => (setDraft(e.target.value), setChecked(false))}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                const mine = valueFromPaste(kind, text);
                if (mine === text.trim()) return;
                e.preventDefault();
                setDraft(mine);
              }}
              onBlur={() => void done()}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              placeholder={input === 'handle' ? t('composer.placeholders.handle') : name}
              inputMode={input === 'phone' ? 'tel' : input === 'email' ? 'email' : input === 'url' ? 'url' : 'text'}
              autoComplete={input === 'phone' ? 'tel' : input === 'email' ? 'email' : 'off'}
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
              dir={input === 'place' || (!value && input !== 'handle') ? 'auto' : 'ltr'}
              aria-invalid={(checked && !!problem) || undefined}
              aria-describedby={checked && problem ? errorId : undefined}
              className={`h-full min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-md placeholder:text-muted ${input === 'handle' ? 'pe-3 ps-0.5' : 'px-4'} ${!value && input !== 'handle' ? 'rtl:text-right' : ''}`}
            />
          </label>
        )}
        {busy ? (
          <span className="flex h-11 w-9 shrink-0 items-center justify-center text-muted">
            <Icon name="loader" size={17} className="animate-spin" />
          </span>
        ) : action || help ? (
          <button type="button" onClick={onMore} aria-label={t(action ? 'linksPanel.editNamed' : 'accounts.dontKnowNamed', { name })} className={`flex h-11 w-9 shrink-0 items-center justify-center rounded-[12px] ${action ? 'text-ink' : 'text-muted'} hover:bg-elevated`}>
            <Icon name={action ? (action.isActive ? 'dots' : 'eye-off') : 'help'} size={19} />
          </button>
        ) : (
          <span className="w-9 shrink-0" />
        )}
      </div>
      {checked && problem && (
        <p id={errorId} className="ms-[62px] mt-1 text-sm text-red-600 dark:text-red-400">
          {problem}
        </p>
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

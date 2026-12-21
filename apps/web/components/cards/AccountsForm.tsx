'use client';

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import type { CardAction } from '@/lib/client';
import { ACCOUNT_KEYS, APP_HOME, accountKind, accountProblem, checkUrl, readPasted, type AccountKey } from '@/lib/accounts';
import { handlePrefix, kindOf, valueOf } from '@/lib/link-kinds';
import { BrandBubble } from './LinkComposer';

/** One row's change, for the page to make: a new button, a changed one, or one removed (emptied). */
export type AccountChange = { key: AccountKey; value: string; action?: CardAction };

/**
 * The card's accounts in one form: a row per network most cards carry. Each
 * is filled whichever way the owner can: by typing the username, by pasting
 * the link the app's own "Copy link" gives (one tap: Paste), or, not knowing
 * it, by opening the app at their profile to copy it there. "Check" opens
 * what was entered, so a mistyped name is seen before it is saved. One Save
 * for them all.
 */
export function AccountsForm({
  actions,
  onSave,
  onMore,
}: {
  actions: CardAction[];
  onSave: (changes: AccountChange[]) => Promise<void>;
  /** Anything not in the list (a booking page, a file…), from every kind. */
  onMore: () => void;
}) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  // What the card has now, per row: the first button of that network.
  const existing = useMemo(() => {
    const map: Partial<Record<AccountKey, CardAction>> = {};
    for (const a of actions) {
      const key = kindOf(a).key as AccountKey;
      if ((ACCOUNT_KEYS as readonly string[]).includes(key) && !map[key]) map[key] = a;
    }
    return map;
  }, [actions]);
  const [values, setValues] = useState<Record<AccountKey, string>>(() => {
    const v = {} as Record<AccountKey, string>;
    for (const key of ACCOUNT_KEYS) v[key] = existing[key] ? valueOf(accountKind(key), existing[key]!.config) : '';
    return v;
  });
  const [notes, setNotes] = useState<Partial<Record<AccountKey, string>>>({});
  const [open, setOpen] = useState<AccountKey | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (key: AccountKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setNotes((n) => ({ ...n, [key]: undefined }));
  };

  /** One tap: whatever the phone copied (the app's Copy link), read into this row. */
  const paste = async (key: AccountKey) => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      // No clipboard reading here (or it was refused): the field takes a long-press paste.
      setNotes((n) => ({ ...n, [key]: t('accounts.pasteBlocked') }));
      document.getElementById(`account-${key}`)?.focus();
      return;
    }
    const read = readPasted(key, text);
    if (!read) return setNotes((n) => ({ ...n, [key]: t('accounts.pasteEmpty') }));
    if ('other' in read) {
      const name = locale === 'ar' ? read.other.arLabel : read.other.label;
      return setNotes((n) => ({ ...n, [key]: t('accounts.pasteOther', { name }) }));
    }
    set(key, read.value);
  };

  const changes: AccountChange[] = ACCOUNT_KEYS.flatMap((key) => {
    const value = values[key].trim();
    const before = existing[key] ? valueOf(accountKind(key), existing[key]!.config) : '';
    return value === before.trim() ? [] : [{ key, value, action: existing[key] }];
  });
  const problems = ACCOUNT_KEYS.filter((key) => accountProblem(key, values[key]));

  return (
    <div className="space-y-3" data-testid="accounts-form">
      <p className="text-sm text-muted">{t('accounts.intro')}</p>
      <ul className="space-y-2.5">
        {ACCOUNT_KEYS.map((key) => {
          const kind = accountKind(key);
          const name = locale === 'ar' ? kind.arLabel : kind.label;
          const value = values[key];
          const problem = accountProblem(key, value);
          const check = checkUrl(key, value);
          const prefix = key === 'WEBSITE' ? '' : handlePrefix(kind);
          const home = APP_HOME[key];
          return (
            <li key={key} className="rounded-xl p-3 ring-1 ring-inset ring-line" data-testid={`account-${key}`}>
              <label htmlFor={`account-${key}`} className="mb-2 flex items-center gap-2 text-sm font-medium text-ink">
                <BrandBubble kind={kind} size={26} />
                {name}
              </label>
              <div className="flex items-stretch gap-1.5">
                <div className={`flex min-w-0 flex-1 items-center rounded-lg ring-1 ring-inset focus-within:ring-accent ${problem ? 'ring-red-500/70' : 'ring-line-strong'}`} dir="ltr">
                  {prefix && <span className="shrink-0 ps-2.5 font-mono text-2xs text-faint">{prefix}</span>}
                  <input
                    id={`account-${key}`}
                    dir="ltr"
                    value={value}
                    onChange={(e) => set(key, e.target.value)}
                    placeholder={key === 'WEBSITE' ? 'yoursite.com' : t('accounts.username')}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode={key === 'WEBSITE' ? 'url' : 'text'}
                    aria-invalid={!!problem}
                    aria-describedby={`account-${key}-note`}
                    className="h-11 min-w-0 flex-1 bg-transparent px-2 text-sm text-ink outline-none placeholder:text-faint"
                  />
                </div>
                <button type="button" onClick={() => void paste(key)} className="v-btn v-btn-ghost !h-11 shrink-0 !px-3 text-xs" aria-label={t('accounts.pasteNamed', { name })} data-testid={`account-${key}-paste`}>
                  <Icon name="copy" size={14} />
                  <span className="hidden min-[380px]:inline">{t('accounts.paste')}</span>
                </button>
                <a
                  href={check ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  aria-disabled={!check}
                  aria-label={t('accounts.checkNamed', { name })}
                  onClick={(e) => !check && e.preventDefault()}
                  className={`v-btn v-btn-ghost !h-11 shrink-0 !px-3 text-xs ${check ? '' : 'pointer-events-none opacity-40'}`}
                  data-testid={`account-${key}-check`}
                >
                  <Icon name="external-link" size={14} />
                  <span className="hidden min-[380px]:inline">{t('accounts.check')}</span>
                </a>
              </div>
              <p id={`account-${key}-note`} className="mt-1.5 text-xs" role={problem || notes[key] ? 'status' : undefined}>
                {problem ? (
                  <span className="text-red-600 dark:text-red-400">{t(`accounts.problem.${problem}`)}</span>
                ) : notes[key] ? (
                  <span className="text-amber-700 dark:text-amber-400">{notes[key]}</span>
                ) : home ? (
                  <button type="button" onClick={() => setOpen(open === key ? null : key)} className="font-medium text-accent hover:underline" aria-expanded={open === key}>
                    {t('accounts.dontKnow')}
                  </button>
                ) : null}
              </p>
              {home && open === key && (
                <div className="mt-2 rounded-lg bg-elevated px-3 py-2.5 text-xs leading-relaxed text-muted">
                  <p>{t(key === 'FACEBOOK' || key === 'LINKEDIN' ? 'accounts.howMe' : 'accounts.how', { name })}</p>
                  <a href={home} target="_blank" rel="noreferrer" className="v-btn mt-2 !h-9 text-xs" data-testid={`account-${key}-open`}>
                    <Icon name="external-link" size={13} />
                    {t('accounts.openApp', { name })}
                  </a>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onMore} className="text-sm font-medium text-accent hover:underline">
        {t('accounts.more')}
      </button>
      <div className="sticky bottom-0 -mx-5 border-t border-line bg-surface px-5 pb-1 pt-3">
        <button
          type="button"
          disabled={saving || !changes.length || problems.length > 0}
          onClick={async () => {
            setSaving(true);
            try {
              await onSave(changes);
            } finally {
              setSaving(false);
            }
          }}
          className="v-btn !h-12 w-full text-sm"
          data-testid="accounts-save"
        >
          <Icon name={saving ? 'loader' : 'check'} size={15} className={saving ? 'animate-spin' : undefined} />
          {problems.length ? t('accounts.fixFirst') : t('accounts.save')}
        </button>
      </div>
    </div>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { ImageUpload } from '@/components/ImageUpload';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { Sheet } from '@/components/ui/Sheet';
import type { CardAction } from '@/lib/client';
import { ACCOUNT_KEYS, APP_HOME, FIRST_ACCOUNTS, checkUrl, type AccountKey } from '@/lib/accounts';
import { formProblem, formProblems, isEmptyPlan, placePaste, planForm, readForm, type FormKey, type FormPlan, type FormValues, type LinkKey } from '@/lib/card-form';
import { configFor, kindByKey, summaryOf, type Found } from '@/lib/link-kinds';
import { BrandBubble } from './LinkComposer';

export type CardFormSave = FormPlan & { others: Found[] };
/** Where the form opens: at a field, ready to type in it, or only showing it. */
export type CardFormAt = { key?: FormKey; type?: boolean };

const isAccount = (key: string): key is AccountKey => (ACCOUNT_KEYS as readonly string[]).includes(key);
const fieldId = (key: FormKey) => (isAccount(key) ? `account-${key}` : `form-${key}`);

/**
 * Everything about the person on the card in one form: photo, name, number,
 * accounts and a few lines, filled from top to bottom and saved with one tap.
 * A number is written once for calls and WhatsApp; a link pasted anywhere
 * goes to the row it belongs to. Closing it with something unsaved asks first.
 */
export function CardForm({
  at,
  onClose,
  ...form
}: {
  /** Null while closed. */
  at: CardFormAt | null;
  onClose: () => void;
} & Omit<BodyProps, 'at' | 'dirty' | 'asking' | 'onKeep' | 'onDiscard'>) {
  const { t } = useTranslation('cardEditor');
  const dirty = useRef(false);
  const [asking, setAsking] = useState(false);
  const close = () => {
    setAsking(false);
    dirty.current = false;
    onClose();
  };
  return (
    <Sheet open={at !== null} onClose={() => (dirty.current ? setAsking(true) : close())} closeLabel={t('templates.close')} title={t('form.title')}>
      {at && <Body {...form} at={at} dirty={dirty} asking={asking} onKeep={() => setAsking(false)} onDiscard={close} />}
    </Sheet>
  );
}

type BodyProps = {
  at: CardFormAt;
  vcard: Record<string, string>;
  actions: CardAction[];
  about: string;
  onPhoto: (url: string) => void;
  onCover: (url: string) => void;
  onColors: (colors: string[]) => void;
  /** Makes the changes; the form stays, with what was typed, if they fail. */
  onSave: (save: CardFormSave) => Promise<void>;
  /** A button the form has no row for, from every kind. */
  onMore: () => void;
  /** Whether what was typed is not saved yet, for the sheet to ask before closing. */
  dirty: React.RefObject<boolean>;
  asking: boolean;
  onKeep: () => void;
  onDiscard: () => void;
};

type Note = { text: string; good?: boolean };

function Body({ at, vcard, actions, about, onPhoto, onCover, onColors, onSave, onMore, dirty, asking, onKeep, onDiscard }: BodyProps) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  // What the card has now, read again after each save so a second try only makes what is still missing.
  const { values: before, buttons } = useMemo(() => readForm(vcard, actions, about), [vcard, actions, about]);
  const [values, setValues] = useState<FormValues>(before);
  const [others, setOthers] = useState<Found[]>([]);
  const [notes, setNotes] = useState<Partial<Record<LinkKey, Note>>>({});
  // The row last typed in, which alone carries its help, so the list stays short.
  const [active, setActive] = useState<AccountKey | null>(null);
  const [help, setHelp] = useState(false);
  const [all, setAll] = useState(false);
  // Problems are said once a field is left, not while its first letters are typed.
  const [left, setLeft] = useState<Partial<Record<LinkKey, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  const plan = planForm(before, values, buttons, vcard);
  const changed = !isEmptyPlan(plan) || others.length > 0;
  const problems = formProblems(values);
  useEffect(() => {
    dirty.current = changed;
  }, [changed, dirty]);

  // Opened from a part of the card: that field, in the middle of the sheet once it has risen.
  useEffect(() => {
    if (!at.key) return;
    const id = setTimeout(() => {
      const el = document.getElementById(fieldId(at.key!));
      el?.scrollIntoView({ block: 'center' });
      if (at.type) el?.focus({ preventScroll: true });
    }, 240);
    return () => clearTimeout(id);
  }, [at]);

  const nameOf = (key: string) => {
    const kind = kindByKey(key)!;
    return locale === 'ar' ? kind.arLabel : kind.label;
  };
  const list = (keys: string[]) => keys.map(nameOf).join(locale === 'ar' ? '، ' : ', ');

  const set = (key: FormKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setNotes((n) => ({ ...n, [key]: undefined }));
  };

  /** Puts what was pasted where it belongs; false when it is plain text for the field itself. */
  const place = (key: LinkKey, text: string): boolean => {
    const placed = placePaste(text, key, values);
    if (!placed) return false;
    setValues((v) => ({ ...v, ...placed.values }));
    if (placed.elsewhere.some((k) => isAccount(k) && !FIRST_ACCOUNTS.includes(k))) setAll(true);
    // Not one the card has, nor one found here already.
    const goesTo = (o: Found) => summaryOf({ type: o.kind.type, config: configFor(o.kind, o.value) }).toLowerCase();
    const fresh = placed.others.filter((o) => !actions.some((a) => summaryOf(a).toLowerCase() === goesTo(o)));
    setOthers((had) => [...had, ...fresh.filter((o) => !had.some((h) => h.kind.key === o.kind.key && h.value === o.value))]);
    const moved = [...placed.elsewhere, ...fresh.map((o) => o.kind.key)];
    setNotes((n) => ({
      ...n,
      [key]: moved.length
        ? { text: t('form.placed', { names: list(moved) }), good: true }
        : placed.taken.length
          ? { text: t('form.taken', { names: list(placed.taken) }) }
          : undefined,
    }));
    return true;
  };

  /** One tap: whatever the phone copied (the app's Copy link), put where it belongs. */
  const paste = async (key: AccountKey) => {
    setActive(key);
    let text = '';
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      // No clipboard reading here (or it was refused): the field takes a long-press paste.
      setNotes((n) => ({ ...n, [key]: { text: t('accounts.pasteBlocked') } }));
      document.getElementById(fieldId(key))?.focus();
      return;
    }
    if (place(key, text)) return;
    if (!text || /\s/.test(text)) return setNotes((n) => ({ ...n, [key]: { text: t('accounts.pasteEmpty') } }));
    set(key, text.replace(/^@/, ''));
  };

  /** `then` is where to go once it is saved, instead of back to the card. */
  const save = async (then?: () => void) => {
    if (saving) return;
    onKeep();
    if (problems.length) {
      setLeft(Object.fromEntries(problems.map((k) => [k, true])));
      if (problems.some((k) => isAccount(k) && !FIRST_ACCOUNTS.includes(k))) setAll(true);
      requestAnimationFrame(() => document.getElementById(fieldId(problems[0]))?.focus());
      return;
    }
    if (!changed) {
      onDiscard();
      return then?.();
    }
    setSaving(true);
    setFailed('');
    try {
      await onSave({ ...plan, others });
      onDiscard();
      then?.();
    } catch (e) {
      setFailed((e as Error).message);
      setSaving(false);
    }
  };

  // Enter goes to the next field, as the keyboard's "next" says, and saves from the last.
  const onEnter = (e: React.KeyboardEvent<HTMLFormElement>) => {
    const el = e.target as HTMLElement;
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || el.tagName !== 'INPUT' || (el as HTMLInputElement).type === 'checkbox') return;
    e.preventDefault();
    const fields = Array.from(formRef.current!.querySelectorAll<HTMLElement>('input:not([type=file]):not([type=checkbox]), textarea')).filter((f) => f.offsetParent !== null);
    const next = fields[fields.indexOf(el) + 1];
    if (next) next.focus();
    else void save();
  };

  const say = (key: LinkKey) => {
    const problem = left[key] ? formProblem(key, values) : null;
    if (!problem) return null;
    return isAccount(key) ? t(`accounts.problem.${problem}`) : t(`composer.problems.${problem}`);
  };

  const text = (key: Exclude<FormKey, LinkKey | 'about'>, label: string, placeholder: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="min-w-0">
      <label htmlFor={fieldId(key)} className="mb-1 block text-sm font-medium text-ink">
        {label}
      </label>
      <input id={fieldId(key)} className="v-field" value={values[key]} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} enterKeyHint="next" {...more} />
    </div>
  );

  const contact = (key: 'CALL' | 'WHATSAPP' | 'EMAIL', label: string, placeholder: string) => {
    const error = say(key);
    const note = notes[key];
    return (
      <div>
        <label htmlFor={fieldId(key)} className="mb-1 block text-sm font-medium text-ink">
          {label}
        </label>
        <input
          id={fieldId(key)}
          dir="ltr"
          className="v-field tabular rtl:text-right"
          value={values[key]}
          onChange={(e) => set(key, e.target.value)}
          onPaste={(e) => place(key, e.clipboardData.getData('text')) && e.preventDefault()}
          onBlur={() => setLeft((l) => ({ ...l, [key]: true }))}
          placeholder={placeholder}
          inputMode={key === 'EMAIL' ? 'email' : 'tel'}
          autoComplete={key === 'EMAIL' ? 'email' : key === 'CALL' ? 'tel' : 'off'}
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="next"
          aria-invalid={!!error || undefined}
          aria-describedby={`${fieldId(key)}-note`}
        />
        <Said id={`${fieldId(key)}-note`} error={error} note={note} />
      </div>
    );
  };

  const shown = ACCOUNT_KEYS.filter((key) => all || FIRST_ACCOUNTS.includes(key) || !!before[key] || !!values[key]);
  const hidden = ACCOUNT_KEYS.filter((key) => !shown.includes(key));

  return (
    <form
      ref={formRef}
      noValidate
      onKeyDown={onEnter}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-6"
      data-testid="card-form"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5">
          <Picture label={t('profile.avatarLabel')} change={t('phoneFace.changePhoto')} shape="circle" value={vcard.avatar ?? ''} onChange={onPhoto} onColors={onColors} />
          <Picture label={t('phoneFace.cover')} change={t('phoneFace.changeCover')} shape="wide" value={vcard.coverImage ?? ''} onChange={onCover} onColors={onColors} />
        </div>
        {text('fullName', t('profile.fullName'), t('profile.fullNamePlaceholder'), { autoComplete: 'name' })}
        <div className="grid grid-cols-2 gap-2.5">
          {text('title', t('profile.jobTitle'), t('profile.jobTitlePlaceholder'), { autoComplete: 'organization-title' })}
          {text('company', t('profile.company'), t('profile.companyPlaceholder'), { autoComplete: 'organization' })}
        </div>
      </div>

      <div className="space-y-4">
        <div>
          {contact('CALL', t('form.mobile'), '0100 123 4567')}
          <label className="mt-1 flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-sm text-muted">
            <input
              type="checkbox"
              checked={values.sameWhatsapp}
              onChange={(e) => {
                const same = e.target.checked;
                setValues((v) => ({ ...v, sameWhatsapp: same }));
              }}
              className="h-5 w-5 rounded accent-[var(--v-accent)]"
              data-testid="form-same-whatsapp"
            />
            {t('form.sameWhatsapp')}
          </label>
          {!values.sameWhatsapp && <div className="mt-1">{contact('WHATSAPP', t('form.whatsapp'), '0100 123 4567')}</div>}
        </div>
        {contact('EMAIL', t('profile.email'), 'name@company.com')}
      </div>

      <section aria-labelledby="form-accounts">
        <h3 id="form-accounts" className="text-sm font-medium text-ink">
          {t('form.accounts')}
        </h3>
        <p className="mb-2.5 mt-0.5 text-xs text-muted">{t('form.accountsHint')}</p>
        <ul className="space-y-2">
          {shown.map((key) => {
            const name = nameOf(key);
            const value = values[key];
            const error = say(key);
            const check = checkUrl(key, value);
            const home = APP_HOME[key];
            const showHelp = active === key && !value.trim() && !!home;
            return (
              <li key={key} data-testid={`account-${key}`}>
                <div className={`flex h-12 items-center rounded-xl ps-2.5 ring-1 ring-inset focus-within:ring-2 focus-within:ring-accent ${error ? 'ring-red-500/70' : 'ring-line-strong'}`}>
                  <BrandBubble kind={kindByKey(key)!} size={28} />
                  <label htmlFor={fieldId(key)} className="sr-only">
                    {name}
                  </label>
                  <input
                    id={fieldId(key)}
                    dir={value ? 'ltr' : undefined}
                    value={value}
                    onChange={(e) => set(key, e.target.value)}
                    onPaste={(e) => place(key, e.clipboardData.getData('text')) && e.preventDefault()}
                    onFocus={() => {
                      if (active !== key) setHelp(false);
                      setActive(key);
                    }}
                    onBlur={() => setLeft((l) => ({ ...l, [key]: true }))}
                    placeholder={key === 'WEBSITE' ? `${name}: yoursite.com` : name}
                    autoComplete={key === 'WEBSITE' ? 'url' : 'off'}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    inputMode={key === 'WEBSITE' ? 'url' : 'text'}
                    aria-invalid={!!error || undefined}
                    aria-describedby={`${fieldId(key)}-note`}
                    className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm text-ink outline-none placeholder:text-faint rtl:text-right"
                  />
                  {check ? (
                    <a href={check} target="_blank" rel="noreferrer" aria-label={t('accounts.checkNamed', { name })} className={ROW_BTN} data-testid={`account-${key}-check`}>
                      <Icon name="external-link" size={14} />
                      {t('accounts.check')}
                    </a>
                  ) : value ? null : (
                    <button type="button" onClick={() => void paste(key)} aria-label={t('accounts.pasteNamed', { name })} className={ROW_BTN} data-testid={`account-${key}-paste`}>
                      <Icon name="copy" size={14} />
                      {t('accounts.paste')}
                    </button>
                  )}
                </div>
                <Said id={`${fieldId(key)}-note`} error={error} note={notes[key]} />
                {showHelp && (
                  <div className="mt-1 text-xs">
                    <button type="button" onClick={() => setHelp(!help)} className="min-h-9 font-medium text-accent hover:underline" aria-expanded={help}>
                      {t('accounts.dontKnow')}
                    </button>
                    {help && (
                      <div className="mb-1 rounded-lg bg-elevated px-3 py-2.5 leading-relaxed text-muted">
                        <p>{t(key === 'FACEBOOK' || key === 'LINKEDIN' ? 'accounts.howMe' : 'accounts.how', { name })}</p>
                        <a href={home} target="_blank" rel="noreferrer" className="v-btn mt-2 text-xs" data-testid={`account-${key}-open`}>
                          <Icon name="external-link" size={13} />
                          {t('accounts.openApp', { name })}
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {others.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-2" aria-label={t('form.others')} data-testid="form-others">
            {others.map((o) => (
              <li key={`${o.kind.key}:${o.value}`} className="flex items-center gap-1.5 rounded-full bg-elevated ps-1.5 text-xs text-ink ring-1 ring-inset ring-line">
                <BrandBubble kind={o.kind} size={22} />
                {nameOf(o.kind.key)}
                <button type="button" onClick={() => setOthers((l) => l.filter((x) => x !== o))} aria-label={t('form.dropOther', { name: nameOf(o.kind.key) })} className="flex h-10 w-9 items-center justify-center text-muted">
                  <Icon name="x" size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-1.5 flex flex-wrap items-center gap-x-5">
          {hidden.length > 0 && (
            <button type="button" onClick={() => setAll(true)} className="flex min-h-11 items-center gap-2 text-sm font-medium text-accent" data-testid="form-all-accounts">
              <span className="flex -space-x-1.5 rtl:space-x-reverse" aria-hidden>
                {hidden.map((key) => (
                  <BrandBubble key={key} kind={kindByKey(key)!} size={22} />
                ))}
              </span>
              {t('form.moreAccounts')}
            </button>
          )}
          <button type="button" onClick={() => void save(onMore)} className="min-h-11 text-sm font-medium text-accent" data-testid="form-more-kinds">
            {t('accounts.more')}
          </button>
        </div>
      </section>

      <div className="space-y-4">
        <div>
          <label htmlFor="form-about" className="mb-1 block text-sm font-medium text-ink">
            {t('profileTab.about')}
          </label>
          <textarea id="form-about" className="v-field min-h-24" value={values.about} onChange={(e) => set('about', e.target.value)} placeholder={t('sections.bioPlaceholder')} maxLength={1000} />
        </div>
        {text('location', t('profile.location'), t('profile.locationPlaceholder'), { autoComplete: 'address-level2' })}
        <details className="group [&_summary::-webkit-details-marker]:hidden" open={!!(before.greeting || before.languages || before.responseTime) || undefined}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-accent">
            {t('form.moreDetails')}
            <Icon name="chevron-down" size={14} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-4 pt-2">
            {text('greeting', t('profile.greeting'), t('profile.greetingPlaceholder'), { maxLength: 60 })}
            {text('languages', t('profile.languages'), t('profile.languagesPlaceholder'))}
            {text('responseTime', t('profile.responseTime'), t('profile.responseTimePlaceholder'))}
          </div>
        </details>
      </div>

      <div className="sticky -bottom-4 z-10 -mx-5 !-mb-4 border-t border-line bg-surface px-5 py-3">
        {failed && (
          <p role="alert" className="mb-2 text-sm text-red-700 dark:text-red-300">
            {failed}
          </p>
        )}
        {asking && (
          <p role="alert" className="mb-2 text-sm font-medium text-ink">
            {t('form.unsaved')}
          </p>
        )}
        <div className="flex gap-2">
          {asking && (
            <button type="button" onClick={onDiscard} className="v-btn v-btn-ghost !h-12 text-sm" data-testid="form-discard">
              {t('form.discard')}
            </button>
          )}
          <button type="submit" disabled={saving} className="v-btn !h-12 min-w-0 flex-1 text-sm" data-testid="form-save">
            <Icon name={saving ? 'loader' : 'check'} size={15} className={saving ? 'animate-spin' : undefined} />
            {saving ? t('status.saving') : changed ? t('accounts.save') : t('onCard.done')}
          </button>
        </div>
      </div>
    </form>
  );
}

const ROW_BTN = 'flex h-full shrink-0 items-center gap-1.5 px-3.5 text-xs font-medium text-accent';

/** The line under a row: what is wrong with it, or what a paste did. */
function Said({ id, error, note }: { id: string; error: string | null; note?: Note }) {
  return (
    <p id={id} role="status" className={error || note ? 'mt-1 text-xs' : 'sr-only'}>
      {error ? (
        <span className="text-red-600 dark:text-red-400">{error}</span>
      ) : note ? (
        <span className={note.good ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>{note.text}</span>
      ) : null}
    </p>
  );
}

/** The photo or the cover: what it is now, changed with a tap. Saved at once, as it is on the card. */
function Picture({ label, change, shape, value, onChange, onColors }: { label: string; change: string; shape: 'circle' | 'wide'; value: string; onChange: (url: string) => void; onColors: (colors: string[]) => void }) {
  return (
    <div className="min-w-0">
      <ImageUpload
        label={label}
        shape={shape}
        crop
        onColors={onColors}
        value={value}
        onChange={onChange}
        trigger={({ open, busy }) => (
          <button type="button" onClick={open} aria-label={change} className="flex h-14 w-full items-center gap-2.5 rounded-xl px-2.5 text-start text-sm font-medium text-ink ring-1 ring-inset ring-line active:bg-elevated" data-testid={`form-${shape === 'circle' ? 'photo' : 'cover'}`}>
            <span className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-elevated text-accent ${shape === 'circle' ? 'h-10 w-10 rounded-full' : 'h-10 w-14 rounded-lg'}`}>
              {value && !busy ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={value} alt="" className="h-full w-full object-cover" />
              ) : (
                <Icon name={busy ? 'loader' : 'camera'} size={16} className={busy ? 'animate-spin' : undefined} />
              )}
            </span>
            <span className="truncate">{label}</span>
          </button>
        )}
      />
    </div>
  );
}

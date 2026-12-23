'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { useIsPhone } from '@/lib/useIsPhone';
import type { CardAction } from '@/lib/client';
import { APP_HOME, accountProblem, checkUrl, isAccount, valueFromPaste } from '@/lib/accounts';
import { configFor, handlePrefix, inputOf, isQuickAction, quickByDefault, valueOf, valueProblem, type LinkKind } from '@/lib/link-kinds';
import { BrandTile } from '@/components/brand/BrandTile';

export interface LinkDraft {
  config: Record<string, unknown>;
}

/**
 * Adding an app, or changing one: the one thing it needs (a number, an
 * address, a username or a link), typed or pasted with a tap, checked before
 * it reaches the card, with the way to find it for whoever does not know it.
 * The button is only made on "Add to card", so the card never shows one that
 * goes nowhere.
 */
export function LinkComposer({
  kind,
  action,
  initial,
  onClose,
  onSubmit,
  onDelete,
  onHide,
  onMove,
  plain = false,
  inline = false,
  finish,
}: {
  /** The kind being added or edited; null closes the dialog. */
  kind: LinkKind | null;
  /** The button being changed; absent when adding. */
  action?: CardAction | null;
  /** What a new one starts from (a link pasted into the Studio's box). */
  initial?: string;
  onClose: () => void;
  onSubmit: (draft: LinkDraft) => Promise<void>;
  onDelete?: () => void;
  /** Takes it off the card, or puts it back, with what it holds kept. */
  onHide?: () => void;
  /** Moves it one place among the card's apps; absent where it stands at that end. */
  onMove?: { back?: () => void; forward?: () => void };
  /** In the place of what opened it, as a page of the same panel, rather than over it. */
  inline?: boolean;
  /** Set to what the panel's own "Done" does while this is open: saves what was changed, or goes back when nothing was. */
  finish?: React.MutableRefObject<(() => void) | null>;
  /** Only what it opens, without the finer choices of a button already on a card. */
  plain?: boolean;
}) {
  const { t } = useTranslation('cardEditor');
  const { locale } = useLocale();
  const phone = useIsPhone();
  const titleId = useId();
  const fieldId = useId();
  const errorId = useId();
  const [value, setValue] = useState('');
  const [message, setMessage] = useState('');
  const [help, setHelp] = useState(false);
  const [note, setNote] = useState('');
  const [primary, setPrimary] = useState(false);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Each opening starts from the button as it is (or empty for a new one).
  const openKey = kind ? `${kind.key}:${action?.id ?? 'new'}:${initial ?? ''}` : null;
  useEffect(() => {
    if (!kind) return;
    const config = (action?.config ?? {}) as Record<string, unknown>;
    setValue(action ? valueOf(kind, config) : (initial ?? ''));
    setMessage(typeof config.text === 'string' ? config.text : '');
    setHelp(false);
    setNote('');
    setPrimary(config.isPrimary === true);
    setShown(false);
    setFailed(null);
    setBusy(false);
    // Changing one may be about its place or hiding it: no keyboard over those until the field is tapped.
    if (inline && phone && action) return;
    const focus = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(focus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);

  useEffect(() => {
    if (!kind) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind, onClose]);

  const input = kind ? inputOf(kind) : 'none';
  // A network's own rules say more than "that is not a link": a space, a link to another app.
  const account = kind && isAccount(kind.key) ? kind.key : null;
  const missing = kind ? valueProblem(kind, value) : null;
  const wrong = account && missing !== 'required' ? accountProblem(account, value) : null;
  const problem = wrong ? t(`accounts.problem.${wrong}`) : missing ? t(`composer.problems.${missing}`) : null;
  const check = account ? checkUrl(account, value) : null;
  const home = account ? APP_HOME[account] : undefined;
  const name = kind ? (locale === 'ar' ? kind.arLabel : kind.label) : '';

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!kind) return;
    setShown(true);
    if (problem) {
      inputRef.current?.focus();
      return;
    }
    const base = { ...((action?.config ?? {}) as Record<string, unknown>) };
    // The value's own keys are replaced whole (a username may have become a link).
    for (const k of ['phone', 'email', 'url', 'query']) delete base[k];
    const config: Record<string, unknown> = { ...base, ...configFor(kind, value), isQuick: action ? isQuickAction(action) : quickByDefault(kind) };
    if (kind.type === 'WHATSAPP') {
      if (message.trim()) config.text = message.trim();
      else delete config.text;
    }
    if (primary) config.isPrimary = true;
    else delete config.isPrimary;
    setBusy(true);
    setFailed(null);
    try {
      await onSubmit({ config });
    } catch (err) {
      setFailed((err as Error).message);
      setBusy(false);
    }
  }

  const stored = (action?.config ?? {}) as Record<string, unknown>;
  const touched = !kind || !action ? !!value.trim() : value !== valueOf(kind, stored) || message !== (typeof stored.text === 'string' ? stored.text : '') || primary !== (stored.isPrimary === true);
  useEffect(() => {
    if (!finish) return;
    finish.current = kind ? () => (touched ? void submit() : onClose()) : null;
    return () => {
      finish.current = null;
    };
  });

  // In a panel it opens at its top, and what was under it comes back where it was left.
  const formRef = useRef<HTMLFormElement>(null);
  const isOpen = !!kind;
  useLayoutEffect(() => {
    if (!inline || !isOpen) return;
    let box = formRef.current?.parentElement ?? null;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (!box) return;
    const [scroller, was] = [box, box.scrollTop];
    scroller.scrollTop += formRef.current!.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 124;
    return () => {
      scroller.scrollTop = was;
    };
  }, [inline, isOpen]);

  /** One tap: whatever the phone copied (the app's Copy link), down to what goes in the field. */
  const paste = async () => {
    if (!kind) return;
    setNote('');
    let text = '';
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      // No clipboard reading here (or it was refused): the field takes a long-press paste.
      setNote(t('accounts.pasteBlocked'));
      inputRef.current?.focus();
      return;
    }
    if (!text) return setNote(t('accounts.pasteEmpty'));
    setValue(valueFromPaste(kind, text));
    setShown(true);
  };

  const placeholder =
    input === 'phone'
      ? t('composer.placeholders.phone')
      : input === 'email'
        ? t('composer.placeholders.email')
        : input === 'handle'
          ? t('composer.placeholders.handle')
          : input === 'place'
            ? t('composer.placeholders.place')
            : t('composer.placeholders.url');

  const content = kind && (
    <>
            <header className={`flex items-center gap-3.5 pb-1 ${inline ? '' : 'px-5 pt-5'}`}>
              {inline && (
                <button type="button" onClick={onClose} aria-label={t('appsPart.back')} title={t('appsPart.back')} data-testid="composer-back" className="-me-1 -ms-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-ink hover:bg-elevated">
                  <Icon name="arrow-left" size={19} className="rtl:rotate-180" />
                </button>
              )}
              <BrandTile icon={kind.icon} color={kind.color} size={46} radius={12} />
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="truncate text-lg font-semibold text-ink">
                  {action ? t('composer.editTitle', { name }) : t('composer.addTitle', { name })}
                </h2>
                <p className="text-md text-muted">{t(`composer.ask.${input}`)}</p>
              </div>
              {!inline && (
              <button
                type="button"
                onClick={onClose}
                aria-label={t('settings.cancel')}
                className="-m-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] text-muted hover:bg-elevated hover:text-ink sm:h-10 sm:w-10"
              >
                <Icon name="x" size={16} />
              </button>
              )}
            </header>

            <div className={`space-y-5 py-5 ${inline ? '' : 'px-5'}`}>
              {input !== 'none' ? (
                <div>
                  <label htmlFor={fieldId} className="mb-1.5 block text-md text-muted">
                    {t(`composer.fields.${input}`)}
                  </label>
                  <div
                    dir="ltr"
                    className={`flex items-center overflow-hidden rounded-[15px] bg-elevated ring-inset focus-within:ring-2 focus-within:ring-accent ${
                      shown && problem ? 'ring-1 ring-red-600/70' : ''
                    }`}
                  >
                    {input === 'handle' && (
                      <span className="shrink-0 select-none ps-4 text-md text-muted">{handlePrefix(kind)}</span>
                    )}
                    <input
                      ref={inputRef}
                      id={fieldId}
                      value={value}
                      onChange={(e) => {
                        setValue(e.target.value);
                        setNote('');
                      }}
                      onPaste={(e) => {
                        const text = e.clipboardData.getData('text');
                        const found = valueFromPaste(kind, text);
                        if (found === text.trim()) return;
                        e.preventDefault();
                        setValue(found);
                      }}
                      onBlur={() => value && setShown(true)}
                      placeholder={placeholder}
                      enterKeyHint="done"
                      inputMode={input === 'phone' ? 'tel' : input === 'email' ? 'email' : input === 'place' ? 'text' : 'url'}
                      autoComplete={input === 'phone' ? 'tel' : input === 'email' ? 'email' : 'off'}
                      autoCapitalize="off"
                      spellCheck={false}
                      aria-invalid={(shown && !!problem) || undefined}
                      aria-describedby={shown && problem ? errorId : undefined}
                      className={`h-[54px] min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-faint ${input === 'handle' ? 'px-0.5' : 'px-4'} ${input === 'place' ? 'text-start' : ''}`}
                      dir={input === 'place' ? 'auto' : 'ltr'}
                    />
                    {check ? (
                      <a href={check} target="_blank" rel="noreferrer" aria-label={t('accounts.checkNamed', { name })} className={IN_FIELD} data-testid="composer-check">
                        {t('accounts.check')}
                      </a>
                    ) : !value && input !== 'place' ? (
                      <button type="button" onClick={() => void paste()} className={IN_FIELD} data-testid="composer-paste">
                        {t('accounts.paste')}
                      </button>
                    ) : null}
                  </div>
                  {shown && problem ? (
                    <p id={errorId} className="mt-1.5 text-md text-red-600 dark:text-red-400">
                      {problem}
                    </p>
                  ) : note ? (
                    <p role="status" className="mt-1.5 text-md text-amber-700 dark:text-amber-400">
                      {note}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-md text-muted">{t(`composer.hints.${input}`)}</p>
                  )}
                  {home && !action && (
                    <div className="mt-1 text-md">
                      <button type="button" onClick={() => setHelp(!help)} aria-expanded={help} className="min-h-11 font-medium text-accent">
                        {t('accounts.dontKnow')}
                      </button>
                      {help && (
                        <div className="rounded-[15px] bg-elevated px-4 py-3 leading-relaxed text-muted">
                          <p>{t(account === 'FACEBOOK' || account === 'LINKEDIN' ? 'accounts.howMe' : 'accounts.how', { name })}</p>
                          <a href={home} target="_blank" rel="noreferrer" className="v-btn mt-2.5 text-md" data-testid="composer-open-app">
                            {t('accounts.openApp', { name })}
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-[15px] bg-elevated px-4 py-3.5 text-md text-muted">{t('composer.saveContactHint')}</p>
              )}

              {kind.type === 'WHATSAPP' && !plain && (
                <div>
                  <label htmlFor={`${fieldId}-msg`} className="mb-1.5 block text-md text-muted">
                    {t('links.whatsappMessage')} <span className="text-muted">({t('sections.optional')})</span>
                  </label>
                  <input id={`${fieldId}-msg`} className="v-field" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('links.whatsappMessagePlaceholder')} />
                </div>
              )}

              {action && !plain && (
                <label className="flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-md text-muted">
                  <input type="checkbox" checked={primary} onChange={(e) => setPrimary(e.target.checked)} className="h-5 w-5 shrink-0 rounded accent-[var(--v-accent)]" />
                  <span>{t('links.primaryRedirect')}</span>
                </label>
              )}

              {failed && (
                <p role="alert" className="rounded-[14px] bg-red-500/[0.06] px-3 py-2 text-md text-red-700 dark:text-red-300">
                  {failed}
                </p>
              )}
            </div>

            {onMove && (onMove.back || onMove.forward) && (
              <div className="mb-4 flex items-center gap-2">
                <span className="me-auto text-md text-muted">{t('appsPart.place')}</span>
                {(['back', 'forward'] as const).map((way) => (
                  <button
                    key={way}
                    type="button"
                    onClick={onMove[way]}
                    disabled={!onMove[way]}
                    aria-label={t(way === 'back' ? 'appsPart.earlier' : 'appsPart.later')}
                    title={t(way === 'back' ? 'appsPart.earlier' : 'appsPart.later')}
                    className="flex h-11 w-11 items-center justify-center rounded-[13px] bg-elevated text-ink hover:bg-line disabled:opacity-35"
                    data-testid={`composer-${way}`}
                  >
                    <Icon name="arrow-left" size={17} className={way === 'back' ? 'rtl:rotate-180' : 'rotate-180 rtl:rotate-0'} />
                  </button>
                ))}
              </div>
            )}
            <footer className={`flex items-center gap-2 pt-1 ${inline ? '' : 'px-5 pb-5'}`}>
              <button type="submit" disabled={busy} className="v-btn !h-[52px] min-w-0 flex-1 text-md" data-testid="composer-submit">
                {busy && <Icon name="loader" size={17} className="animate-spin" />}
                {action ? t('composer.save') : t('composer.add')}
              </button>
              {action && onHide && (
                <button type="button" onClick={onHide} aria-label={t(action.isActive ? 'composer.hide' : 'composer.show')} title={t(action.isActive ? 'composer.hide' : 'composer.show')} className="v-btn v-btn-ghost !h-[52px] !w-[52px] !px-0" data-testid="composer-hide">
                  <Icon name={action.isActive ? 'eye-off' : 'eye'} size={18} />
                </button>
              )}
              {action && onDelete && (
                <button type="button" onClick={onDelete} aria-label={t('links.delete')} title={t('links.delete')} className="v-btn v-btn-ghost !h-[52px] !w-[52px] !px-0 !text-red-600" data-testid="composer-delete">
                  <Icon name="trash" size={18} />
                </button>
              )}
            </footer>
    </>
  );

  if (inline)
    return kind ? (
      <form ref={formRef} role="group" aria-labelledby={titleId} onSubmit={submit} data-testid="composer">
        {content}
      </form>
    ) : null;

  return (
    <AnimatePresence>
      {kind && (
        <motion.div
          key="composer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="v-scrim fixed inset-0 z-[130] flex items-end justify-center bg-canvas/70 sm:items-start sm:px-4 sm:pt-[12vh]"
        >
          <motion.form
            role="dialog"
            data-testid="composer"
            aria-modal="true"
            aria-labelledby={titleId}
            onSubmit={submit}
            onClick={(e) => e.stopPropagation()}
            // A phone's sheet rises from the bottom and stops without a bounce.
            initial={phone ? { y: '100%' } : { y: 16, opacity: 0 }}
            animate={phone ? { y: 0 } : { y: 0, opacity: 1 }}
            exit={phone ? { y: '100%' } : { y: 16, opacity: 0 }}
            transition={phone ? { type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.18 } : { duration: 0.16 }}
            className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[26px] bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl will-change-transform sm:max-w-[460px] sm:rounded-[24px]"
          >
            {content}
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const IN_FIELD = 'flex h-[54px] shrink-0 items-center px-4 text-md font-medium text-accent';

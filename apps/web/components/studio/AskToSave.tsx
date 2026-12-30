'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useDialogFocus } from '@/lib/useDialogFocus';

/** A step left with something written and not saved: kept, or let go. Escape goes back to it. */
export function AskToSave({ open, busy, onSave, onDiscard, onStay }: { open: boolean; busy: boolean; onSave: () => void; onDiscard: () => void; onStay: () => void }) {
  const { t } = useTranslation('cardEditor');
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useDialogFocus(open, box);
  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onStay();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, onStay]);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div data-theme={document.querySelector('[data-theme]')?.getAttribute('data-theme') ?? undefined} className="v-calm fixed inset-0 z-[120] flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={busy ? undefined : onStay}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="ask-save" aria-describedby="ask-save-body" onClick={(e) => e.stopPropagation()} className="w-full max-w-[380px] rounded-[24px] bg-surface p-6 text-ink shadow-2xl" data-testid="ask-save">
        <h2 id="ask-save" className="text-xl font-semibold">
          {t('steps.ask')}
        </h2>
        <p id="ask-save-body" className="mt-1 text-md text-muted">
          {t('steps.askBody')}
        </p>
        <div className="mt-5 grid gap-2.5">
          <button ref={first} type="button" onClick={onSave} disabled={busy} className="v-btn !h-[52px] w-full text-md" data-testid="ask-keep">
            {busy && <Icon name="loader" size={17} className="animate-spin" />}
            {t('steps.save')}
          </button>
          <button type="button" onClick={onDiscard} disabled={busy} className="v-btn v-btn-ghost !h-[52px] w-full text-md" data-testid="ask-discard">
            {t('steps.discard')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

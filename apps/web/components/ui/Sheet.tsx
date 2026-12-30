'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { useDialogFocus } from '@/lib/useDialogFocus';
import { useIsPhone } from '@/lib/useIsPhone';

/**
 * How far the phone's keyboard covers the bottom of the window, so a sheet
 * standing on it can stand above it instead (the fields and the button
 * stay in sight while typing).
 */
function useKeyboardInset(active: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!active || !vv) return;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setInset(0);
    };
  }, [active]);
  return inset;
}

/**
 * A panel that slides in from the end edge, the same shape as the lead panel.
 * On a phone, a sheet that rises from the bottom instead, as tall as what it
 * holds (up to most of the screen), above the keyboard when it is open.
 * Escape and the backdrop close it.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  closeLabel,
  children,
  footer,
  above = false,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  closeLabel: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Opens over another panel, which is dimmed like the page. */
  above?: boolean;
}) {
  const { dir } = useLocale();
  // The title names the dialog, as a screen reader announces it.
  const titleId = useId();
  // Slides in from the edge it sits on, which is the left in Arabic.
  const dx = dir === 'rtl' ? -24 : 24;
  const panelRef = useRef<HTMLElement>(null);
  useDialogFocus(open, panelRef);
  const phone = useIsPhone();
  const keyboard = useKeyboardInset(open && phone);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className={`v-scrim fixed inset-0 bg-canvas/60 ${above ? 'z-50' : 'z-40'}`}
          />
          <motion.aside
            ref={panelRef}
            tabIndex={-1}
            // A phone's sheet rises quickly and stops without a bounce; a wider screen's slides in from the side.
            initial={phone ? { y: '100%' } : { opacity: 0, x: dx }}
            animate={phone ? { y: 0 } : { opacity: 1, x: 0 }}
            exit={phone ? { y: '100%' } : { opacity: 0, x: dx }}
            transition={phone ? { type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.2 } : { type: 'spring', stiffness: 420, damping: 38 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            style={phone ? { bottom: keyboard, maxHeight: `calc(100dvh - ${keyboard}px - 3rem)` } : undefined}
            className={
              phone
                ? 'fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-[26px] bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none will-change-transform'
                : 'fixed inset-y-0 end-0 z-50 flex w-full max-w-[440px] flex-col bg-surface shadow-2xl outline-none sm:inset-y-2 sm:end-2 sm:rounded-[24px]'
            }
          >
            {phone && <span aria-hidden className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-line-strong" />}
            <header className={`flex items-start gap-3 px-5 ${phone ? 'pb-2 pt-2' : 'pb-2 pt-5'}`}>
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="text-xl font-semibold text-ink">
                  {title}
                </h2>
                {subtitle && <div className="mt-0.5 text-base font-normal text-muted">{subtitle}</div>}
              </div>
              <button
                onClick={onClose}
                aria-label={closeLabel}
                className="-me-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-ink hover:bg-elevated"
              >
                <Icon name="x" size={20} />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
            {footer && <footer className="border-t border-line px-5 py-3">{footer}</footer>}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

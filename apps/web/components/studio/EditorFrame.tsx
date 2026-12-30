'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { ConnectionBanner } from '@/components/ui/ConnectionBanner';
import { CardStage } from './CardStage';

type Stage = Omit<ComponentProps<typeof CardStage>, 'height' | 'scale' | 'still' | 'short' | 'bare' | 'hints' | 'className'>;

/**
 * Where the editor's pages stand: the list of steps, or one step with its way
 * back, its name and a button at its foot. On a wide screen the card stands
 * beside either; on a phone a step has the whole screen, with the card over
 * its choices only while its look is being chosen.
 */
export function EditorFrame({
  wide,
  at,
  title,
  onBack,
  bar,
  notice,
  foot,
  said,
  dressing,
  typing,
  stage,
  windowHeight,
  undo,
  preview,
  onPreview,
  previewAction,
  children,
}: {
  wide: boolean;
  /** Which page this is: a new one starts at its top. */
  at: string;
  /** The step's name; the list has none. */
  title?: string;
  onBack: () => void;
  /** The list's own bar on a phone: the way back, the card's name, seeing it, the menu. */
  bar: ReactNode;
  notice?: ReactNode;
  /** The button at its foot. */
  foot?: ReactNode;
  /** A word that something was done, over the foot. */
  said: string;
  /** Its look is being chosen, so on a phone the card stays in sight. */
  dressing: boolean;
  /** A field is being written in: on a phone the keyboard leaves room for little else. */
  typing: boolean;
  stage: Stage;
  windowHeight: number;
  /** Takes the last change of the look back; absent when there is none. */
  undo?: () => void;
  /** The whole card, over the page, as visitors see it. */
  preview: boolean;
  onPreview: (open: boolean) => void;
  /** What stands beside the way back while the whole card is shown. */
  previewAction?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // Each page starts at its top; the list comes back where it was left.
  const listTop = useRef(0);
  const was = useRef(at);
  useLayoutEffect(() => {
    if (!box.current) return;
    if (was.current !== at) {
      box.current.scrollTop = title ? 0 : listTop.current;
      // Said to whoever does not see it, unless the page puts the cursor in a field of its own.
      if (title) heading.current?.focus({ preventScroll: true });
    }
    was.current = at;
  }, [at, title]);

  useEffect(() => {
    if (!preview) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onPreview(false);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [preview, onPreview]);
  // The window's width, for the whole card.
  const [width, setWidth] = useState(390);
  useEffect(() => {
    const read = () => setWidth(document.documentElement.clientWidth);
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);

  const header = title && (
    <div className="mx-auto flex min-h-[60px] max-w-[640px] items-center gap-1 pe-3 ps-1 lg:max-w-none lg:ps-3" data-testid="step-bar">
      <button type="button" onClick={onBack} aria-label={t('steps.back')} title={t('steps.back')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-ink hover:bg-elevated" data-testid="step-back">
        <Icon name="arrow" size={18} className="rotate-180 rtl:rotate-0" />
      </button>
      <h2 ref={heading} tabIndex={-1} className="min-w-0 flex-1 truncate text-lg font-semibold text-ink outline-none">
        {title}
      </h2>
      {dressing && undo && (
        <button type="button" onClick={undo} aria-label={t('commandBar.undo')} title={t('commandBar.undo')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-ink hover:bg-elevated lg:hidden" data-testid="look-undo">
          <Icon name="undo" size={18} />
        </button>
      )}
      <button type="button" onClick={() => onPreview(true)} className="v-btn v-btn-ghost !h-11 shrink-0 text-md lg:!hidden" data-testid="see-card">
        <Icon name="eye" size={17} /> {t('steps.preview')}
      </button>
    </div>
  );

  const word = (
    <div role="status" className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center px-4">
      {said && <span className="rounded-[14px] bg-[#14171c] px-5 py-2.5 text-md font-medium text-white shadow-lg ring-1 ring-white/10">{said}</span>}
    </div>
  );

  if (wide)
    return (
      <div className="flex h-[calc(100vh-64px)]">
        <div className="relative flex w-[470px] shrink-0 flex-col border-e border-line bg-surface" data-testid="editor">
          {header && <div className="border-b border-line">{header}</div>}
          <div ref={box} onScroll={() => !title && box.current && (listTop.current = box.current.scrollTop)} className="min-h-0 flex-1 overflow-y-auto px-7 pb-10 pt-6">
            {children}
          </div>
          {foot && <div className="border-t border-line px-7 py-3">{foot}</div>}
          {word}
        </div>
        <aside aria-label={t('phonePreview.title')} className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-canvas">
          <CardStage {...stage} height={Math.max(420, Math.min(780, windowHeight - 64 - 56))} />
        </aside>
      </div>
    );

  const tall = Math.round(Math.max(170, Math.min(280, windowHeight * 0.33)));
  return (
    <>
      <div className="fixed inset-x-0 top-0 z-30 flex h-[100dvh] flex-col bg-surface" data-testid="editor">
        {/* The app's own line about the connection is under this screen. */}
        <ConnectionBanner className="flex shrink-0" />
        <header className="shrink-0 border-b border-line bg-surface">
          {header || (
            <div className="mx-auto flex h-[60px] max-w-[640px] items-center gap-1 pe-2 ps-1" data-testid="studio-phone-bar">
              {bar}
            </div>
          )}
        </header>
        {notice && <div className="mx-3 my-2 shrink-0">{notice}</div>}
        {dressing && !typing && (
          <div className="flex shrink-0 justify-center overflow-hidden border-b border-line bg-elevated pt-3.5" style={{ height: tall }} data-testid="stage-strip">
            <CardStage {...stage} onEdit={undefined} height={tall} scale={0.62} still bare={stage.part !== 'main'} className="!rounded-b-none" />
          </div>
        )}
        <div
          ref={box}
          onScroll={() => !title && box.current && (listTop.current = box.current.scrollTop)}
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
          data-testid="editor-body"
        >
          <main className="mx-auto max-w-[620px] px-4 pb-10 pt-5">{children}</main>
        </div>
        {foot && (
          <div className="shrink-0 border-t border-line bg-surface">
            <div className="mx-auto max-w-[620px] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">{foot}</div>
          </div>
        )}
        {word}
      </div>

      {preview && (
        <div role="dialog" aria-modal="true" aria-label={t('phonePreview.title')} className="fixed inset-0 z-40 flex flex-col bg-elevated" data-testid="card-preview">
          <div className="flex h-[60px] shrink-0 items-center gap-2 px-3">
            <button type="button" autoFocus onClick={() => onPreview(false)} className="v-btn v-btn-ghost !h-11 !bg-surface text-md" data-testid="preview-back">
              <Icon name="arrow" size={16} className="rotate-180 rtl:rotate-0" /> {t('phoneBar.back')}
            </button>
            <span className="flex-1" />
            {previewAction}
          </div>
          <div className="flex min-h-0 flex-1 justify-center">
            <CardStage {...stage} height={windowHeight - 60} scale={Math.min(1.1, width / 390)} hints className="!rounded-b-none !rounded-t-[22px]" />
          </div>
        </div>
      )}
    </>
  );
}

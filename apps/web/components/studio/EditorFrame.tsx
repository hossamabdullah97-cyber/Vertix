'use client';

import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useBackStep } from '@/lib/useBackStep';
import { CardStage } from './CardStage';

export type EditorPage = 'data' | 'look';
const BAR = 64;
const TABS = 48;
type Stage = Omit<ComponentProps<typeof CardStage>, 'height' | 'scale' | 'still' | 'short' | 'bare' | 'hints' | 'className'>;

/** The two pages of the editor, by name. */
function PageTabs({ page, onPage }: { page: EditorPage | null; onPage: (p: EditorPage) => void }) {
  const { t } = useTranslation('cardEditor');
  return (
    <div role="tablist" aria-label={t('pages.heading')} className="mx-auto grid max-w-[640px] grid-cols-2">
      {(['data', 'look'] as const).map((p) => (
        <button
          key={p}
          type="button"
          role="tab"
          aria-selected={page === p}
          onClick={() => onPage(p)}
          data-testid={`page-${p}`}
          className={`h-12 text-lg transition-colors ${page === p ? 'font-semibold text-ink shadow-[inset_0_-3px_0_hsl(var(--v-fg))]' : 'text-muted hover:text-ink'}`}
        >
          {t(`pages.${p}`)}
        </button>
      ))}
    </div>
  );
}

const smooth = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/**
 * The editor's two pages. On a phone each is one page that scrolls, with
 * nothing opening over it: the details are a form, and the look keeps the
 * whole card in sight over its choices. As those are scrolled the card steps
 * back to half its size, which leaves them most of the screen; a tap brings
 * it back. On a wide screen the card stands beside either page.
 */
export function EditorFrame({
  wide,
  page,
  onPage,
  bar,
  notice,
  jump,
  groups,
  scrollKey,
  settings,
  typing,
  stage,
  windowHeight,
  undo,
  onSurprise,
  preview,
  onPreview,
  previewAction,
  children,
}: {
  wide: boolean;
  page: EditorPage;
  onPage: (p: EditorPage) => void;
  /** A phone's own bar: the way back, the card's name, seeing it, the menu. */
  bar: ReactNode;
  notice?: ReactNode;
  /** The form's parts, to go straight to one. */
  jump: ReactNode;
  /** The look's groups. */
  groups: ReactNode;
  /** The group shown: a new one starts at its top. */
  scrollKey: string;
  /** The card's settings, in the place of both pages: its heading. */
  settings?: ReactNode;
  /** A field is being written in, so only it and the page's own content are kept in sight. */
  typing: boolean;
  stage: Stage;
  windowHeight: number;
  /** Takes the last change back; absent when there is none. */
  undo?: () => void;
  onSurprise: () => void;
  /** The whole card, over the page, as visitors see it. */
  preview: boolean;
  onPreview: (open: boolean) => void;
  /** What stands beside the way back while the whole card is shown. */
  previewAction?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [small, setSmall] = useState(false);
  const tall = Math.round(Math.min(290, windowHeight * 0.36));
  const look = page === 'look' && !settings;
  // Past this, the bar is gone and the card is at half its size.
  const settled = BAR + tall / 2;

  const follow = useCallback(() => {
    const y = box.current?.scrollTop ?? 0;
    const p = Math.max(0, Math.min(1, (y - BAR) / (tall / 2)));
    if (card.current) card.current.style.transform = `scale(${1 - p / 2})`;
    setSmall(p > 0.5);
  }, [tall]);

  useLayoutEffect(() => {
    if (wide || !box.current) return;
    // Another page starts at its top; another group of choices keeps the card as it was, large or small.
    box.current.scrollTop = 0;
    follow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, !!settings, wide]);
  const shown = useRef(scrollKey);
  useLayoutEffect(() => {
    if (shown.current === scrollKey) return;
    shown.current = scrollKey;
    if (box.current && look) box.current.scrollTop = Math.min(box.current.scrollTop, wide ? 0 : settled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey]);

  useBackStep(preview && !wide, () => onPreview(false));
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

  if (wide)
    return (
      <div className="flex h-[calc(100vh-72px)]">
        <div ref={box} className="w-[470px] shrink-0 overflow-y-auto border-e border-line bg-surface">
          <div className="sticky top-0 z-10 border-b border-line bg-surface">
            {settings ?? (
              <>
                <PageTabs page={page} onPage={onPage} />
                <div className="border-t border-line">{look ? groups : jump}</div>
              </>
            )}
          </div>
          <div className="px-6 pb-10 pt-5">{children}</div>
        </div>
        <aside aria-label={t('phonePreview.title')} className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-canvas">
          <CardStage {...stage} height={Math.max(420, Math.min(780, windowHeight - 72 - 48))} />
          {look && (
            <button type="button" onClick={onSurprise} className="v-btn v-btn-ghost absolute bottom-6 end-6 !h-11 !bg-surface" data-testid="look-surprise">
              <Icon name="shuffle" size={16} /> {t('look.surprise')}
            </button>
          )}
        </aside>
      </div>
    );

  const z = tall / 780;
  return (
    <>
      <div ref={box} onScroll={look ? follow : undefined} className="fixed inset-x-0 top-0 z-30 h-[100dvh] overflow-y-auto overflow-x-hidden overscroll-contain bg-surface" style={{ '--ed-top': `${TABS + 1 + tall / 2 + 24 + 66}px` } as React.CSSProperties} data-testid="editor">
        <header className={`z-[35] border-b border-line bg-surface ${look || typing ? '' : 'sticky top-0'}`} style={{ height: BAR }}>
          <div className="mx-auto flex h-full max-w-[640px] items-center gap-1 pe-2 ps-1" data-testid="studio-phone-bar">
            {bar}
          </div>
        </header>
        {notice && <div className="sticky top-3 z-30 mx-3 my-2">{notice}</div>}
        {settings ? (
          <div className="sticky z-10 border-b border-line bg-surface" style={{ top: BAR }}>
            <div className="mx-auto max-w-[640px]">{settings}</div>
          </div>
        ) : (
          <div className={`z-20 border-b border-line bg-surface ${typing ? '' : 'sticky'}`} style={{ top: look ? 0 : BAR }}>
            <PageTabs page={page} onPage={onPage} />
          </div>
        )}
        {look && (
          <div className="sticky z-10" style={{ top: TABS + 1 - tall / 2 }}>
            <div className="relative flex items-end justify-center overflow-hidden bg-elevated pb-3" style={{ height: tall + 24 }}>
              <div ref={card} className="relative origin-bottom">
                <CardStage {...stage} onEdit={undefined} height={tall} scale={z} still />
                <button
                  type="button"
                  onClick={() => (small ? box.current?.scrollTo({ top: 0, behavior: smooth() }) : onPreview(true))}
                  aria-label={t(small ? 'look.enlarge' : 'phoneBar.see')}
                  className="absolute inset-0 rounded-[15px]"
                  data-testid="stage-open"
                />
              </div>
              <button type="button" onClick={onSurprise} className="absolute bottom-3 start-3 h-11 rounded-[14px] bg-surface px-3.5 text-sm font-medium text-ink shadow-sm" data-testid="look-surprise">
                {t('look.surprise')}
              </button>
              <button type="button" onClick={undo} disabled={!undo} className="absolute bottom-3 end-3 h-11 rounded-[14px] bg-surface px-3.5 text-sm font-medium text-ink shadow-sm disabled:opacity-40" data-testid="look-undo">
                {t('commandBar.undo')}
              </button>
            </div>
            <div className="border-b border-line bg-surface">
              <div className="mx-auto max-w-[640px]">{groups}</div>
            </div>
          </div>
        )}
        {!look && !settings && (
          <>
            <div className={`z-10 border-b border-line bg-surface ${typing ? '' : 'sticky'}`} style={{ top: BAR + TABS }}>
              <div className="mx-auto max-w-[640px]">{jump}</div>
            </div>
            <div className="mt-6 flex justify-center">
              <div className="relative">
                <CardStage {...stage} onEdit={undefined} height={280} scale={280 / 780} still />
                <button type="button" onClick={() => onPreview(true)} aria-label={t('phoneBar.see')} className="absolute inset-0 rounded-[15px]" />
              </div>
            </div>
          </>
        )}
        <main className="mx-auto max-w-[620px] px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-5" style={look ? { minHeight: `calc(100dvh - ${TABS + tall / 2 + 24 + 64}px)` } : undefined}>
          {children}
        </main>
      </div>

      {preview && (
        <div role="dialog" aria-modal="true" aria-label={t('phonePreview.title')} className="fixed inset-0 z-40 flex flex-col bg-elevated" data-testid="card-preview">
          <div className="flex h-[60px] shrink-0 items-center gap-2 px-3">
            <button type="button" autoFocus onClick={() => onPreview(false)} className="v-btn v-btn-ghost !h-11 text-md" data-testid="preview-back">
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

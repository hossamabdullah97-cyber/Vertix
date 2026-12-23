'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { CardStage } from './CardStage';

/** The card's own bar on top, and the four tools with their handle. */
const BAR = 56;
const TOOLS = 78;
/** What the card's window shows while a tool is open: its whole cover, with the name on it. */
const COVER = 452;

export type Tool = { id: string; label: string; icon: string };

/** The part of the window that is in sight: all of it but the phone's keyboard. */
function useRoom() {
  const [room, setRoom] = useState({ top: 0, height: 800, width: 390 });
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    const update = () => {
      const next = { top: Math.round(vv?.offsetTop ?? 0), height: Math.round(vv?.height ?? window.innerHeight), width: document.documentElement.clientWidth };
      setRoom((r) => (r.top === next.top && r.height === next.height && r.width === next.width ? r : next));
    };
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  return room;
}

/**
 * Something opened that the phone's Back should close: a step is added to the
 * history as it opens, and taken off when it is closed another way. Steps lie
 * over each other by level, so one press closes only the top one. What the
 * page opened with adds none: Back leaves it as it came.
 */
function useBackStep(level: number, open: boolean, onBack?: () => void) {
  const close = useRef(onBack);
  close.current = onBack;
  const start = useRef(open);
  useEffect(() => {
    if (!open || start.current) {
      start.current = false;
      return;
    }
    const depth = (state: unknown) => Number((state as { studio?: number } | null)?.studio ?? 0);
    const before = depth(window.history.state);
    window.history.pushState({ ...window.history.state, studio: level }, '');
    let there = true;
    const back = (e: PopStateEvent) => {
      if (depth(e.state) > before) return;
      there = false;
      close.current?.();
    };
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      // Closed by its own button: its step goes too, unless the page itself is being left.
      if (there && depth(window.history.state) === level) window.history.back();
    };
  }, [open, level]);
}

/**
 * The studio on a phone. The card fills the screen, as visitors see it, and
 * its four tools wait in a bar under it. A tool, or the part of the card that
 * was tapped, opens a panel over the bottom half; the card steps back above
 * it, whole, and shows every change. The panel is dragged taller for more
 * room, or down (or "Done") to put it away. One thing scrolls at a time: the
 * card when it is alone, the panel when it is open.
 */
export function PhoneStudio({
  bar,
  notice,
  tools,
  open,
  onOpen,
  onClose,
  onBack,
  alone,
  typing,
  stage,
  children,
}: {
  bar: ReactNode;
  /** Something went wrong: said over the card, where it is seen. */
  notice?: ReactNode;
  tools: Tool[];
  /** The tool open; null while the card is alone. */
  open: string | null;
  onOpen: (id: string) => void;
  onClose: () => void;
  /** A step back within the open tool, while there is one to take. */
  onBack?: () => void;
  /** A page of its own, without the card (its settings): what stands in the tools' place. */
  alone?: ReactNode;
  /** A field is being written in: the keyboard is up, or about to be. */
  typing: boolean;
  stage: Omit<ComponentProps<typeof CardStage>, 'height' | 'scale' | 'still' | 'short' | 'className'>;
  children: ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const pane = useRef<HTMLDivElement>(null);
  const room = useRoom();
  const [tall, setTall] = useState(false);
  // Nothing moves as the screen is first drawn, only when it is used.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 60);
    return () => clearTimeout(id);
  }, []);
  // Where the finger has the panel, while it is dragged.
  const [drag, setDrag] = useState<number | null>(null);
  const from = useRef<{ y: number; sheet: number; moved: boolean } | null>(null);

  const space = room.height - BAR;
  const half = Math.round(space - Math.max(170, Math.min(400, space * 0.42)));
  // While writing there is room for the line itself on the card, or for the fields alone.
  const settled = alone || (tall && !typing) ? space : !open ? TOOLS : typing ? (space > 330 ? space - 116 : space) : half;
  const sheet = drag ?? settled;
  const window_ = Math.max(0, space - settled);
  const short = !!open && typing;

  const phone = room.width < 500;
  const own = phone ? room.width / 390 : 1;
  const scale = !open || alone ? own : short ? 0.62 : Math.min(own, (window_ - 14) / COVER);

  useEffect(() => {
    if (!open) setTall(false);
    if (pane.current) pane.current.scrollTop = 0;
  }, [open]);
  // The phone's own Back takes one step here before it leaves the card: out of what is open in the tool, then the tool away.
  useBackStep(1, !!open, onClose);
  useBackStep(2, !!onBack, onBack);
  // The field being written stays in sight, in the middle of what the keyboard leaves: once the panel has its new height.
  useEffect(() => {
    if (!typing) return;
    const show = () => {
      const [box, el] = [pane.current, document.activeElement];
      if (!box || !(el instanceof HTMLElement) || !box.contains(el)) return;
      const [a, b] = [box.getBoundingClientRect(), el.getBoundingClientRect()];
      // With its label over it; a tall one from its top.
      const over = b.height + 60 > a.height ? 34 : (a.height - b.height) / 2 + 8;
      box.scrollBy({ top: b.top - a.top - over, behavior: 'smooth' });
    };
    const id = setTimeout(show, 230);
    return () => clearTimeout(id);
  }, [typing, room.height]);

  const grab = {
    onPointerDown: (e: React.PointerEvent) => {
      if (alone || (e.pointerType === 'mouse' && e.button !== 0)) return;
      from.current = { y: e.clientY, sheet: settled, moved: false };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const f = from.current;
      if (!f) return;
      const by = f.y - e.clientY;
      if (!f.moved && Math.abs(by) < 8) return;
      if (!f.moved) e.currentTarget.setPointerCapture(e.pointerId);
      f.moved = true;
      setDrag(Math.max(TOOLS, Math.min(space, f.sheet + by)));
    },
    onPointerUp: () => {
      const f = from.current;
      if (!f?.moved || drag === null) return void (from.current = null);
      const by = drag - f.sheet;
      setDrag(null);
      // Let the tap that ends a drag pass before the next one counts.
      setTimeout(() => (from.current = null), 0);
      if (Math.abs(by) < 40) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (by > 0) {
        if (!open) onOpen(tools[0]!.id);
        else setTall(true);
      } else if (tall && drag > half - 60) setTall(false);
      else onClose();
    },
    onPointerCancel: () => {
      from.current = null;
      setDrag(null);
    },
  };

  return (
      <div className="fixed inset-x-0 z-30 flex flex-col overflow-hidden bg-surface" style={{ top: room.top, height: room.height }} data-testid="phone-studio">
        <div className="flex h-14 shrink-0 items-center gap-1 pe-2 ps-1" data-testid="studio-phone-bar">
          {bar}
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden bg-elevated">
          {notice && <div className="absolute inset-x-3 top-3 z-20">{notice}</div>}
          <div className="flex justify-center" style={{ paddingTop: open && !alone ? 14 : 0 }}>
            {window_ > 40 && (
              <CardStage
                {...stage}
                height={open ? window_ - 14 : window_ + 18}
                scale={scale}
                still={!!open}
                short={short}
                bare={!!open}
                hints={!open}
                className={`${ready ? 'transition-[width,height] duration-200 ease-out' : '[&>div]:!transition-none'} ${open ? 'rounded-b-none' : phone ? '!rounded-none' : ''}`}
              />
            )}
          </div>
          <section
            aria-label={open ? tools.find((x) => x.id === open)?.label : t('tabs.heading')}
            className={`absolute inset-x-0 bottom-0 mx-auto flex max-w-[640px] flex-col bg-surface shadow-[0_-10px_30px_-18px_rgb(15_28_58/0.45)] ${alone ? '' : 'rounded-t-[24px]'} ${ready && drag === null ? 'transition-[height] duration-200 ease-out' : ''}`}
            style={{ height: sheet }}
            data-testid="studio-sheet"
          >
            {alone ? (
              <div className="shrink-0 border-b border-line">{alone}</div>
            ) : (
              <div {...grab} className="shrink-0 touch-none select-none" data-testid="studio-handle">
                <span aria-hidden className={`mx-auto mt-2 block h-1 w-10 rounded-full bg-line-strong ${short ? 'mb-2' : ''}`} />
                <div role="tablist" aria-label={t('tabs.heading')} className={`grid h-[66px] grid-cols-4 px-2 ${short ? 'hidden' : ''}`}>
                  {tools.map((x) => {
                    const on = open === x.id;
                    return (
                      <button
                        key={x.id}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => !from.current?.moved && onOpen(x.id)}
                        data-testid={`tab-${x.id}`}
                        className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-[16px] text-sm transition-colors ${on ? 'font-semibold text-accent' : 'text-ink'}`}
                      >
                        <Icon name={x.icon} size={21} />
                        <span className="max-w-full truncate">{x.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div ref={pane} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${open && !alone ? 'border-t border-line' : ''}`} data-testid="studio-pane">
              {(open || alone) && children}
            </div>
          </section>
        </div>
      </div>
  );
}

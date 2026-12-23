'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/** A finger rests this long before it picks a tile up, so a swipe still scrolls. */
const HOLD = 280;
/** How close to the edge of what scrolls a dragged tile makes it move. */
const EDGE = 44;

type Slot = { x: number; y: number; w: number; h: number };

/** The place nearest to a point, among the places the tiles stand in. */
export function nearestSlot(slots: Slot[], x: number, y: number): number {
  let [best, least] = [0, Infinity];
  slots.forEach((s, i) => {
    const d = (s.x + s.w / 2 - x) ** 2 + (s.y + s.h / 2 - y) ** 2;
    if (d < least) [best, least] = [i, d];
  });
  return best;
}
/** Where tile `i` stands while the one from `from` is held over `to`. */
export const shifted = (i: number, from: number, to: number) => (i === from ? to : from < i && i <= to ? i - 1 : to <= i && i < from ? i + 1 : i);

const scrollerOf = (el: HTMLElement | null): HTMLElement | null => {
  for (let p = el?.parentElement ?? null; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  return null;
};

/**
 * The card's apps, put in order by hand: held with a finger (or dragged with
 * a mouse) a tile lifts, the others make room, and it stays where it is let
 * go. A plain tap still opens it.
 */
export function SortableApps<T extends { id: string }>({ items, onReorder, children, testId }: { items: T[]; onReorder: (ids: string[]) => void; children: (item: T) => ReactNode; testId?: string }) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; dx: number; dy: number; slots: Slot[] } | null>(null);
  const live = useRef(drag);
  live.current = drag;
  const hold = useRef<{ i: number; x: number; y: number; at: { x: number; y: number }; scroll: number; timer?: ReturnType<typeof setTimeout>; box: HTMLElement | null } | null>(null);
  // The tap that ends a drag must not open the app.
  const justDragged = useRef(false);

  const lift = useCallback(() => {
    const h = hold.current;
    const ul = list.current;
    if (!h || !ul) return;
    const base = ul.getBoundingClientRect();
    const slots = [...ul.children].map((c) => {
      const r = c.getBoundingClientRect();
      return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    });
    justDragged.current = true;
    navigator.vibrate?.(12);
    setDrag({ from: h.i, to: h.i, dx: 0, dy: 0, slots });
  }, []);
  const follow = useCallback(() => {
    const [h, d] = [hold.current, live.current];
    if (!h || !d) return;
    const dx = h.at.x - h.x;
    const dy = h.at.y - h.y + ((h.box?.scrollTop ?? 0) - h.scroll);
    const s = d.slots[d.from]!;
    setDrag({ ...d, dx, dy, to: nearestSlot(d.slots, s.x + s.w / 2 + dx, s.y + s.h / 2 + dy) });
  }, []);

  const lifted = !!drag;
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const move = (x: number, y: number, mouse: boolean, e: Event) => {
      const h = hold.current;
      if (!h) return;
      h.at = { x, y };
      if (live.current) {
        // It is the tile that moves now, not the page under it.
        if (e.cancelable) e.preventDefault();
        return follow();
      }
      if (Math.hypot(x - h.x, y - h.y) < 7) return;
      if (mouse) return lift();
      clearTimeout(h.timer);
      hold.current = null;
    };
    const onTouchMove = (e: TouchEvent) => e.touches[0] && move(e.touches[0].clientX, e.touches[0].clientY, false, e);
    const onMouseMove = (e: PointerEvent) => e.pointerType !== 'touch' && move(e.clientX, e.clientY, true, e);
    const end = (keep: boolean) => {
      const [h, d] = [hold.current, live.current];
      clearTimeout(h?.timer);
      hold.current = null;
      if (!d) return;
      setDrag(null);
      setTimeout(() => (justDragged.current = false), 60);
      if (!keep || d.to === d.from) return;
      const ids = ids_.current.slice();
      ids.splice(d.to, 0, ids.splice(d.from, 1)[0]!);
      send.current(ids);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && live.current && (e.stopPropagation(), cancel());
    // Not passive: once a tile is held, the page must not scroll with the finger.
    ul.addEventListener('touchmove', onTouchMove, { passive: false });
    ul.addEventListener('touchend', up);
    ul.addEventListener('touchcancel', cancel);
    window.addEventListener('pointermove', onMouseMove);
    window.addEventListener('mouseup', up);
    window.addEventListener('keydown', key, true);
    return () => {
      ul.removeEventListener('touchmove', onTouchMove);
      ul.removeEventListener('touchend', up);
      ul.removeEventListener('touchcancel', cancel);
      window.removeEventListener('pointermove', onMouseMove);
      window.removeEventListener('mouseup', up);
      window.removeEventListener('keydown', key, true);
      clearTimeout(hold.current?.timer);
    };
  }, [follow, lift]);
  const ids_ = useRef<string[]>([]);
  ids_.current = items.map((x) => x.id);
  const send = useRef(onReorder);
  send.current = onReorder;

  // Held near the edge, what is above or below comes along.
  useEffect(() => {
    if (!lifted) return;
    let id = 0;
    const step = () => {
      const h = hold.current;
      if (h?.box) {
        const r = h.box.getBoundingClientRect();
        const by = h.at.y < r.top + EDGE ? -7 : h.at.y > r.bottom - EDGE ? 7 : 0;
        const was = h.box.scrollTop;
        if (by) h.box.scrollTop += by;
        if (h.box.scrollTop !== was) follow();
      }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [lifted, follow]);

  const press = (i: number, x: number, y: number, touch: boolean) => {
    if (items.length < 2 || live.current) return;
    clearTimeout(hold.current?.timer);
    const box = scrollerOf(list.current);
    justDragged.current = false;
    hold.current = { i, x, y, at: { x, y }, scroll: box?.scrollTop ?? 0, box, timer: touch ? setTimeout(lift, HOLD) : undefined };
  };

  return (
    <ul ref={list} data-testid={testId} className="relative grid select-none grid-cols-4 gap-x-1 gap-y-4 [-webkit-touch-callout:none]">
      {items.map((item, i) => {
        const held = drag?.from === i;
        let transform: string | undefined;
        if (drag) {
          const [a, b] = [drag.slots[i], drag.slots[shifted(i, drag.from, drag.to)]];
          transform = held ? `translate(${drag.dx}px, ${drag.dy}px) scale(1.1)` : a && b ? `translate(${b.x - a.x}px, ${b.y - a.y}px)` : undefined;
        }
        return (
          <li
            key={item.id}
            onTouchStart={(e) => (e.touches.length === 1 ? press(i, e.touches[0]!.clientX, e.touches[0]!.clientY, true) : undefined)}
            onPointerDown={(e) => e.pointerType !== 'touch' && e.button === 0 && press(i, e.clientX, e.clientY, false)}
            onDragStart={(e) => e.preventDefault()}
            onContextMenu={(e) => hold.current && e.preventDefault()}
            onClickCapture={(e) => {
              if (!justDragged.current) return;
              e.preventDefault();
              e.stopPropagation();
            }}
            data-held={held || undefined}
            className={`flex min-w-0 justify-center ${held ? 'z-10 drop-shadow-[0_10px_16px_rgb(15_28_58/0.28)]' : drag ? 'transition-transform duration-150' : ''}`}
            style={{ transform }}
          >
            {children(item)}
          </li>
        );
      })}
    </ul>
  );
}

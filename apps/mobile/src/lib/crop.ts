import { useSyncExternalStore } from 'react';

/** A photo waiting to be framed, and what is done with it. */
export interface ToCrop {
  uri: string;
  /** The picture itself, for the page that cuts it. */
  data: string;
  /** Width over height of the place it goes in. */
  ratio: number;
  done: (framed: Framed | null) => void;
}
/** The part chosen, and that part itself when this phone could cut it out; else the server does. */
export interface Framed {
  part: ReturnType<typeof partIn>;
  cut: string | null;
}
let now: ToCrop | null = null;
const listeners = new Set<() => void>();
const tell = (next: ToCrop | null) => {
  now = next;
  listeners.forEach((f) => f());
};

/** Shows the photo in its frame; null when they changed their mind. */
export function cropPhoto(photo: Omit<ToCrop, 'done'>): Promise<Framed | null> {
  now?.done(null);
  return new Promise((resolve) => tell({ ...photo, done: (framed) => (tell(null), resolve(framed)) }));
}

export const useToCrop = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
    () => now,
    () => null,
  );

export interface Place {
  /** 1 is the photo just covering its frame. */
  scale: number;
  /** How far its middle is from the frame's, on the screen. */
  x: number;
  y: number;
}
export const MOST_ZOOM = 5;

/** The photo's size on the screen at a scale of 1: covering its frame. */
export function covering(photo: { width: number; height: number }, frame: { width: number; height: number }) {
  const k = Math.max(frame.width / photo.width, frame.height / photo.height);
  return { width: photo.width * k, height: photo.height * k };
}

/** Moved or zoomed no further than leaves the frame full. */
export function kept(p: Place, base: { width: number; height: number }, frame: { width: number; height: number }): Place {
  const scale = Math.max(1, Math.min(MOST_ZOOM, p.scale));
  const [mx, my] = [Math.max(0, (base.width * scale - frame.width) / 2), Math.max(0, (base.height * scale - frame.height) / 2)];
  return { scale, x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
}

/** The part of the photo in the frame, in shares of its width and height. */
export function partIn(p: Place, base: { width: number; height: number }, frame: { width: number; height: number }) {
  const [w, h] = [base.width * p.scale, base.height * p.scale];
  return { x: (w / 2 - frame.width / 2 - p.x) / w, y: (h / 2 - frame.height / 2 - p.y) / h, w: frame.width / w, h: frame.height / h };
}

'use client';

import { useEffect, useState } from 'react';
import type { CardReading } from './read-card';

/**
 * Talking with the phone app, which shows a few of these pages inside its own
 * screens (apps/mobile/src/components/SitePart.tsx). The app hands a page what
 * to draw and hears what was tapped. In the app's browser build the page is a
 * frame, and the same messages go to the window around it.
 */
declare global {
  interface Window {
    /** Called by the app (react-native-webview injects it) with each change. */
    __vertexPreview?: (live: unknown) => void;
    /** A change sent before this page was ready for it. */
    __vertexPreviewPending?: unknown;
    ReactNativeWebView?: { postMessage: (text: string) => void };
  }
}

/** What the app sent last; null until it has. */
export function useFromApp<T>(): T | null {
  const [sent, setSent] = useState<T | null>(null);
  useEffect(() => {
    window.__vertexPreview = (next) => setSent(next as T);
    if (window.__vertexPreviewPending) setSent(window.__vertexPreviewPending as T);
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || e.data?.type !== 'vertex-preview') return;
      setSent(e.data.live as T);
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      delete window.__vertexPreview;
    };
  }, []);
  return sent;
}

export type ToApp =
  | { type: 'edit'; part: string; /** The one line of it that was pressed, by its name in the card's details. */ field?: string }
  /** The card is on the page: what the app showed in its place can go. */
  | { type: 'drawn' }
  | { type: 'pick'; key: string }
  | { type: 'height'; height: number }
  | { type: 'reading'; phase: 'loading' | 'reading'; progress: number }
  | { type: 'read'; result: CardReading };

export function toApp(message: ToApp) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  else if (window.parent !== window) window.parent.postMessage({ from: 'vertex-part', ...message }, '*');
}

/** Tells the app how tall the page is, now and whenever it changes, so its screen gives it that much room. */
export function useHeightInApp(ref: React.RefObject<HTMLElement | null>, ready: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready) return;
    const tell = () => toApp({ type: 'height', height: Math.ceil(el.getBoundingClientRect().height) });
    const seen = new ResizeObserver(tell);
    seen.observe(el);
    tell();
    return () => seen.disconnect();
  }, [ref, ready]);
}

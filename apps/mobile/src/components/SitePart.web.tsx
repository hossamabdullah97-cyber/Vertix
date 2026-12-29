import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { WEB_BASE } from '@/lib/config';
import type { FromSite, SitePartProps } from './SitePart';

export type { CardReading } from './SitePart';

/** The browser build (previews and tests): the same page in a frame, sent each change by message. */
export function SitePart({ path, live, onMessage, touch = true, fit, onLoaded, style }: SitePartProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const at = useRef(0);

  useEffect(() => {
    if (!loaded || !live) return;
    const send = () => {
      at.current = Date.now();
      frame.current?.contentWindow?.postMessage({ type: 'vertex-preview', live }, '*');
    };
    // The page listens once React has started, which can be after its load event.
    const wait = at.current + 110 - Date.now();
    const later = at.current ? [setTimeout(send, Math.max(0, wait))] : [0, 400, 1500].map((ms) => setTimeout(send, ms));
    return () => later.forEach(clearTimeout);
  }, [loaded, live]);

  const hear = useRef(onMessage);
  hear.current = onMessage;
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data?.from === 'vertex-part') hear.current?.(e.data as FromSite);
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);

  return (
    <View style={[{ overflow: 'hidden' }, style]} pointerEvents={touch ? 'auto' : 'none'}>
      <iframe ref={frame} title="card" onLoad={() => (setLoaded(true), onLoaded?.())} src={`${WEB_BASE}${path}`} style={fit ? { position: 'absolute', top: 0, left: 0, border: 0, width: 390, height: `${(390 / fit) * 100}%`, transform: `scale(${fit / 390})`, transformOrigin: 'top left' } : { border: 0, width: '100%', height: '100%' }} />
    </View>
  );
}

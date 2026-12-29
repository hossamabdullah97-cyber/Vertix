import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { WEB_BASE } from '@/lib/config';
import { useColors } from '@/lib/theme';
import { sessionScript } from '@/lib/web-session';

/** What the website's reader found on a photo of a paper card (apps/web/lib/read-card.ts). */
export type CardReading =
  | {
      ok: true;
      contact: { name: string | null; nameAlt: string | null; title: string | null; company: string | null; emails: string[]; phones: string[]; website: string | null; address: string | null };
    }
  | { ok: false; error: 'notCard' | 'read' };

export type FromSite =
  | { type: 'edit'; part: string; /** The one line of it that was pressed, by its name in the card's details. */ field?: string }
  | { type: 'drawn' }
  | { type: 'pick'; key: string }
  | { type: 'height'; height: number }
  | { type: 'reading'; phase: 'loading' | 'reading'; progress: number }
  | { type: 'read'; result: CardReading };

export interface SitePartProps {
  /** Under /preview: the only pages shown this way. */
  path: string;
  /** What it draws: handed over before it loads, and again with each change. */
  live?: unknown;
  /** Something else is shown while it loads: no wheel. */
  quiet?: boolean;
  onLoaded?: () => void;
  onMessage?: (m: FromSite) => void;
  scroll?: boolean;
  /** Whether a finger does anything on it. */
  touch?: boolean;
  /** Whether a tapped link opens, in the browser. */
  follow?: boolean;
  /** Shown this wide, laid out as on a phone. The page sees to it by its address; only the browser build has to be told. */
  fit?: number;
  style?: StyleProp<ViewStyle>;
}

/** How often, at most, a page is told of a change. */
const EVERY = 110;

/**
 * A piece of the website drawn inside a screen of the app, so the card (and
 * each look it could have) is exactly what visitors see. The page takes what
 * it draws from window.__vertexPreview, or __vertexPreviewPending before it
 * is ready, and answers with messages (apps/web/lib/app-bridge.ts).
 */
export function SitePart({ path, live, onMessage, scroll = false, touch = true, follow = false, quiet = false, onLoaded, style }: SitePartProps) {
  const c = useColors();
  const ref = useRef<WebView>(null);
  const [script, setScript] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [first] = useState(() => (live ? JSON.stringify(live) : null));
  const last = useRef({ sent: null as string | null, at: 0 });

  useEffect(() => {
    void sessionScript().then(setScript);
  }, []);
  useEffect(() => {
    if (!loaded || !live) return;
    const send = () => {
      const now = JSON.stringify(live);
      if (now === last.current.sent) return;
      last.current = { sent: now, at: Date.now() };
      ref.current?.injectJavaScript(`window.__vertexPreviewPending=${now};window.__vertexPreview&&window.__vertexPreview(window.__vertexPreviewPending);true;`);
    };
    // The page is drawn again for each: not for every letter of a word typed quickly.
    const wait = last.current.at + EVERY - Date.now();
    if (wait <= 0) return send();
    const timer = setTimeout(send, wait);
    return () => clearTimeout(timer);
  }, [loaded, live]);

  const again = () => {
    last.current = { sent: null, at: 0 };
    setLoaded(false);
    ref.current?.reload();
  };

  return (
    <View style={[{ overflow: 'hidden' }, style]} pointerEvents={touch ? 'auto' : 'none'}>
      {script ? (
        <WebView
          ref={ref}
          source={{ uri: `${WEB_BASE}${path}` }}
          // The first copy goes in before the page loads, so it never shows the card without the edits.
          injectedJavaScriptBeforeContentLoaded={`${script}\n${first ? `window.__vertexPreviewPending=${first};` : ''}true;`}
          onLoadEnd={() => {
            setLoaded(true);
            onLoaded?.();
          }}
          onMessage={(e) => {
            try {
              onMessage?.(JSON.parse(e.nativeEvent.data) as FromSite);
            } catch {
              // not one of ours
            }
          }}
          // The phone closed the page to save memory: it is opened again.
          onContentProcessDidTerminate={again}
          onRenderProcessGone={again}
          scrollEnabled={scroll}
          nestedScrollEnabled={scroll}
          showsVerticalScrollIndicator={false}
          textZoom={100}
          sharedCookiesEnabled
          style={{ flex: 1, backgroundColor: 'transparent' }}
          onShouldStartLoadWithRequest={(req) => {
            if (req.url === 'about:blank' || req.url.startsWith(`${WEB_BASE}/preview/`)) return true;
            if (follow) void WebBrowser.openBrowserAsync(req.url);
            return false;
          }}
        />
      ) : null}
      {!loaded && !quiet && <ActivityIndicator style={{ position: 'absolute', top: 40, alignSelf: 'center' }} color={c.accent} />}
    </View>
  );
}

import { useCallback, useRef, useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { WEB_BASE } from '@/lib/config';
import { LOGO_SCRIPT } from '@/web/logo-script';

export interface LogoRead {
  colors: string[];
  /** The logo as one colour on nothing, as a data: address; null when it was not asked for or cannot be made. */
  mark: string | null;
}
const NOTHING: LogoRead = { colors: [], mark: null };

/** What a page runs to read a logo: the website's own code (lib/logo.ts), then an answer. */
export const readScript = (src: string, mark: boolean) => `${LOGO_SCRIPT}
(async () => {
  const src = ${JSON.stringify(src)};
  const colors = await logoColors(src).catch(() => []);
  const file = ${mark} ? await logoMark(src).catch(() => null) : null;
  const drawn = file && (await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(null); f.readAsDataURL(file); }));
  return { colors, mark: drawn || null };
})()`;

/**
 * Reads the colours of a picture, which needs a browser's canvas: a page out
 * of sight does it, with the website's own code, and closes.
 */
export function useLogoReader(): { read: (src: string, mark?: boolean) => Promise<LogoRead>; reader: ReactElement | null } {
  const [job, setJob] = useState<{ n: number; script: string } | null>(null);
  const jobs = useRef<{ n: number; script: string; done: (r: LogoRead) => void }[]>([]);
  const count = useRef(0);

  const finish = useCallback((n: number, r: LogoRead) => {
    const [first] = jobs.current;
    if (first?.n !== n) return;
    jobs.current.shift();
    first.done(r);
    setJob(jobs.current[0] ?? null);
  }, []);
  const read = useCallback(
    (src: string, mark = false) =>
      new Promise<LogoRead>((done) => {
        if (!src) return done(NOTHING);
        const n = ++count.current;
        jobs.current.push({ n, script: readScript(src, mark), done });
        if (jobs.current.length === 1) setJob(jobs.current[0]!);
        // A picture that never opens is one with no colours.
        setTimeout(() => finish(n, NOTHING), 12_000);
      }),
    [finish],
  );

  const reader = job ? (
    <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView
        key={job.n}
        source={{ html: '<!doctype html><meta charset="utf-8">', baseUrl: `${WEB_BASE}/preview/` }}
        originWhitelist={['*']}
        injectedJavaScript={`${job.script}.then((r) => window.ReactNativeWebView.postMessage(JSON.stringify(r)), () => window.ReactNativeWebView.postMessage('null'));true;`}
        onMessage={(e) => finish(job.n, (JSON.parse(e.nativeEvent.data) as LogoRead | null) ?? NOTHING)}
      />
    </View>
  ) : null;
  return { read, reader };
}

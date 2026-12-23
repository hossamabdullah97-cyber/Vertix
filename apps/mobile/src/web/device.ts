// Copied from packages/shared/src/index.ts by scripts/sync-web.mjs: change it there.
export type DeviceKind = 'phone' | 'tablet' | 'desktop';

export interface DeviceInfo {
  browser: string | null;
  os: string | null;
  kind: DeviceKind;
}

/**
 * What a browser's user agent says it is, in words a person recognises:
 * "Chrome", "iPhone", "phone". Unknown parts stay null rather than guessed.
 */
export function describeDevice(ua: string | null | undefined): DeviceInfo {
  const s = ua ?? '';
  // The Vertex Connect app names itself (apps/mobile/src/lib/api.ts).
  const browser = /VertexConnectApp\//.test(s)
    ? 'Vertex app'
    : /Edg(e|A|iOS)?\//.test(s)
    ? 'Edge'
    : /OPR\/|Opera/.test(s)
      ? 'Opera'
      : /SamsungBrowser\//.test(s)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS\//.test(s)
          ? 'Firefox'
          : /Chrome\/|CriOS\//.test(s)
            ? 'Chrome'
            : /Safari\//.test(s) && /Version\//.test(s)
              ? 'Safari'
              : null;
  const os = /iPhone/.test(s)
    ? 'iPhone'
    : /iPad/.test(s)
      ? 'iPad'
      : /Android/.test(s)
        ? 'Android'
        : /Windows/.test(s)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(s)
            ? 'macOS'
            : /CrOS/.test(s)
              ? 'ChromeOS'
              : /Linux/.test(s)
                ? 'Linux'
                : null;
  const kind: DeviceKind = /iPad|Tablet/.test(s) || (/Android/.test(s) && !/Mobile/.test(s)) ? 'tablet' : /Mobi|iPhone/.test(s) ? 'phone' : 'desktop';
  return { browser, os, kind };
}


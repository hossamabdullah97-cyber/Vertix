import { SERVER_API_URL, type PublicCard, type PublicCardLocked } from './api';

/** What the pictures made from a card (its link preview, the face in an email signature) share. */

/**
 * The fonts ship with the app (assets/fonts), so Arabic names draw correctly
 * without a request to a font service. Loaded once per worker.
 */
let fontData: Promise<[ArrayBuffer, ArrayBuffer]> | null = null;
export function loadFonts() {
  fontData ??= Promise.all([
    fetch(new URL('../assets/fonts/IBMPlexSansArabic-Regular.ttf', import.meta.url)).then((r) => r.arrayBuffer()),
    fetch(new URL('../assets/fonts/IBMPlexSansArabic-SemiBold.ttf', import.meta.url)).then((r) => r.arrayBuffer()),
  ]);
  return fontData;
}

/** A picture's bytes, with a time limit; null when it is slow, too big or of none of these types. */
export async function pictureBytes(url: string, types = /^image\/(jpe?g|png)$/, maxBytes = 2 * 1024 * 1024): Promise<{ type: string; bytes: ArrayBuffer } | null> {
  if (!/^https?:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !types.test(type)) return null;
    const bytes = await res.arrayBuffer();
    return bytes.byteLength > maxBytes ? null : { type, bytes };
  } catch {
    return null;
  }
}

/**
 * A photo as a data URL, or null. Fetched here, with a time limit, so a slow
 * or broken photo leaves the initials instead of failing the whole preview.
 */
export async function photo(url: string, maxBytes?: number): Promise<string | null> {
  const got = await pictureBytes(url, undefined, maxBytes);
  if (!got) return null;
  let bin = '';
  const bytes = new Uint8Array(got.bytes);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${got.type};base64,${btoa(bin)}`;
}

/**
 * The card from the API, trying once more after a moment: null when there is
 * no such card, 'away' when the API could not answer (restarting, down).
 */
export async function cardFor(apiPath: string, headers: Record<string, string>): Promise<PublicCard | PublicCardLocked | null | 'away'> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${SERVER_API_URL}${apiPath}`, { cache: 'no-store', headers, signal: AbortSignal.timeout(3000) });
      if (res.ok) return (await res.json()) as PublicCard | PublicCardLocked;
      if (res.status < 500 && res.status !== 429) return null;
    } catch {
      // not reached: try again
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 1000));
  }
  return 'away';
}

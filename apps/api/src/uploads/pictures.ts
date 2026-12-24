type Sharp = (typeof import('sharp'))['default'];

/** What failed, for someone who cannot see this machine: its code and first lines, without folders. */
export const why = (e: Error & { code?: string }): string =>
  [e.code, ...String(e.message).split('\n').slice(0, 6)]
    .filter(Boolean)
    .join(' | ')
    .replace(/(?:\/[^\s/:'"`]+)+\//g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 400);

let library: Promise<{ sharp: Sharp | null; is: string }> | undefined;

/**
 * The library that reads and cuts pictures. Its own program for this machine is
 * the fast one; where a host does not let that run, it falls back by itself to
 * the same library in WebAssembly (`@img/sharp-wasm32`, kept at the same version
 * in package.json). `is` says which, for /api/health.
 */
export function pictures() {
  library ??= import('sharp').then(
    ({ default: sharp }) => ({ sharp, is: 'emscripten' in sharp.versions ? 'wasm' : 'native' }),
    (e: Error & { code?: string }) => ({ sharp: null, is: `off: ${why(e)}` }),
  );
  return library;
}

type Sharp = (typeof import('sharp'))['default'];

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
    // The codes of what failed, without folders.
    (e: Error) => ({ sharp: null, is: `off: ${[...new Set(String(e.message).match(/\b(?:ERR_\w+|E[A-Z]{4,}|GLIBC\w*_[\d.]+|Requires [^\n/]{0,40})/g) ?? ['unknown'])].slice(0, 4).join(', ')}` }),
  );
  return library;
}

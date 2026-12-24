import { createRequire } from 'node:module';
import { join } from 'node:path';

type Sharp = (typeof import('sharp'))['default'];

/** What failed, for someone who cannot see this machine: its code and first lines, without folders. */
export const why = (e: Error & { code?: string }): string =>
  [e.code, ...String(e.message).split('\n').slice(0, 6)]
    .filter(Boolean)
    .join(' | ')
    .replace(/(?:\/[^\s/:'"`]+)+\//g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 400);

type Library = { sharp: Sharp | null; is: string };
const named = (sharp: Sharp): string => ('emscripten' in sharp.versions ? 'wasm' : 'native');

let library: Promise<Library> | undefined;

/**
 * The library that reads and cuts pictures: the installed one, else the copy
 * the Hostinger build keeps beside this code (scripts/hostinger/pictures.mjs).
 * Either uses its own program for this machine, the fast one, and where that
 * may not run falls back by itself to the same library in WebAssembly
 * (`@img/sharp-wasm32`, kept at the same version in package.json). `is` says
 * which, for /api/health.
 */
export function pictures(copy = join(__dirname, '../pictures')): Promise<Library> {
  library ??= import('sharp').then(
    ({ default: sharp }) => ({ sharp, is: named(sharp) }),
    (e: Error) => {
      try {
        const sharp = createRequire(join(copy, 'index.js'))('sharp') as Sharp;
        return { sharp, is: `${named(sharp)}, from the build's copy` };
      } catch (again) {
        return { sharp: null, is: `off: ${why(e)} || copy: ${why(again as Error)}` };
      }
    },
  );
  return library;
}

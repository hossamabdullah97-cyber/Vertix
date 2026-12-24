// Puts a whole copy of sharp (what cuts and draws pictures) in the API's own
// build, as Next's standalone server does for the website. On Hostinger a part
// of it (detect-libc) is missing from node_modules by the time the API runs,
// though it was there for the build; the build's own files arrive whole.
// apps/api/src/uploads/pictures.ts reads this copy when sharp does not load.
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Where a package a file needs is: its own node_modules first, then those above, as Node looks. */
function find(name, from) {
  for (let at = from; ; at = dirname(at)) {
    const here = join(at, 'node_modules', name);
    if (existsSync(join(here, 'package.json'))) return realpathSync(here);
    if (at === dirname(at)) return null;
  }
}

/** Copies the packages, and all they need that is installed here, as plain folders side by side. Says which. */
export function copyWhole(names, from, to) {
  const done = new Map();
  const take = (name, at, optional) => {
    if (done.has(name)) return;
    const dir = find(name, at);
    if (!dir) {
      if (optional) return;
      throw new Error(`${name} is not installed`);
    }
    done.set(name, dir);
    const p = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    for (const n of Object.keys(p.dependencies ?? {})) take(n, dir, false);
    for (const n of Object.keys(p.optionalDependencies ?? {})) take(n, dir, true);
  };
  for (const n of names) take(n, from, false);
  rmSync(to, { recursive: true, force: true });
  for (const [name, dir] of done) {
    mkdirSync(dirname(join(to, 'node_modules', name)), { recursive: true });
    cpSync(dir, join(to, 'node_modules', name), { recursive: true, dereference: true, filter: (f) => !f.slice(dir.length).includes('node_modules') });
  }
  return [...done.keys()];
}

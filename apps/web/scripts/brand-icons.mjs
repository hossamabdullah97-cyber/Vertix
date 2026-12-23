// Makes the app's icons from the one drawing of the mark (components/brand/VMark.tsx).
// Run after changing the mark: node scripts/brand-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const mobile = join(web, '../mobile/assets');
// Next brings sharp; it is not a dependency of its own.
const require = createRequire(createRequire(join(web, 'package.json')).resolve('next/package.json'));
const sharp = require('sharp');

const BLUE = '#1557e6';
const paths = [...readFileSync(join(web, 'components/brand/VMark.tsx'), 'utf8').matchAll(/<path d="([^"]+)"/g)].map((m) => `<path d="${m[1]}"/>`).join('');

/** The mark at `share` of the picture's width, on a tile (rounded by `radius`, 0-1) or on nothing. */
const svg = (share, { tile = null, radius = 0, ink = '#fff' } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${tile ? `<rect width="100" height="100" rx="${radius * 100}" fill="${tile}"/>` : ''}<g fill="${ink}" transform="translate(${50 - share * 50} ${50 - share * 50}) scale(${share})">${paths}</g></svg>`;

const png = (file, size, art) => sharp(Buffer.from(art), { density: 72 * Math.ceil(size / 100) }).resize(size, size).png().toFile(file);

writeFileSync(join(web, 'app/icon.svg'), svg(0.62, { tile: BLUE, radius: 0.24 }) + '\n');
const icons = join(web, 'public/icons');
await Promise.all([
  png(join(icons, 'icon-192.png'), 192, svg(0.52, { tile: BLUE, radius: 0.24 })),
  png(join(icons, 'icon-512.png'), 512, svg(0.52, { tile: BLUE, radius: 0.24 })),
  // Phones cut their own shape out of these two, so the colour runs to the edge.
  png(join(icons, 'icon-maskable-512.png'), 512, svg(0.42, { tile: BLUE })),
  png(join(icons, 'apple-touch-icon.png'), 180, svg(0.52, { tile: BLUE })),
  png(join(icons, 'badge-96.png'), 96, svg(0.86)),
  png(join(mobile, 'icon.png'), 1024, svg(0.52, { tile: BLUE })),
  png(join(mobile, 'adaptive-icon.png'), 1024, svg(0.42)),
  png(join(mobile, 'splash-icon.png'), 1024, svg(0.42)),
  png(join(mobile, 'notification-icon.png'), 96, svg(0.86)),
]);

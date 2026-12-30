/**
 * The app and the website are one product: what a card can hold, how it looks
 * and what each thing is called come from the website's own files, copied here
 * (Expo builds this folder alone). Run after changing one of them there:
 *   node scripts/sync-web.mjs
 * With --check it only says what differs, as src/web/sync.test.ts does.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(app, '../web');
const RULES = ['accounts', 'actions', 'analytics', 'apiErrors', 'backdrop', 'brandIcons', 'card-preview', 'card-text', 'color', 'company-report', 'contact-sync', 'covers', 'crm', 'export-leads', 'format', 'help', 'import-leads', 'import-members', 'integrations', 'lead-lists', 'link-kinds', 'look', 'mentions', 'notifications', 'occasions', 'palette', 'paymentBrands', 'permissions', 'phone-display', 'profile', 'profileI18n', 'qr-art', 'role-guide', 'signature', 'templates', 'timeline', 'visit-source', 'work'];
const WORDS = ['analytics', 'billing', 'cardEditor', 'cards', 'common', 'company', 'crm', 'dashboard', 'integrations', 'nav', 'nfc', 'notifications', 'organizations', 'paymentLinks', 'settings', 'teams'];

/** The same file, reading its neighbours here and the website's address from the app's settings. */
const adapt = (from, text) =>
  `// Copied from ${from} by scripts/sync-web.mjs: change it there.\n` +
  text
    .replace(/from '@vertex\/shared'/g, "from './shared'")
    .replace(/from '@\/lib\//g, "from './")
    .replace(/typeof window === 'undefined' \? '' : window\.location\.origin/g, 'WEB_BASE')
    .replace(/^/, () => (/window\.location\.origin/.test(text) ? "import { WEB_BASE } from '@/lib/config';\n" : ''))
    .replace(/\bReact\.CSSProperties\b/g, 'Record<string, string>');

/** One part of a longer file, from a line to the end of a function. */
const part = (text, from, to) => {
  const [a, b] = [text.indexOf(from), text.indexOf(to)];
  if (a < 0 || b < 0) throw new Error(`Not found: ${a < 0 ? from : to}`);
  return `${text.slice(a, text.indexOf('\n}\n', b) + 3)}\n`;
};

/** What lies between two lines. */
const between = (text, from, to) => {
  const [a, b] = [text.indexOf(from), text.indexOf(to)];
  if (a < 0 || b < a) throw new Error(`Not found: ${a < 0 ? from : to}`);
  return `${text.slice(a, b).trimEnd()}\n`;
};

/** Reading a logo's colours needs a browser's canvas: the website's own code for it, to run in a page the app opens out of sight. */
function logoScript(read) {
  const source = ['palette', 'logo']
    .map((n) => read(join(web, 'lib', `${n}.ts`)))
    .join('\n')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.None, removeComments: true } }).outputText;
  return `// Made from apps/web/lib/{palette,logo}.ts by scripts/sync-web.mjs: change them there.\nexport const LOGO_SCRIPT = ${JSON.stringify(js)};\n`;
}

/** Every copy as it should be: where it goes, and its text. */
function copies() {
  const read = (p) => readFileSync(p, 'utf8');
  return [
    ...RULES.map((n) => [join(app, 'src/web', `${n}.ts`), adapt(`apps/web/lib/${n}.ts`, read(join(web, 'lib', `${n}.ts`)))]),
    [join(app, 'src/web/team-look.ts'), adapt('packages/shared/src/team-look.ts', read(join(app, '../../packages/shared/src/team-look.ts')))],
    [join(app, 'src/web/app-control.ts'), adapt('packages/shared/src/app-control.ts', read(join(app, '../../packages/shared/src/app-control.ts')))],
    [join(app, 'src/web/work-days.ts'), adapt('packages/shared/src/index.ts', part(read(join(app, '../../packages/shared/src/index.ts')), 'const SUN_THU_ZONES', 'export function defaultWorkDays'))],
    [join(app, 'src/web/capabilities.ts'), adapt('packages/shared/src/index.ts', part(read(join(app, '../../packages/shared/src/index.ts')), 'export const PERMISSION_AREAS', 'export function capabilitiesOf'))],
    [join(app, 'src/web/ready-messages.ts'), adapt('packages/shared/src/index.ts', part(read(join(app, '../../packages/shared/src/index.ts')), 'export const TEMPLATE_FIELDS', 'export function renderTemplate'))],
    [join(app, 'src/web/field-values.ts'), adapt('packages/shared/src/index.ts', `import type { CustomFieldDef, CustomFieldValue } from './shared';\n\n${part(read(join(app, '../../packages/shared/src/index.ts')), 'export function coerceFieldValue', 'export function coerceFieldValue')}`)],
    [join(app, 'src/web/device.ts'), adapt('packages/shared/src/index.ts', part(read(join(app, '../../packages/shared/src/index.ts')), 'export type DeviceKind', 'export function describeDevice'))],
    [join(app, 'src/web/company-shapes.ts'), adapt('packages/shared/src/index.ts', `import type { LostReason } from './shared';\n\n${between(read(join(app, '../../packages/shared/src/index.ts')), 'export const SALE_SOURCES', '/** Why a date range cannot')}`)],
    [join(app, 'src/web/logo-script.ts'), logoScript(read)],
    ...['en', 'ar'].flatMap((l) => WORDS.map((n) => [join(app, 'src/locales/web', l, `${n}.json`), read(join(web, 'locales', l, `${n}.json`))])),
  ];
}

const check = process.argv.includes('--check');
let behind = 0;
for (const [to, text] of copies()) {
  if (existsSync(to) && readFileSync(to, 'utf8') === text) continue;
  behind += 1;
  if (check) console.error(`Differs from the website: ${relative(app, to)}`);
  else {
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, text);
  }
}
if (check && behind) {
  console.error('Run: node scripts/sync-web.mjs');
  process.exit(1);
}

import type { AppPart } from '@/web/app-control';

/** Which part of the app a page belongs to, of those that can be switched off. */
const PAGES: [RegExp, AppPart][] = [
  [/^\/scan$/, 'scan'],
  [/^\/chips?$/, 'chips'],
  [/^\/card\/backdrop\//, 'backdrop'],
  [/^\/card\/signature\//, 'signature'],
  [/^\/follow-ups$/, 'followUps'],
  [/^\/crm\/import$/, 'import'],
  [/^\/company\/(integrations|sso)$/, 'integrations'],
  [/^\/register$/, 'register'],
];
export const partOf = (path: string): AppPart | null => PAGES.find(([at]) => at.test(path))?.[1] ?? null;

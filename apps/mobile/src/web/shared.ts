/** What the copied rules take from packages/shared (its schemas need zod, which the app does not carry). */
export { TEAM_LOCKS, teamLookFrom, teamLookOf, withTeamLook, type TeamLock, type TeamLook } from './team-look';
export { capabilitiesOf, hasCapability, type PermissionArea, type PermissionLevel } from './capabilities';
export { defaultWorkDays } from './work-days';

export type SectionType = 'BIO' | 'SOCIAL' | 'PORTFOLIO' | 'BOOKING' | 'VIDEO' | 'CREDENTIALS' | 'CLIENTS' | 'PROJECTS' | 'MENU' | 'FILE' | 'OFFERS' | 'HOURS' | 'BRANCHES' | 'TEAM' | 'REVIEWS' | 'BEFORE_AFTER' | 'FAQ';

export { coerceFieldValue } from './field-values';
export { renderTemplate, TEMPLATE_FIELDS, type TemplateField } from './ready-messages';

/** A workspace's own field on its leads. */
export const CUSTOM_FIELD_TYPES = ['TEXT', 'NUMBER', 'DATE', 'SELECT', 'CHECKBOX', 'URL'] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];
export const MAX_CUSTOM_FIELDS = 30;
export interface CustomFieldDef {
  id: string;
  label: string;
  type: CustomFieldType;
  options: string[];
  order: number;
}
export type CustomFieldValue = string | number | boolean;

/** Someone a note can name: a teammate who can see the lead. */
export interface Mentionable {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

/** A named run of days (an exhibition, a campaign) marked on the charts. */
export interface Occasion {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
}

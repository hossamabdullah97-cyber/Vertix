/** What the copied rules take from packages/shared (its schemas need zod, which the app does not carry). */
export { TEAM_LOCKS, teamLookFrom, teamLookOf, withTeamLook, type TeamLock, type TeamLook } from './team-look';
export { capabilitiesOf, hasCapability, type PermissionArea, type PermissionLevel } from './capabilities';
export { defaultWorkDays } from './work-days';

export type SectionType = 'BIO' | 'SOCIAL' | 'PORTFOLIO' | 'BOOKING' | 'VIDEO' | 'CREDENTIALS' | 'CLIENTS' | 'PROJECTS' | 'MENU' | 'FILE' | 'OFFERS' | 'HOURS' | 'BRANCHES' | 'TEAM' | 'REVIEWS' | 'BEFORE_AFTER' | 'FAQ';

export * from './company-shapes';
export { coerceFieldValue } from './field-values';
export { renderTemplate, TEMPLATE_FIELDS, type TemplateField } from './ready-messages';

/** Why a deal was lost, in a tap. */
export const LOST_REASONS = ['PRICE', 'SLOW', 'COMPETITOR', 'TIMING', 'OTHER'] as const;
export type LostReason = (typeof LOST_REASONS)[number];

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
  /** What it cost, for those who run the workspace; left out for everyone else. */
  cost?: number | null;
}

/** Leads from a spreadsheet: as many rows as the server takes at once, and from one file. */
export const LEAD_IMPORT_BATCH = 500;
export const LEAD_IMPORT_MAX = 5000;
export interface ImportLeadRow {
  line: number;
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  title?: string;
  note?: string;
  stageId?: string;
  value?: number;
  temperature?: 'HOT' | 'WARM' | 'COLD';
  owner?: string;
  createdOn?: string;
  customFields?: Record<string, string | number | boolean>;
}
export interface ImportRowResult {
  line: number;
  outcome: 'create' | 'fill' | 'duplicate' | 'invalid';
  problem?: 'empty' | 'badEmail' | 'badDate';
  notices?: ('unknownOwner' | 'unknownStage' | 'badField')[];
  leadId?: string;
}
export interface ImportLeadsResult {
  created: number;
  filled: number;
  duplicates: number;
  invalid: number;
  rows: ImportRowResult[];
}

/** A company's own sign-in: its domains, and the app at its provider. */
export type SsoProvider = 'GOOGLE' | 'MICROSOFT' | 'OIDC';
export interface SsoView {
  connection: {
    provider: SsoProvider;
    issuer: string;
    tenantId: string | null;
    clientId: string;
    testedAt: string | null;
    enforced: boolean;
    autoJoin: boolean;
    joinRole: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
    lastUsedAt: string | null;
  } | null;
  domains: { id: string; domain: string; record: string; verifiedAt: string | null }[];
  redirectUri: string;
}

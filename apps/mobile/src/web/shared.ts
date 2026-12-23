/** What the copied rules take from packages/shared (its schemas need zod, which the app does not carry). */
export { TEAM_LOCKS, teamLookFrom, teamLookOf, withTeamLook, type TeamLock, type TeamLook } from './team-look';
export { capabilitiesOf, hasCapability, type PermissionArea, type PermissionLevel } from './capabilities';
export { defaultWorkDays } from './work-days';

export type SectionType = 'BIO' | 'SOCIAL' | 'PORTFOLIO' | 'BOOKING' | 'VIDEO' | 'CREDENTIALS' | 'CLIENTS' | 'PROJECTS' | 'MENU' | 'FILE' | 'OFFERS' | 'HOURS' | 'BRANCHES' | 'TEAM' | 'REVIEWS' | 'BEFORE_AFTER' | 'FAQ';

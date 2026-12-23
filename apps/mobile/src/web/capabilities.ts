// Copied from packages/shared/src/index.ts by scripts/sync-web.mjs: change it there.
export const PERMISSION_AREAS = [
  { id: 'people', levels: ['basic', 'full'] },
  { id: 'teams', levels: ['basic', 'full'] },
  { id: 'cards', levels: ['basic', 'full'] },
  { id: 'leads', levels: ['basic', 'full'] },
  { id: 'chips', levels: ['basic'] },
  { id: 'analytics', levels: ['basic'] },
  { id: 'workspace', levels: ['basic', 'full'] },
  { id: 'integrations', levels: ['basic', 'full'] },
  { id: 'billing', levels: ['full'] },
] as const;
export type PermissionArea = (typeof PERMISSION_AREAS)[number]['id'];
export type PermissionLevel = 'basic' | 'full';
export const CUSTOM_ROLE_BASES = ['ADMIN', 'MANAGER', 'EMPLOYEE'] as const;
export type CustomRoleBase = (typeof CUSTOM_ROLE_BASES)[number];

const ALL_CAPABILITIES = new Set<string>(PERMISSION_AREAS.flatMap((a) => a.levels.map((l) => `${a.id}:${l}`)));
export const isCapability = (c: string) => ALL_CAPABILITIES.has(c);

/** What a built-in role can do, as capabilities: admins everything, managers every basic level, employees none. */
export function roleCapabilities(role: string): string[] {
  if (role === 'OWNER' || role === 'ADMIN') return PERMISSION_AREAS.flatMap((a) => a.levels.map((l) => `${a.id}:${l}`));
  if (role === 'MANAGER') return PERMISSION_AREAS.filter((a) => (a.levels as readonly string[]).includes('basic')).map((a) => `${a.id}:basic`);
  return [];
}

/** Whether a set of capabilities reaches `level` in `area`; full includes basic. */
export function hasCapability(caps: readonly string[], area: string, level: PermissionLevel): boolean {
  return caps.includes(`${area}:${level}`) || (level === 'basic' && caps.includes(`${area}:full`));
}

/** What someone can do: their custom role's capabilities, or their built-in role's. */
export function capabilitiesOf(role: string | undefined | null, customRole?: { capabilities: string[] } | null): string[] {
  return customRole ? customRole.capabilities : role ? roleCapabilities(role) : [];
}


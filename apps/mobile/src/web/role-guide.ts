// Copied from apps/web/lib/role-guide.ts by scripts/sync-web.mjs: change it there.
/** The built-in roles, from the one that can do most. */
export const ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE'] as const;
export type BuiltInRole = (typeof ROLES)[number];

const ALL: readonly BuiltInRole[] = ROLES;
const RUN: readonly BuiltInRole[] = ['OWNER', 'ADMIN'];
const SEE: readonly BuiltInRole[] = ['OWNER', 'ADMIN', 'MANAGER'];

/**
 * What each built-in role may do. This mirrors the API's @Roles guards; it is
 * a description, not a switchboard, because the four roles are fixed.
 */
export const ROLE_GUIDE: readonly { key: string; perms: readonly { key: string; allow: readonly BuiltInRole[] }[] }[] = [
  {
    key: 'people',
    perms: [
      { key: 'viewMembers', allow: SEE },
      { key: 'invite', allow: RUN },
      { key: 'changeRoles', allow: RUN },
      { key: 'remove', allow: RUN },
    ],
  },
  {
    key: 'teams',
    perms: [
      { key: 'viewTeams', allow: SEE },
      { key: 'manageTeams', allow: RUN },
    ],
  },
  {
    key: 'workspace',
    perms: [
      { key: 'chips', allow: SEE },
      { key: 'branding', allow: RUN },
      { key: 'activity', allow: RUN },
      { key: 'billing', allow: RUN },
      { key: 'ownership', allow: ['OWNER'] },
    ],
  },
  {
    key: 'own',
    perms: [
      { key: 'ownCards', allow: ALL },
      { key: 'ownLeads', allow: ALL },
    ],
  },
];

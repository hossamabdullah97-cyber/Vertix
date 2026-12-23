// Copied from packages/shared/src/team-look.ts by scripts/sync-web.mjs: change it there.
/**
 * The look a company keeps the same on every card of its team. It is stored
 * with the workspace (`branding.team`) and laid over a card as the card is
 * shown, so a change reaches every card at once and none has to be rewritten.
 */

/** The parts of the look a company can keep to itself. */
export const TEAM_LOCKS = ['logo', 'colors', 'font', 'cover'] as const;
export type TeamLock = (typeof TEAM_LOCKS)[number];

type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : {});

/** What of a card's theme each part is. */
const THEME_KEYS: Record<TeamLock, readonly string[]> = {
  logo: ['logo', 'logoMark'],
  colors: ['accent', 'accent2', 'bg', 'mode'],
  font: ['font'],
  cover: ['cover', 'coverH', 'coverDim', 'coverPos'],
};

export interface TeamLook {
  locks: Partial<Record<TeamLock, boolean>>;
  /** The values of the locked parts, as a card's theme holds them. */
  theme: Bag;
  /** The cover's photo; empty when the cover is a colour. */
  coverImage: string;
}

/** The team's look out of the workspace's branding; null when nothing is locked. */
export function teamLookOf(branding: unknown): TeamLook | null {
  const team = bag(bag(branding).team);
  const asked = bag(team.locks);
  const locks: TeamLook['locks'] = {};
  for (const k of TEAM_LOCKS) if (asked[k] === true) locks[k] = true;
  if (!Object.keys(locks).length) return null;
  return { locks, theme: bag(team.theme), coverImage: typeof team.coverImage === 'string' ? team.coverImage : '' };
}

/** The parts of one card's look worth keeping for the team, ready to be stored. */
export function teamLookFrom(theme: unknown, vcardData: unknown, locks: TeamLook['locks']): TeamLook {
  const from = bag(theme);
  const kept: Bag = {};
  for (const k of TEAM_LOCKS) if (k !== 'logo') for (const key of THEME_KEYS[k]) kept[key] = from[key] ?? null;
  const cover = bag(vcardData).coverImage;
  return { locks, theme: kept, coverImage: typeof cover === 'string' ? cover : '' };
}

/** A card as it is shown in its team: the locked parts are the team's, the rest its own. */
export function withTeamLook<T, V>(card: { theme: T; vcardData: V }, branding: unknown): { theme: T; vcardData: V } {
  const team = teamLookOf(branding);
  if (!team) return card;
  const theme: Bag = { ...bag(card.theme) };
  let vcardData = card.vcardData;
  for (const k of TEAM_LOCKS) {
    if (!team.locks[k]) continue;
    // The logo is the workspace's own, which shows once the card names no other.
    for (const key of THEME_KEYS[k]) theme[key] = k === 'logo' ? null : (team.theme[key] ?? null);
    if (k === 'logo') theme.brand = true;
    if (k === 'cover') vcardData = { ...bag(vcardData), coverImage: team.coverImage } as V;
  }
  return { theme: theme as T, vcardData };
}

// Copied from packages/shared/src/index.ts by scripts/sync-web.mjs: change it there.
const SUN_THU_ZONES = new Set([
  'Africa/Cairo', 'Asia/Riyadh', 'Asia/Kuwait', 'Asia/Qatar', 'Asia/Bahrain', 'Asia/Muscat', 'Asia/Amman',
  'Asia/Baghdad', 'Asia/Damascus', 'Asia/Aden', 'Africa/Algiers', 'Africa/Tripoli', 'Africa/Khartoum',
]);

/** The weekdays (0 = Sunday) a card takes meetings on until its owner picks them. */
export function defaultWorkDays(timezone?: string | null, lang?: unknown): number[] {
  return lang === 'ar' || (timezone && SUN_THU_ZONES.has(timezone)) ? [0, 1, 2, 3, 4] : [1, 2, 3, 4, 5];
}


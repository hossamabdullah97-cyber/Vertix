// Copied from apps/web/lib/phone-display.ts by scripts/sync-web.mjs: change it there.
/**
 * A phone number spaced for reading, as people write it: "+20 100 111 2223",
 * "0100 111 2223". Egyptian mobiles only, the form most cards here hold; any
 * other number, or one its owner already spaced, is shown as typed.
 */
export function spacedPhone(raw: string): string {
  const m = /^(\+20|0020|0)(1[0125]\d)(\d{3})(\d{4})$/.exec(raw.trim());
  if (!m) return raw;
  const [, code, net, a, b] = m;
  return code === '0' ? `0${net} ${a} ${b}` : `+20 ${net} ${a} ${b}`;
}

// Copied from apps/web/lib/faces.ts by scripts/sync-web.mjs: change it there.
/** Someone without a photo: the colour their name always has, in the app and on the website. */
const FACES = ['#6A4BE0', '#0E8C7F', '#C2521B', '#1F7A4A', '#B02F63', '#45658A', '#1557E6', '#9A6200'];

export function faceColor(name: string | null | undefined): string {
  let h = 0;
  for (const ch of (name ?? '').trim()) h = (h * 31 + ch.codePointAt(0)!) % 9973;
  return FACES[h % FACES.length]!;
}

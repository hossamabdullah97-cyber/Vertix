import { luminance, shade, textOn } from '@/web/color';
import type { Layout, Look } from '@/web/look';
import { brandOf, buildProfile } from '@/web/profile';
import { qrColor, qrMarkOf, type QrLook } from '@/web/qr-art';
import { teamLookOf, withTeamLook } from '@/web/team-look';
import type { FullCard } from './card-editor';
import type { EditorOrg } from './studio';

/** What the top of a card is drawn from. */
export interface CardFace {
  layout: Layout;
  look: Look;
  name: string;
  title: string;
  company: string;
  avatar: string;
  /** The company's logo, for whoever has no photo. */
  logo: string;
  /** Its shape alone, for a cover drawn with it. */
  mark: string;
  /** What fills the cover: a photo of theirs or a ready one; empty when it is the card's colour. */
  photo: string;
  circle: boolean;
  /** What the card is written on below its cover, and in what. */
  surface: string;
  ink: string;
  /** The name's panel, and what is written on it. */
  panel: string;
  onPanel: string;
  /** What is written at the very top, the phone's own clock included: white or near-black. */
  top: '#FFFFFF' | '#14171C';
  /** How its QR code is drawn, in which colour, and what stands in its middle. */
  code: QrLook & { color: string; picture: string };
  /** The card's colour, deep enough to be read on white. */
  deep: string;
}

const WHITE = '#FFFFFF';
const INK = '#14171C';

/**
 * A card as the website draws it (buildProfile, and the layouts of
 * PublicProfile.tsx): the team's look laid over it, its logo where there is no
 * photo, and what fills its top. `dark` is the phone's, for a card that follows it.
 */
export function faceOf(card: Pick<FullCard, 'slug' | 'theme' | 'vcardData' | 'sections'>, org: EditorOrg | null | undefined, dark: boolean): CardFace {
  const own = { theme: card.theme ?? {}, vcardData: (card.vcardData ?? {}) as Record<string, unknown> };
  const worn = org && org.kind !== 'PERSONAL' && teamLookOf(org.branding) ? withTeamLook(own, org.branding) : own;
  const p = buildProfile({ slug: card.slug, ...worn, sections: (card.sections ?? []).filter((s) => s.type === 'BIO'), actions: [], paymentLinks: [], brand: org ? brandOf(org) : null, fallbackName: ' ' });
  const { look } = p;
  const spot = p.layout === 'spotlight';
  const photo = p.layout === 'minimal' ? '' : spot ? p.avatar || p.coverImage : p.coverImage;
  const night = look.mode === 'dark' || (look.mode === 'auto' && dark);
  const surface = look.bg ?? (night ? '#141416' : WHITE);
  const ink = night ? WHITE : INK;
  const panel = look.accent2 ?? look.accent;
  const written = (ground: string) => (textOn(ground) === '#ffffff' ? WHITE : INK);
  return {
    layout: p.layout,
    look,
    name: p.name.trim(),
    title: p.title.trim(),
    company: (p.company || p.brand?.name || '').trim(),
    avatar: p.avatar,
    logo: p.brand?.logo ?? '',
    mark: p.brand?.mark ?? '',
    photo,
    circle: p.circle,
    surface,
    ink,
    panel,
    onPanel: written(panel),
    top: photo || (p.layout !== 'minimal' && look.cover === 'constellation') ? WHITE : p.layout === 'minimal' ? ink : written(look.accent),
    code: { ...p.qr, color: qrColor(p.qr.ink, look.accent), picture: qrMarkOf(p.qr, { logo: p.brand?.logo, avatar: p.avatar }) },
    deep: luminance(look.accent) > 0.3 ? shade(look.accent, -110) : look.accent,
  };
}

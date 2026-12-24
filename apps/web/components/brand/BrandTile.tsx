import { iconPath } from '@/components/LineIcon';
import { readableOn } from '@/lib/color';
import { SOCIAL_LOGOS } from '@/components/brand/SocialLogos';

/**
 * Marks drawn solid, as the networks draw them, rather than as outlines; the
 * rule says how a mark with a hole in it (YouTube's play, a map pin) is filled.
 * The rest (Instagram, WhatsApp, mail, a globe) are line drawings in their
 * own right and stay stroked.
 */
const SOLID: Record<string, 'nonzero' | 'evenodd'> = {
  facebook: 'nonzero',
  linkedin: 'nonzero',
  twitter: 'nonzero',
  telegram: 'nonzero',
  tiktok: 'nonzero',
  snapchat: 'nonzero',
  phone: 'nonzero',
  youtube: 'evenodd',
  'map-pin': 'evenodd',
};

export function BrandGlyph({ icon, size }: { icon: string; size: number }) {
  const rule = SOLID[icon];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={rule ? 'currentColor' : 'none'}
      fillRule={rule}
      stroke={rule ? 'none' : 'currentColor'}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPath(icon)} />
    </svg>
  );
}

/**
 * A link's network as an app icon: its real logo on its own tile; for a phone,
 * an email or a website, the brand colour with a plain mark. A hairline keeps
 * a white tile apart from a white card, and a black one from a dark card.
 */
export function BrandTile({ icon, color, size, radius }: { icon: string; color: string; size: number; radius: number }) {
  const logo = SOCIAL_LOGOS[icon];
  const tile = logo?.tile ?? color;
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center overflow-hidden"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: tile,
        color: readableOn(color),
        boxShadow: `inset 0 0 0 1px ${tile === '#FFFFFF' ? 'rgba(16,24,40,0.12)' : 'rgba(255,255,255,0.2)'}`,
      }}
    >
      {logo ? logo.mark(size) : <BrandGlyph icon={icon} size={Math.round(size * 0.6)} />}
    </span>
  );
}

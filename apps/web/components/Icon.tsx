import { GLYPHS, OUTLINES } from '@/lib/glyphs';
import { LineIcon } from '@/components/LineIcon';

const ACTION_ICON: Record<string, string> = {
  WHATSAPP: 'whatsapp',
  CALL: 'phone',
  EMAIL: 'mail',
  WEBSITE: 'globe',
  LINKEDIN: 'linkedin',
  BOOK_MEETING: 'calendar',
  REQUEST_QUOTE: 'file-text',
  MAPS: 'map-pin',
  FILE: 'download',
  SAVE_CONTACT: 'user-plus',
  INSTAGRAM: 'instagram',
  FACEBOOK: 'facebook',
  TWITTER: 'twitter',
  YOUTUBE: 'youtube',
  TELEGRAM: 'telegram',
  GITHUB: 'github',
  SNAPCHAT: 'snapchat',
};

export function actionIcon(type: string): string {
  return ACTION_ICON[type] ?? 'link';
}

/**
 * The interface's icons, the app's own: filled for things, bold for signs, in
 * the colour of the words beside them. `outline` draws one by its edge only (a
 * place that is not the open one). A card is drawn with LineIcon instead.
 */
export function Icon({ name, size = 20, className, outline = false }: { name: string; size?: number; className?: string; outline?: boolean }) {
  const glyph = (outline && OUTLINES[name]) || GLYPHS[name];
  if (!glyph) return <LineIcon name={name} size={size} className={className} />;
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" className={className} aria-hidden="true">
      <path d={glyph} />
    </svg>
  );
}

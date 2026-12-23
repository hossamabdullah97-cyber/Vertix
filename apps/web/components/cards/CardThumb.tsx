import type { Card } from '@/lib/client';
import { lookOf } from '@/lib/look';
import { textOn } from '@/lib/color';

/**
 * A card at thumbnail size: its cover (the photo, or the colour), a photo dot
 * and two lines of text. `tall` stands it up as it is on a phone, with the
 * page under the cover.
 */
export function CardThumb({ card, tall = false }: { card: Pick<Card, 'theme'> & Partial<Pick<Card, 'vcardData'>>; tall?: boolean }) {
  const look = lookOf(card.theme, card.vcardData);
  const photo = typeof card.vcardData?.coverImage === 'string' ? card.vcardData.coverImage : '';
  const ink = photo ? '#ffffff' : textOn(look.accent);
  const cover = photo ? { backgroundColor: '#0f141c', backgroundImage: `linear-gradient(rgb(15 20 28 / 0.35), rgb(15 20 28 / 0.35)), url(${JSON.stringify(photo)})` } : { backgroundColor: look.accent };
  if (tall) {
    const page = look.bg ?? (look.mode === 'dark' ? '#16181d' : '#ffffff');
    return (
      <span aria-hidden dir="ltr" className="flex h-14 w-10 shrink-0 flex-col overflow-hidden rounded-[9px] ring-1 ring-ink/10" style={{ background: page }}>
        <span className="flex h-8 flex-col justify-end gap-[3px] rounded-b-[7px] bg-cover bg-center px-1.5 pb-1.5" style={{ ...cover, color: ink }}>
          <span className="h-[3px] w-5 rounded-full bg-current" />
          <span className="h-[2px] w-3 rounded-full bg-current opacity-70" />
        </span>
        <span className="flex justify-between px-1.5 pt-[5px]">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-[7px] w-[7px] rounded-[2.5px]" style={{ background: textOn(page), opacity: 0.22 }} />
          ))}
        </span>
        <span className="mx-1.5 mt-[4px] h-[5px] rounded-[2px]" style={{ background: look.accent }} />
      </span>
    );
  }
  return (
    <span aria-hidden className="relative h-[25px] w-10 shrink-0 overflow-hidden rounded-[6px] bg-cover bg-center ring-1 ring-inset ring-black/10" style={{ ...cover, color: ink }} dir="ltr">
      <span className="absolute left-[5px] top-[5px] h-[7px] w-[7px] rounded-full bg-current opacity-90" />
      <span className="absolute bottom-[9px] left-[5px] h-[2px] w-[18px] rounded-full bg-current opacity-70" />
      <span className="absolute bottom-[5px] left-[5px] h-[2px] w-[12px] rounded-full bg-current opacity-50" />
    </span>
  );
}

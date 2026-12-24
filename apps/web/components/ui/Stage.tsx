import type { CSSProperties, ReactNode } from 'react';
import { textOn } from '@/lib/color';
import { ground, shades } from '@/lib/tint';

const RINGS = Array.from({ length: 30 }, (_, i) => 60 + i * 42);

/** Light over a colour, with wide rings leaving its corner: what a page's top stands on. The light falls at the end, away from the words. */
export function Glow({ color, rings = true, pale = false }: { color: string; rings?: boolean; /** Dark words stand on it, so its shade is left out. */ pale?: boolean }) {
  const [bright, base, deep] = shades(color);
  const stops = `${bright}, ${base} 45%, ${pale ? base : deep}`;
  return (
    <span
      aria-hidden
      className="absolute inset-0 overflow-hidden [background:linear-gradient(235deg,var(--glow))] rtl:[background:linear-gradient(125deg,var(--glow))]"
      style={{ '--glow': stops } as CSSProperties}
    >
      {rings && (
        <svg className="absolute end-0 top-0 h-[620px] w-[620px] overflow-visible rtl:-scale-x-100" viewBox="0 0 620 620" fill="none">
          {RINGS.map((r) => (
            <circle key={r} cx={520} cy={70} r={r} stroke={pale ? '#000' : '#fff'} strokeOpacity={pale ? 0.06 : 0.1} />
          ))}
        </svg>
      )}
    </span>
  );
}

/**
 * The top of a page: whoever or whatever it is about, on their own colour or
 * photo. The words over it are white, or near-black on a pale colour; one in
 * between is deepened until white is read on it (lib/tint.ts), and a photo is
 * shaded at its foot.
 */
export function Stage({ color = '#1557E6', photo, rings = true, className = '', style, children, ...rest }: { color?: string; photo?: string | null; rings?: boolean; className?: string; style?: CSSProperties; children: ReactNode; 'data-testid'?: string }) {
  const pale = !photo && textOn(color) !== '#ffffff';
  return (
    <section {...rest} data-pale={pale || undefined} className={`v-stage-top relative isolate overflow-hidden rounded-[28px] ${pale ? 'text-[#14171c]' : 'text-white'} ${className}`} style={style}>
      <span className="absolute inset-0 -z-10">
        <Glow color={pale ? color : ground(color, '#1557E6')} rings={rings && !photo} pale={pale} />
        {photo && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute inset-0 bg-[linear-gradient(180deg,rgb(10_13_18/0.35),rgb(10_13_18/0.25)_35%,rgb(10_13_18/0.8))]" />
          </>
        )}
      </span>
      {children}
    </section>
  );
}

import Link from 'next/link';
import { VMark } from '@/components/brand/VMark';

/** Sign-up opens the login page on its "create an account" side. */
export const REGISTER = '/login?mode=register';
/** The card first; signing up is what saves it. */
export const START = '/start';

/** The page's column: the same width and gutters in every section. */
export const WRAP = 'mx-auto w-full max-w-[1160px] px-4 sm:px-6';
/** A section's room above and below, and where a link to it stops, under the header. */
export const SECTION = 'scroll-mt-16 py-7 sm:py-14';
/** A soft grey panel on the white page. */
export const TILE = 'rounded-[26px] bg-elevated sm:rounded-[30px]';
/** The page's headings. */
export const H2 = 'text-3xl font-semibold leading-[1.25] tracking-[-0.02em] text-ink [text-wrap:balance] sm:text-[38px] rtl:leading-[1.4] rtl:tracking-normal';

export function Brand() {
  return (
    // Shrinks before anything beside it does, so a phone with large text keeps the header's buttons on screen.
    <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-accent text-white">
        <VMark size={19} />
      </span>
      <span className="truncate whitespace-nowrap text-lg font-semibold tracking-tight text-ink">Vertex Connect</span>
    </Link>
  );
}

/**
 * A section's heading: a plain title and a line under it. No coloured label
 * above it: the title says what the section is.
 */
export function SectionHead({ title, subtitle, id }: { title: string; subtitle?: string; id?: string }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className={H2}>
        {title}
      </h2>
      {subtitle && <p className="mt-2 max-w-xl text-md leading-relaxed text-muted sm:mt-4 sm:text-lg">{subtitle}</p>}
    </div>
  );
}

/** The contactless mark printed on NFC cards. */
export function Contactless({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" className={className} aria-hidden>
      <path d="M6.5 10.2a2.6 2.6 0 0 1 0 3.6" />
      <path d="M10 7.6a6.3 6.3 0 0 1 0 8.8" />
      <path d="M13.5 5a10 10 0 0 1 0 14" />
      <path d="M17 2.4a13.7 13.7 0 0 1 0 19.2" />
    </svg>
  );
}

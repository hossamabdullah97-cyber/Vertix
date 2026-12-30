'use client';

import { memo, useEffect, useRef } from 'react';
import { LookThumb } from '@/components/studio/LookThumb';
import { toApp, useFromApp, useHeightInApp } from '@/lib/app-bridge';
import type { Look, ProfileData } from '@/lib/profile';

interface Choice {
  key: string;
  name: string;
  look: Look;
  coverImage: string;
  /** Another card than the one being edited: a teammate's. */
  profile?: ProfileData;
}
/** What the app's editor sends: the card, and the looks to show it in. */
interface Looks {
  profile: ProfileData;
  choices: Choice[];
  /** The one worn now. */
  on: string | null;
  /** How tall each picture is; the whole top of the card by default. */
  height?: number;
  colors: { page: string; ink: string };
}

/**
 * The owner's own card in each look to pick from, as the Studio shows them:
 * a part of the phone app's editor, which says what to draw and is told what
 * was picked.
 */
export default function LooksInApp() {
  const sent = useFromApp<Looks>();
  const box = useRef<HTMLDivElement>(null);
  useHeightInApp(box, !!sent);
  // The page is its colour to the last line, however its height is rounded.
  const page = sent?.colors.page;
  useEffect(() => {
    if (page) document.body.style.background = page;
  }, [page]);
  if (!sent) return null;
  const { profile, choices, on, height, colors } = sent;
  return (
    <div ref={box} className="grid grid-cols-3 justify-items-center gap-x-3 gap-y-5 px-1.5 py-2" style={{ background: colors.page, color: colors.ink }} data-testid="looks">
      {choices.map((c) => (
        <div key={c.key} className="relative flex min-w-0 flex-col items-center gap-2">
          <span className="block rounded-[14px] transition-shadow" style={{ boxShadow: c.key === on ? `0 0 0 3px ${colors.page}, 0 0 0 6px ${colors.ink}` : undefined }}>
            <Thumb profile={c.profile ?? profile} choice={c} height={height} />
          </span>
          <span className="max-w-full truncate text-sm" aria-hidden>
            {c.name}
          </span>
          <button type="button" onClick={() => toApp({ type: 'pick', key: c.key })} aria-pressed={c.key === on} aria-label={c.name} data-testid={`look-${c.key}`} className="absolute inset-0 rounded-[14px]" />
        </div>
      ))}
    </div>
  );
}

/** Every message is a new copy: a picture is drawn again only when what it shows changed. */
const Thumb = memo(
  function Thumb({ profile, choice, height }: { profile: ProfileData; choice: Choice; height?: number }) {
    return <LookThumb profile={profile} look={choice.look} coverImage={choice.coverImage} height={height} />;
  },
  (a, b) => JSON.stringify(a) === JSON.stringify(b),
);

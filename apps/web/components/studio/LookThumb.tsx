'use client';

import { memo, useMemo } from 'react';
import { PublicProfile } from '@/components/profile/PublicProfile';
import { withLook, type Look, type ProfileData } from '@/lib/profile';

/**
 * The owner's own card in small, in another look: the real card, drawn at a
 * phone's width and scaled down, so what is picked is what they get. Those
 * out of sight are not drawn until they are scrolled to.
 */
export const LookThumb = memo(function LookThumb({ profile, look, coverImage, width = 104, height = 166 }: { profile: ProfileData; look: Look; coverImage: string; width?: number; height?: number }) {
  const shown = useMemo(() => withLook(profile, look, coverImage), [profile, look, coverImage]);
  return (
    <span className="relative block overflow-hidden rounded-[14px] bg-elevated ring-1 ring-line" style={{ width, height, contentVisibility: 'auto', containIntrinsicSize: `${width}px ${height}px` }} aria-hidden inert>
      <span dir="ltr" className="absolute left-0 top-0 block origin-top-left" style={{ width: 390, transform: `scale(${width / 390})` }}>
        <PublicProfile profile={shown} preview inline />
      </span>
    </span>
  );
});

/** A look to pick, with its name; the one worn is ringed. */
export function LookChoice({ on, name, onPick, testId, ...thumb }: { on: boolean; name: string; onPick: () => void; testId?: string } & React.ComponentProps<typeof LookThumb>) {
  return (
    <div className="relative flex min-w-0 flex-col items-center gap-2">
      <span className={`block rounded-[14px] transition-shadow ${on ? 'shadow-[0_0_0_3px_hsl(var(--v-surface)),0_0_0_6px_hsl(var(--v-fg))]' : ''}`}>
        <LookThumb {...thumb} />
      </span>
      <span className="max-w-full truncate text-sm text-ink" aria-hidden>
        {name}
      </span>
      {/* Over the picture rather than around it: the card in it has buttons of its own. */}
      <button type="button" onClick={onPick} aria-pressed={on} aria-label={name} data-testid={testId} className="absolute inset-0 rounded-[14px]" />
    </div>
  );
}

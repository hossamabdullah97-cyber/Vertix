import { useDeferredValue, useMemo, useState } from 'react';
import { useStudio } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import type { Dressed, Look } from '@/web/look';
import type { ProfileData } from '@/web/profile';
import { SitePart } from '../SitePart';
import { useFill } from '../ui';

export interface LookChoice extends Dressed {
  key: string;
  name: string;
  /** Another card than the one being edited: a teammate's. */
  profile?: ProfileData;
}
const same = (a: Look, b: Look) => JSON.stringify({ ...a, linksPicked: 0, own: 0 }) === JSON.stringify({ ...b, linksPicked: 0, own: 0 });
/** The choice a card wears now, when it is one of these. */
export const wornOf = (choices: LookChoice[], look: Look, coverImage: string) => choices.find((x) => same(x.look, look) && x.coverImage === coverImage)?.key ?? null;

/**
 * The owner's own card in small, in each look to pick from: the website draws
 * them with the card's real page, so what is picked is what they get.
 */
export function Looks({ choices, on, height, onPick }: { choices: LookChoice[]; on: string | null; /** How tall each picture is, when it is not the whole top of the card. */ height?: number; onPick?: (c: LookChoice) => void }) {
  const c = useColors();
  const page = useFill() === c.canvas ? c.surface : c.canvas;
  const { id, profile } = useStudio();
  // About what they take, until the page says.
  const [tall, setTall] = useState(Math.ceil(choices.length / 3) * ((height ?? 166) + 56));
  const colors = useMemo(() => ({ page, ink: c.ink }), [page, c.ink]);
  // The pictures follow what is slid or typed, never in its way.
  const live = useDeferredValue(useMemo(() => ({ profile, choices, on, height, colors }), [profile, choices, on, height, colors]));
  return (
    <SitePart
      path={`/preview/${id}/looks`}
      live={live}
      touch={!!onPick}
      onMessage={(m) => {
        if (m.type === 'height') setTall(m.height);
        const picked = m.type === 'pick' && choices.find((x) => x.key === m.key);
        if (picked) onPick?.(picked);
      }}
      style={{ height: tall, marginHorizontal: -6 }}
    />
  );
}

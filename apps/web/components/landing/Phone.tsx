import { PublicProfile } from '@/components/profile/PublicProfile';
import type { ProfileData } from '@/lib/profile';

// The card is laid out at a phone's width and scaled into the frame, so it
// reads exactly as it does on a real phone.
const PHONE_WIDTH = 375;
const SCREEN_W = 270;
const SCREEN_H = 556;
const SCALE = SCREEN_W / PHONE_WIDTH;

/** The real public card in a phone. A picture: nothing in it can be focused or pressed. `later`: further down the page, so its pictures wait until it is near. */
export function Phone({ profile, later = false }: { profile: ProfileData; later?: boolean }) {
  return (
    <div inert aria-hidden className="pointer-events-none relative w-max select-none rounded-[46px] bg-[#101012] p-[9px] shadow-[0_24px_48px_-28px_rgba(20,23,28,0.45)] ring-1 ring-black/5 dark:ring-white/15">
      <span className="absolute -left-[2px] top-[120px] h-12 w-[2px] rounded-l bg-[#2a2a2e]" />
      <span className="absolute -right-[2px] top-[150px] h-16 w-[2px] rounded-r bg-[#2a2a2e]" />
      <div className="relative overflow-hidden rounded-[37px] bg-white" style={{ width: SCREEN_W, height: SCREEN_H }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: PHONE_WIDTH, height: SCREEN_H / SCALE, transform: `scale(${SCALE})`, transformOrigin: 'top left' }}>
          <PublicProfile profile={profile} preview later={later} />
        </div>
        <span className="absolute left-1/2 top-2 z-10 h-[22px] w-[76px] -translate-x-1/2 rounded-full bg-black" />
      </div>
    </div>
  );
}

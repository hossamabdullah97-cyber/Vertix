'use client';

import { useRef } from 'react';
import { WorkSection } from '@/components/profile/WorkSections';
import { useFromApp, useHeightInApp } from '@/lib/app-bridge';
import { profileStyle, type ProfileData } from '@/lib/profile';
import { profileStrings } from '@/lib/profileI18n';
import type { WorkKind } from '@/lib/work';

/** One section as the card shows it, under where it is written in the phone app's editor. */
export default function WorkInApp() {
  const sent = useFromApp<{ profile: ProfileData; type: WorkKind; content: Record<string, unknown> }>();
  const box = useRef<HTMLDivElement>(null);
  useHeightInApp(box, !!sent);
  if (!sent) return null;
  const { profile, type, content } = sent;
  const dir = profile.lang === 'ar' ? 'rtl' : 'ltr';
  return (
    <div ref={box} dir={dir} data-card-dir={dir} lang={profile.lang} style={profileStyle(profile)} className="overflow-hidden bg-[var(--p-surface)] px-[18px] pb-[18px] text-[var(--p-fg)] [&>section]:mt-[18px]" data-testid="work-in-app">
      <WorkSection profile={profile} section={{ id: 'preview', type, content }} t={profileStrings(profile.lang)} onOpen={(e) => e.preventDefault()} onImage={() => undefined} />
    </div>
  );
}

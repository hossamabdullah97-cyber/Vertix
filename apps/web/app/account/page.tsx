'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { authFetch, getToken, type Me } from '@/lib/client';
import AppShell from '@/components/AppShell';
import { TwoStepPanel } from '@/components/account/TwoStepPanel';
import { DevicesPanel } from '@/components/account/DevicesPanel';
import { ProfilePhotoCard } from '@/components/ProfilePhotoCard';
import { DeleteAccount, ExportMyData } from '@/components/account/AccountData';

/** The signed-in person's own account, apart from any workspace: how they sign in, their data, closing it. */
export default function AccountPage() {
  const router = useRouter();
  const { t } = useTranslation('settings');
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login?next=/account');
      return;
    }
    authFetch<Me>('/auth/me').then(setMe, () => {});
  }, [router]);

  return (
    <AppShell title={t('title')}>
      <p className="max-w-[760px] text-md leading-relaxed text-muted max-md:-mt-2">{t('subtitle')}</p>
      {/* Who they are and what is theirs on one side; who can get in on the other. */}
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-2">
        <div className="contents xl:block xl:space-y-4">
          {/* The photo goes with the person, whatever workspace they are in. */}
          {me && <ProfilePhotoCard me={me} onChange={setMe} />}
          <div className="space-y-4 max-xl:order-last">
            <ExportMyData />
            <DeleteAccount me={me} />
          </div>
        </div>
        <div className="space-y-4">
          <TwoStepPanel />
          <DevicesPanel />
        </div>
      </div>
    </AppShell>
  );
}

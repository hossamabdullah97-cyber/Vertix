'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { authFetch, getToken, type Me } from '@/lib/client';
import AppShell from '@/components/AppShell';
import { Tabs } from '@/components/ui/Page';
import { Overview } from '@/components/admin/Overview';
import { Workspaces } from '@/components/admin/Workspaces';
import { People } from '@/components/admin/People';
import ChipRegistry from '@/components/admin/ChipRegistry';
import { Jobs } from '@/components/admin/Jobs';
import { AuditLog } from '@/components/admin/AuditLog';
import { Errors } from '@/components/admin/Errors';
import { Support } from '@/components/admin/Support';
import { Status } from '@/components/admin/Status';
import { Usage } from '@/components/admin/Usage';
import { Apps } from '@/components/admin/Apps';
import type { AdminOrg } from '@/components/admin/shared';

type Tab = 'overview' | 'workspaces' | 'people' | 'chips' | 'jobs' | 'errors' | 'support' | 'status' | 'usage' | 'apps' | 'log';
const TABS: Tab[] = ['overview', 'workspaces', 'people', 'apps', 'chips', 'jobs', 'errors', 'support', 'status', 'usage', 'log'];

/**
 * The platform's own console, for the people who run Vertex Connect: every
 * workspace and person, the NFC stock, the background work, and the trail of
 * what admins did. Everything here is live; nothing is a placeholder.
 */
export default function AdminConsole() {
  const router = useRouter();
  const { t } = useTranslation('admin');
  const [tab, setTab] = useState<Tab>('overview');
  const [me, setMe] = useState<Me | null>(null);
  const [orgs, setOrgs] = useState<AdminOrg[] | null>(null);

  const loadOrgs = useCallback(() => {
    return authFetch<AdminOrg[]>('/admin/organizations').then(setOrgs);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    const q = new URLSearchParams(window.location.search).get('tab') as Tab | null;
    if (q && TABS.includes(q)) setTab(q);
    authFetch<Me>('/auth/me')
      .then((m) => {
        setMe(m);
        if (m.isSuperAdmin) loadOrgs().catch(() => setOrgs([]));
      })
      .catch(() => {});
  }, [router, loadOrgs]);

  const choose = useCallback((next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.search = next === 'overview' ? '' : `?tab=${next}`;
    window.history.replaceState(null, '', url);
  }, []);

  if (me && !me.isSuperAdmin) {
    return (
      <AppShell title={t('title')}>
        <div className="v-card mx-auto max-w-[520px] px-6 py-10 text-center">
          <p className="text-md leading-relaxed text-muted">{t('denied')}</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={t('title')} fluid>
      <Tabs className="mb-4 max-md:-mt-2 md:mb-5" label={t('title')} tabs={TABS.map((id) => ({ id, label: t(`tabs.${id}`) }))} value={tab} onChange={choose} />

      {!me ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="v-skeleton h-24 rounded-[20px]" />
          ))}
        </div>
      ) : (
        <>
          {tab === 'overview' && <Overview orgs={orgs} onOpen={choose} />}
          {tab === 'workspaces' && <Workspaces orgs={orgs} reload={loadOrgs} />}
          {tab === 'people' && <People onChanged={loadOrgs} />}
          {tab === 'chips' && <ChipRegistry orgs={orgs ?? []} />}
          {tab === 'jobs' && <Jobs />}
          {tab === 'errors' && <Errors />}
          {tab === 'support' && <Support />}
          {tab === 'status' && <Status />}
          {tab === 'usage' && <Usage />}
          {tab === 'apps' && <Apps onErrors={() => choose('errors')} />}
          {tab === 'log' && <AuditLog />}
        </>
      )}
    </AppShell>
  );
}

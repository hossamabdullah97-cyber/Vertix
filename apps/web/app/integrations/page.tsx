'use client';

import { can } from '@/lib/permissions';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { authFetch, getActiveOrgId, getToken, type Me } from '@/lib/client';
import AppShell from '@/components/AppShell';
import { Tabs } from '@/components/ui/Page';
import { AppsView } from '@/components/integrations/AppsView';
import { AutomationsView } from '@/components/integrations/AutomationsView';
import { WebhooksView } from '@/components/integrations/WebhooksView';
import { KeysView } from '@/components/integrations/KeysView';
import { Notice, type Handoff, type Role } from '@/components/integrations/shared';
import { gated } from '@/components/AccessGate';

type Tab = 'apps' | 'automations' | 'webhooks' | 'keys';
const TABS: Tab[] = ['apps', 'automations', 'webhooks', 'keys'];

/** Which tabs someone may open, by their level in integrations; the API refuses the rest anyway. */
function tabsFor(me: Me | null): Tab[] {
  if (can(me, 'integrations', 'full')) return TABS;
  if (can(me, 'integrations', 'basic')) return ['apps', 'automations', 'webhooks'];
  return ['apps'];
}

/**
 * Everything that connects the workspace to other software: apps it signs in
 * to, automations that act on events, webhooks that carry events out, and API
 * keys that let other software in.
 */
function IntegrationsPage() {
  const router = useRouter();
  const { t } = useTranslation('integrations');
  const [tab, setTab] = useState<Tab>('apps');
  const [me, setMe] = useState<Me | null>(null);
  const [personal, setPersonal] = useState(false);
  const [handoff, setHandoff] = useState<Handoff>(null);
  const [returned, setReturned] = useState<{ connected?: string; error?: string } | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    if (!getActiveOrgId()) {
      setPersonal(true);
      return;
    }
    const q = new URLSearchParams(window.location.search);
    // A provider sends the owner back here with ?connected or ?error.
    if (q.get('connected') || q.get('error')) setReturned({ connected: q.get('connected') ?? undefined, error: q.get('error') ?? undefined });
    const asked = q.get('tab') as Tab | null;
    authFetch<Me>('/auth/me')
      .then((m) => {
        setMe(m);
        if (asked && tabsFor(m).includes(asked)) setTab(asked);
      })
      .catch(() => {});
  }, [router]);

  const canManage = can(me, 'integrations', 'full');
  const tabs = tabsFor(me);

  const choose = useCallback((next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.search = next === 'apps' ? '' : `?tab=${next}`;
    window.history.replaceState(null, '', url);
  }, []);

  const handOff = useCallback(
    (h: Exclude<Handoff, null>) => {
      setHandoff(h);
      choose(h.kind === 'webhook' ? 'webhooks' : 'automations');
    },
    [choose],
  );

  if (personal) {
    return (
      <AppShell title={t('title')}>
        <div className="v-card mx-auto max-w-[520px] px-6 py-10 text-center">
          <p className="text-md leading-relaxed text-muted">{t('personal')}</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={t('title')}>
      <Tabs className="mb-4 md:mb-5" label={t('title')} tabs={tabs.map((id) => ({ id, label: t(`tabs.${id}`) }))} value={tab} onChange={choose} />

      <div>
        {me && !canManage && <Notice icon="lock">{t('readOnly')}</Notice>}

        {tab === 'apps' && (
          <AppsView
            canManage={canManage}
            returned={returned}
            onReturnedSeen={() => {
              setReturned(null);
              window.history.replaceState(null, '', window.location.pathname);
            }}
            onHandOff={handOff}
            canHandOff={canManage}
          />
        )}
        {tab === 'automations' && <AutomationsView canManage={canManage} handoff={handoff} onHandled={() => setHandoff(null)} />}
        {tab === 'webhooks' && <WebhooksView canManage={canManage} handoff={handoff} onHandled={() => setHandoff(null)} />}
        {tab === 'keys' && canManage && <KeysView />}
      </div>
    </AppShell>
  );
}

// Only for the roles that include it (lib/permissions canOpen).
export default gated(IntegrationsPage, '/integrations', (t) => t('items.integrations'));

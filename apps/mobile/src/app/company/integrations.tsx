import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Apps } from '@/components/integrations/Apps';
import { Automations } from '@/components/integrations/Automations';
import { Keys } from '@/components/integrations/Keys';
import type { Handoff } from '@/components/integrations/shared';
import { Webhooks } from '@/components/integrations/Webhooks';
import { Notice, Screen, Segmented } from '@/components/ui';
import { useSession, useWorkspaceFromLink } from '@/lib/session';
import { can } from '@/web/permissions';

type Tab = 'apps' | 'automations' | 'webhooks' | 'keys';
const TABS: Tab[] = ['apps', 'automations', 'webhooks', 'keys'];

/**
 * Everything that joins the workspace to other software: apps it signs in to,
 * automations that act on what happens, webhooks that carry it out, and keys
 * that let other software in (apps/web/app/integrations/page.tsx).
 */
export default function Integrations() {
  const { t } = useTranslation('integrations');
  const params = useLocalSearchParams<{ org?: string; tab?: string; connected?: string; error?: string }>();
  const inWorkspace = useWorkspaceFromLink(params.org);
  const { me } = useSession();
  const manage = can(me, 'integrations', 'full');
  // The API refuses the rest anyway.
  const tabs = manage ? TABS : can(me, 'integrations') ? TABS.slice(0, 3) : TABS.slice(0, 1);
  const [tab, setTab] = useState<Tab>(TABS.includes(params.tab as Tab) ? (params.tab as Tab) : 'apps');
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const shown = tabs.includes(tab) ? tab : 'apps';
  useEffect(() => {
    if (TABS.includes(params.tab as Tab)) setTab(params.tab as Tab);
  }, [params.tab]);

  const handOff = useCallback((h: Handoff) => {
    setHandoff(h);
    setTab(h.kind === 'webhook' ? 'webhooks' : h.kind === 'keys' ? 'keys' : 'automations');
  }, []);
  const handled = useCallback(() => setHandoff(null), []);

  if (!inWorkspace || !me) return null;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <Screen edges={[]} contentStyle={{ gap: 14 }}>
        <Stack.Screen options={{ title: t('title') }} />
        {tabs.length > 1 ? <Segmented<Tab> value={shown} onChange={setTab} options={tabs.map((x) => ({ value: x, label: t(`tabs.${x}`) }))} /> : null}
        {!manage ? <Notice>{t('readOnly')}</Notice> : null}
        {shown === 'apps' ? (
          <Apps manage={manage} connected={params.connected} failed={params.error} onHandOff={handOff} />
        ) : shown === 'automations' ? (
          <Automations manage={manage} handoff={handoff} onHandled={handled} />
        ) : shown === 'webhooks' ? (
          <Webhooks manage={manage} handoff={handoff} onHandled={handled} />
        ) : (
          <Keys />
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

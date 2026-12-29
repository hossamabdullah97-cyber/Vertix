import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, Stack, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Face } from '@/components/Face';
import { Mark } from '@/components/Setting';
import { Card, Empty, ListItem, Screen, SearchField, SectionTitle } from '@/components/ui';
import type { FullCard } from '@/lib/card-editor';
import { ltr } from '@/lib/card-editor';
import { cardName } from '@/lib/cards';
import { search, type Lead } from '@/lib/crm';
import { currentLang } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { fold, searchHelp } from '@/web/help';
import { can } from '@/web/permissions';

interface Found {
  key: string;
  title: string;
  under?: string | null;
  photo?: string | null;
  icon?: string;
  to: Href;
}
/** As many of each kind as are worth reading on a phone. */
const MOST = 6;

/** Anything by its name: a contact, a card, a colleague, a team, an NFC card, or how something is done. */
export default function Search() {
  const { t } = useTranslation('nav');
  const { me, workspace } = useSession();
  const [q, setQ] = useState('');
  const team = workspace?.org.kind !== 'PERSONAL';
  const leads = useApi<Lead[]>('/leads');
  const cards = useApi<FullCard[]>('/cards');
  const people = useApi<{ id: string; user: { name: string | null; email: string; avatarUrl?: string | null } }[]>(team && can(me, 'people') ? '/orgs/members' : null);
  const teams = useApi<{ id: string; name: string }[]>(team && can(me, 'teams') ? '/orgs/teams' : null);
  const chips = useApi<{ id: string; uid: string; assignedUser?: { name: string | null } | null }[]>(can(me, 'chips') ? '/nfc/tags' : null);

  const groups = useMemo(() => {
    const word = fold(q.trim());
    if (!word) return [];
    const has = (...all: (string | null | undefined)[]) => all.some((x) => x && fold(x).includes(word));
    const out: { key: string; items: Found[] }[] = [
      { key: 'leads', items: search(leads.data ?? [], q).slice(0, MOST).map((l) => ({ key: l.id, title: l.name || l.email || l.phone || '—', under: [l.company, l.phone && ltr(l.phone)].filter(Boolean).join(' · '), photo: l.photoUrl ?? null, to: `/lead/${l.id}` as Href })) },
      { key: 'cards', items: (cards.data ?? []).filter((x) => has(cardName(x), x.slug)).slice(0, MOST).map((x) => ({ key: x.id, title: cardName(x), under: ltr(`/c/${x.slug}`), icon: 'id-card', to: `/card/${x.id}` as Href })) },
      { key: 'members', items: (people.data ?? []).filter((m) => has(m.user.name, m.user.email)).slice(0, MOST).map((m) => ({ key: m.id, title: m.user.name || m.user.email, under: m.user.name ? m.user.email : null, photo: m.user.avatarUrl ?? null, to: { pathname: '/team', params: { member: m.id } } as Href })) },
      { key: 'teams', items: (teams.data ?? []).filter((x) => has(x.name)).slice(0, MOST).map((x) => ({ key: x.id, title: x.name, icon: 'building', to: { pathname: '/team', params: { view: 'teams', team: x.id } } as Href })) },
      { key: 'tags', items: (chips.data ?? []).filter((x) => has(x.uid, x.assignedUser?.name)).slice(0, MOST).map((x) => ({ key: x.id, title: ltr(x.uid), under: x.assignedUser?.name, icon: 'nfc', to: '/chips' as Href })) },
      { key: 'help', items: searchHelp(currentLang(), q).slice(0, MOST).map((a) => ({ key: a.slug, title: a.title, icon: 'help', to: `/help/${a.slug}` as Href })) },
    ];
    return out.filter((g) => g.items.length);
  }, [q, leads.data, cards.data, people.data, teams.data, chips.data]);

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('translation:leads.searchOpen') }} />
      <SearchField autoFocus value={q} onChange={setQ} label={t('searchPlaceholder')} testID="search-all" />
      {q.trim() && !groups.length ? <Empty icon="search" title={t('searchEmpty')} /> : null}
      {groups.map((g) => (
        <View key={g.key} style={{ gap: 10 }}>
          <SectionTitle>{t(`searchGroups.${g.key}`)}</SectionTitle>
          <Card padded={false}>
            {g.items.map((x) => (
              <ListItem key={x.key} title={x.title} subtitle={x.under} subtitleLines={1} leading={x.icon ? <Mark icon={x.icon} /> : <Face name={x.title} photo={x.photo} size={42} />} onPress={() => router.push(x.to)} testID={`found-${g.key}`} />
            ))}
          </Card>
        </View>
      ))}
    </Screen>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ConnectionBar } from '@/components/ConnectionBar';
import { LeadRow, RowLine } from '@/components/LeadRow';
import { TopBar } from '@/components/TopBar';
import { Button, Empty, Loading, Notice, PageTitle, Row, SearchField, Segmented } from '@/components/ui';
import { filterLeads, search, type Lead, type LeadFilter } from '@/lib/crm';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

/** Every lead the person may see, newest first: searched, and narrowed to who needs them. */
export default function Leads() {
  const { t } = useTranslation();
  const c = useColors();
  const params = useLocalSearchParams<{ filter?: LeadFilter }>();
  const [filter, setFilter] = useState<LeadFilter>(params.filter ?? 'all');
  const [q, setQ] = useState('');
  const { data, error, loading, refreshing, reload, savedAt } = useApi<Lead[]>('/leads');

  useEffect(() => {
    if (params.filter) setFilter(params.filter);
  }, [params.filter]);
  // Back from a lead that was changed, or one just added.
  const again = useRef(reload);
  again.current = reload;
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) void again.current();
      seen.current = true;
    }, []),
  );

  const shown = useMemo(() => search(filterLeads(data ?? [], filter), q), [data, filter, q]);
  const narrowed = !!q || filter !== 'all';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.canvas }}>
      <FlatList
        data={shown}
        keyExtractor={(l) => l.id}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} />}
        ItemSeparatorComponent={RowLine}
        contentContainerStyle={{ padding: 18, paddingBottom: 36 }}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 6 }}>
            <TopBar />
            <PageTitle title={t('leads.title')} action={<Button label={t('leads.add')} icon="plus" small onPress={() => router.push({ pathname: '/add', params: { mode: 'number' } })} testID="leads-add" />} />
            <ConnectionBar savedAt={savedAt} />
            <SearchField value={q} onChange={setQ} label={t('leads.search')} testID="leads-search" />
            <Segmented
              value={filter}
              onChange={setFilter}
              options={(['all', 'waiting', 'back', 'hot'] as const).map((v) => ({ value: v, label: t(`leads.filters.${v}`) }))}
            />
            {error && !data ? <Notice tone="danger">{error}</Notice> : null}
          </View>
        }
        ListEmptyComponent={
          error && !data ? null : loading && !data ? (
            <Loading />
          ) : (
            <Empty
              icon="inbox"
              title={narrowed ? t('leads.noMatch') : t('leads.empty')}
              body={narrowed ? undefined : t('leads.emptyBody')}
              action={narrowed ? undefined : <Row style={{ marginTop: 8 }}><Button label={t('home.share')} icon="qr" onPress={() => router.push('/add')} /></Row>}
            />
          )
        }
        renderItem={({ item }) => <LeadRow lead={item} onReached={() => void reload()} />}
      />
    </SafeAreaView>
  );
}

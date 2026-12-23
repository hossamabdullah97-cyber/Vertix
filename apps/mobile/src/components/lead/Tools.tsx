import { useState } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useApi } from '@/lib/use-api';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { can } from '@/web/permissions';
import type { LeadSummary } from '@/web/lead-lists';
import { sourceMeta } from '@/web/crm';
import type { Group } from '@/app/crm/duplicates';
import { Word } from '../studio/parts';
import { Badge, Button, Card, Divider, Field, Icon, ListItem, Row, Sheet, Text } from '../ui';

export interface Narrow {
  source: string | null;
  minValue: number;
}
export const NOTHING: Narrow = { source: null, minValue: 0 };

/** Narrowing the leads by where they came from and what they are worth. */
export function FilterSheet({ open, value, onChange, onClose }: { open: boolean; value: Narrow; onChange: (v: Narrow) => void; onClose: () => void }) {
  const { t } = useTranslation('crm');
  const summary = useApi<LeadSummary>(open ? '/leads/summary' : null);
  const [min, setMin] = useState(value.minValue ? String(value.minValue) : '');
  const sources = summary.data?.sources ?? [];
  const done = () => {
    onChange({ ...value, minValue: Math.max(0, Number(min.replace(/[,\s]/g, '')) || 0) });
    onClose();
  };
  return (
    <Sheet visible={open} title={t('filters.smartFilters')} onClose={done} closeLabel={t('drawer.close')}>
      <View style={{ gap: 10 }}>
        <Text weight="medium">{t('filters.captureSource')}</Text>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Word on={!value.source} onPick={() => onChange({ ...value, source: null })}>
            {t('filters.allSources')}
          </Word>
          {sources.map((s) => (
            <Word key={s.source} on={value.source === s.source} onPick={() => onChange({ ...value, source: s.source })} testID={`source-${s.source}`}>
              {t(`sources.${s.source}`, { defaultValue: sourceMeta(s.source).label })} · {s.count}
            </Word>
          ))}
        </Row>
      </View>
      <Field label={t('filters.minDealValue')} value={min} onChangeText={setMin} keyboardType="number-pad" placeholder={t('filters.valuePlaceholder')} testID="filter-value" />
      <Button label={t('translation:tools.show')} onPress={done} testID="filter-done" />
      <Button
        label={t('filters.clearAll')}
        kind="ghost"
        onPress={() => {
          setMin('');
          onChange(NOTHING);
          onClose();
        }}
      />
    </Sheet>
  );
}

/** What else is done with the leads together. */
export function ToolsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const { me } = useSession();
  const twins = useApi<Group[]>(open ? '/leads/duplicates' : null);
  const rows: { key: string; icon: string; to: Href; badge?: number }[] = [
    { key: 'duplicates', icon: 'users', to: '/crm/duplicates', badge: twins.data?.length },
    { key: 'notes', icon: 'file-text', to: '/crm/notes' },
    { key: 'companies', icon: 'building', to: '/crm/companies' },
    { key: 'numbers', icon: 'bars-up', to: { pathname: '/stats/[view]', params: { view: 'leads' } } },
    { key: 'tasks', icon: 'check', to: '/tasks' },
    { key: 'occasions', icon: 'calendar', to: '/crm/occasions' },
    ...(can(me, 'leads', 'basic') ? [{ key: 'import', icon: 'upload', to: { pathname: '/web', params: { path: '/leads', title: t('tools.import') } } as Href }] : []),
  ];
  return (
    <Sheet visible={open} title={t('tools.title')} onClose={onClose} closeLabel={t('common.close')}>
      <Card padded={false}>
        {rows.map((r, i) => (
          <View key={r.key}>
            {i > 0 && <Divider />}
            <ListItem
              testID={`tool-${r.key}`}
              title={t(`tools.${r.key}`)}
              subtitle={t(`tools.${r.key}Body`)}
              leading={
                <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={r.icon} size={21} color={c.accentText} />
                </View>
              }
              trailing={r.badge ? <Badge label={String(r.badge)} tone="warning" /> : undefined}
              onPress={() => {
                onClose();
                router.push(r.to);
              }}
            />
          </View>
        ))}
      </Card>
    </Sheet>
  );
}

import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { LeadFilter } from '@/lib/crm';
import { useApi } from '@/lib/use-api';
import type { LeadSummary } from '@/web/lead-lists';
import { sourceMeta } from '@/web/crm';
import { Word } from '../studio/parts';
import { Button, Field, Row, Sheet, Text } from '../ui';

export interface Narrow {
  source: string | null;
  minValue: number;
}
export const NOTHING: Narrow = { source: null, minValue: 0 };

/** Narrowing the leads by where they came from and what they are worth. */
export function FilterSheet({ open, value, onChange, filter, onFilter, onClose }: { open: boolean; value: Narrow; onChange: (v: Narrow) => void; filter: LeadFilter; onFilter: (f: LeadFilter) => void; onClose: () => void }) {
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
        <Text weight="medium">{t('translation:leads.filters.who')}</Text>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {(['all', 'waiting', 'back', 'hot', 'warm', 'cold'] as const).map((f) => (
            <Word key={f} on={filter === f} onPick={() => onFilter(f)} testID={`who-${f}`}>
              {t(`translation:leads.filters.${f}`)}
            </Word>
          ))}
        </Row>
      </View>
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
          onFilter('all');
          onClose();
        }}
      />
    </Sheet>
  );
}

import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { LeadFilter } from '@/lib/crm';
import { useApi } from '@/lib/use-api';
import type { LeadSummary } from '@/web/lead-lists';
import { sourceMeta, stageKey, type Stage } from '@/web/crm';
import { Quiet, Word } from '../studio/parts';
import { Button, Field, Row, Sheet, Text } from '../ui';

export interface Narrow {
  source: string | null;
  stage: string | null;
  minValue: number;
}
export const NOTHING: Narrow = { source: null, stage: null, minValue: 0 };

/** Filters given a name, on this phone. */
interface Saved {
  name: string;
  filter: LeadFilter;
  narrow: Narrow;
}
const SAVED = 'vertex_lead_filters';

/** Narrowing the leads by where they came from and what they are worth. */
export function FilterSheet({ open, value, onChange, filter, onFilter, onClose }: { open: boolean; value: Narrow; onChange: (v: Narrow) => void; filter: LeadFilter; onFilter: (f: LeadFilter) => void; onClose: () => void }) {
  const { t } = useTranslation('crm');
  const summary = useApi<LeadSummary>(open ? '/leads/summary' : null);
  const [min, setMin] = useState(value.minValue ? String(value.minValue) : '');
  const stages = useApi<Stage[]>(open ? '/leads/stages' : null);
  const sources = summary.data?.sources ?? [];
  // Stages with someone in them; one in no stage is counted in the first, as everywhere.
  const inUse = [...(stages.data ?? [])].sort((a, b) => a.order - b.order).map((s) => ({ s, count: summary.data?.byStage[s.id]?.count ?? 0 })).filter((x) => x.count > 0 || x.s.id === value.stage);
  const [kept, setKept] = useState<Saved[]>([]);
  const [name, setName] = useState('');
  useEffect(() => {
    if (open) void AsyncStorage.getItem(SAVED).then((raw) => setKept(raw ? (JSON.parse(raw) as Saved[]) : []), () => undefined);
  }, [open]);
  const store = (list: Saved[]) => {
    setKept(list);
    void AsyncStorage.setItem(SAVED, JSON.stringify(list)).catch(() => undefined);
  };
  const typed = Math.max(0, Number(min.replace(/[,\s]/g, '')) || 0);
  const chosen = !!value.source || !!value.stage || typed > 0 || filter !== 'all';
  const done = () => {
    onChange({ ...value, minValue: typed });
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
      {inUse.length > 1 || value.stage ? (
        <View style={{ gap: 10 }}>
          <Text weight="medium">{t('translation:lead.stage')}</Text>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Word on={!value.stage} onPick={() => onChange({ ...value, stage: null })}>
              {t('list.allStages')}
            </Word>
            {inUse.map(({ s, count }) => (
              <Word key={s.id} on={value.stage === s.id} onPick={() => onChange({ ...value, stage: s.id })} testID={`stage-filter-${s.name.toLowerCase()}`}>
                {t(stageKey(s.name), { defaultValue: s.name })} · {count}
              </Word>
            ))}
          </Row>
        </View>
      ) : null}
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
      {kept.length > 0 || chosen ? (
        <View style={{ gap: 10 }}>
          <Text weight="medium">{t('filters.savedFilters')}</Text>
          {kept.map((k) => (
            <Row key={k.name} gap={8} style={{ justifyContent: 'space-between' }}>
              <Word
                on={false}
                onPick={() => {
                  setMin(k.narrow.minValue ? String(k.narrow.minValue) : '');
                  onChange({ ...NOTHING, ...k.narrow });
                  onFilter(k.filter);
                  onClose();
                }}
                testID="filter-saved"
              >
                {k.name}
              </Word>
              <Quiet label={t('translation:common.remove')} tone="muted" onPress={() => store(kept.filter((x) => x.name !== k.name))} />
            </Row>
          ))}
          {chosen ? (
            <>
              <Field label={t('filters.nameFilter')} value={name} onChangeText={setName} testID="filter-name" />
              <Button
                small
                kind="secondary"
                style={{ alignSelf: 'flex-start' }}
                label={t('filters.save')}
                disabled={!name.trim()}
                onPress={() => {
                  store([...kept.filter((x) => x.name !== name.trim()), { name: name.trim(), filter, narrow: { ...value, minValue: typed } }]);
                  setName('');
                }}
                testID="filter-keep"
              />
            </>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}

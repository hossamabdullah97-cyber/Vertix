import { useMemo } from 'react';
import { change, dayKey, numbersPath, startOf, type Did, type Numbers } from '@/web/analytics';
import { useApi } from './use-api';

export type Metric = Did;

/**
 * What people did with the cards over whole days ending today, against as many
 * days before them: people, each counted once however often they came, and
 * beside them the times. Counted by the API, the same as on the website.
 */
export function useNumbers(days: number) {
  const read = useApi<Numbers>(numbersPath(days));
  const from = useMemo(() => startOf(days), [days]);
  const n = read.data;
  // Its days, named before the answer is here so the chart has its shape.
  const keys = useMemo(() => n?.keys ?? Array.from({ length: days }, (_, i) => dayKey(startOf(days - i))), [n, days]);
  const of = (type: Metric) => {
    const total = n?.now.people[type] ?? 0;
    return { values: n?.daily.people[type] ?? keys.map(() => 0), total, times: n?.now.times[type] ?? 0, pct: change(total, n?.before.people[type] ?? 0) };
  };
  return { ...read, from, keys, weeks: n?.weeks ?? null, of };
}

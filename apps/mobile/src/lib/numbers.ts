import { useMemo } from 'react';
import { change, eventSeries, periodWindows, type EventType, type Point } from '@/web/analytics';
import { useApi } from './use-api';

export type Metric = EventType | 'LEADS';
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

/** What happened on the cards over whole days ending today, against as many days before them. */
export function useNumbers(days: number) {
  const windows = useMemo(() => periodWindows(days), [days]);
  // One question for both: the days, and those they are measured against.
  const read = useApi<Point[]>(`/analytics/timeseries?from=${encodeURIComponent(windows.prevFrom.toISOString())}`);
  const of = (type: Metric) => {
    const values = eventSeries(read.data ?? [], windows.keys, type);
    const total = sum(values);
    return { values, total, pct: change(total, sum(eventSeries(read.data ?? [], windows.prevKeys, type))) };
  };
  return { ...read, windows, of };
}

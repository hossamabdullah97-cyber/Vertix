import { useCallback, useMemo, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Interest, Lead } from './crm';
import { useApi } from './use-api';

/** Back on a screen that was left: read again what may have changed meanwhile. */
export function useReturn(reload: () => unknown) {
  const latest = useRef(reload);
  latest.current = reload;
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) void latest.current();
      seen.current = true;
    }, []),
  );
}

/** The leads the person may see, and how interested each looks. */
export function useLeads() {
  const leads = useApi<Lead[]>('/leads');
  const interest = useApi<Interest[]>('/leads/interest');
  const by = useMemo(() => new Map((interest.data ?? []).map((i) => [i.id, i])), [interest.data]);
  const reload = () => {
    void interest.reload();
    return leads.reload();
  };
  const refresh = () => {
    void interest.refresh();
    return leads.refresh();
  };
  return { ...leads, by, reload, refresh };
}

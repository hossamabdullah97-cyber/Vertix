import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockApi = jest.fn<(path: string, init?: unknown) => Promise<unknown>>();
const mockSent = { changes: 0, done: Promise.resolve() as Promise<unknown> };
jest.mock('./api', () => ({ api: (p: string, i?: unknown) => mockApi(p, i), changes: () => mockSent.changes, changesDone: () => mockSent.done }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { amend, clearCache, look, recall, watch } from './cache';
import { freshen } from './fresh';

const written = () => new Promise((r) => setTimeout(r, 350));
function held<T>() {
  let give!: (v: T) => void;
  const answer = new Promise<T>((r) => (give = r));
  return { answer, give };
}

beforeEach(async () => {
  await clearCache();
  await AsyncStorage.clear();
  mockApi.mockReset();
  mockSent.changes = 0;
});

describe('what pages read', () => {
  it('is asked once for several pages, and there at once for the next', async () => {
    const { answer, give } = held<unknown>();
    mockApi.mockReturnValue(answer);
    const both = Promise.all([freshen('o', '/leads'), freshen('o', '/leads')]);
    give([{ id: 1 }]);
    await both;
    expect(mockApi).toHaveBeenCalledTimes(1);
    // In the workspace it is kept under, whichever is open by then.
    expect(mockApi).toHaveBeenCalledWith('/leads', { orgId: 'o' });
    expect(look('o', '/leads')?.data).toEqual([{ id: 1 }]);
    expect(look('other', '/leads')).toBeUndefined();
  });

  it('tells pages only of what changed', async () => {
    const told = jest.fn();
    const off = watch('o', '/leads', told);
    mockApi.mockImplementation(async () => [{ id: 1 }]);
    await freshen('o', '/leads');
    const first = look('o', '/leads')?.data;
    await freshen('o', '/leads');
    expect(look('o', '/leads')?.data).toBe(first);
    expect(told).toHaveBeenCalledTimes(1);
    amend('o', '/leads', []);
    expect(told).toHaveBeenCalledTimes(2);
    off();
    amend('o', '/leads', [1]);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it('is asked again when something was changed while it was on its way', async () => {
    mockApi.mockResolvedValueOnce({ stage: 'old' });
    await freshen('o', '/leads/1');
    const { answer, give } = held<unknown>();
    mockApi.mockReturnValueOnce(answer).mockResolvedValueOnce({ stage: 'new' });
    const run = freshen('o', '/leads/1');
    amend('o', '/leads/1', { stage: 'new' });
    mockSent.changes += 2;
    give({ stage: 'old' });
    await run;
    expect(look('o', '/leads/1')?.data).toEqual({ stage: 'new' });
  });

  it('leaves an older answer that comes after a newer one', async () => {
    const slow = held<unknown>();
    mockApi.mockReturnValueOnce(slow.answer).mockResolvedValueOnce('second');
    const first = freshen('o', '/x');
    mockSent.changes++;
    await freshen('o', '/x');
    mockSent.changes = 0;
    slow.give('first');
    await first;
    expect(look('o', '/x')?.data).toBe('second');
  });

  it('comes back from the phone on another day, and leaves with the account', async () => {
    mockApi.mockResolvedValue([{ id: 1 }]);
    await freshen('o', '/leads');
    await written();
    const on = await AsyncStorage.getItem('vertex_cache:o:/leads');
    await clearCache();
    expect(await AsyncStorage.getItem('vertex_cache:o:/leads')).toBeNull();
    await AsyncStorage.setItem('vertex_cache:o:/leads', on!);
    await recall('o', '/leads');
    expect(look('o', '/leads')?.data).toEqual([{ id: 1 }]);

    // Asked by someone who has since signed out: kept for nobody.
    const { answer, give } = held<unknown>();
    mockApi.mockReturnValue(answer);
    const late = freshen('o', '/tasks');
    await clearCache();
    give(['theirs']);
    await late;
    await written();
    expect(look('o', '/tasks')).toBeUndefined();
    expect(await AsyncStorage.getItem('vertex_cache:o:/tasks')).toBeNull();
  });
});

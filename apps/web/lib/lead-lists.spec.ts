import { describe, expect, it } from 'vitest';
import { added, leadPagePath, listKey, moved, type LeadLists, type LeadQuery } from './lead-lists';
import { leadClock, requestLine, stageTone, type Lead } from './crm';

const list = (query: LeadQuery, ids: string[]) => ({ [listKey(query)]: { query, ids, next: null, total: ids.length + 10, state: 'ready' as const } });

describe('lists of leads', () => {
  it('ask one question one way', () => {
    expect(leadPagePath({ q: ' mona ', stage: 's1' }, 30, '5_x')).toBe('/leads/page?limit=30&stage=s1&q=mona&cursor=5_x');
    expect(listKey({ q: '' })).toBe(listKey({}));
  });

  it('move a lead between stages, and leave the whole list alone', () => {
    const lists: LeadLists = { ...list({}, ['a', 'b']), ...list({ stage: 'new' }, ['a', 'b']), ...list({ stage: 'won' }, ['c']) };
    const after = moved(lists, 'a', null, 'won', 'new');
    expect(after[listKey({})]).toBe(lists[listKey({})]);
    expect(after[listKey({ stage: 'new' })]).toMatchObject({ ids: ['b'], total: 11 });
    expect(after[listKey({ stage: 'won' })]).toMatchObject({ ids: ['a', 'c'], total: 12 });
    expect(moved(lists, 'a', null, 'new', 'new')).toBe(lists);
  });

  it('put a new lead where it belongs only', () => {
    const lists: LeadLists = { ...list({}, ['a']), ...list({ stage: 'new' }, ['a']), ...list({ stage: 'won' }, []), ...list({ q: 'mona' }, []) };
    const after = added(lists, { id: 'n', stageId: null }, 'new');
    expect(Object.values(after).map((l) => l.ids)).toEqual([['n', 'a'], ['n', 'a'], [], []]);
  });
});

describe('a lead in a line', () => {
  const t = (k: string, o?: Record<string, unknown>) => (o?.when ? `${k}:${o.when}` : ((o?.defaultValue as string) ?? k));
  const lead = (over: Partial<Lead>) => ({ source: 'nfc_scan', company: null, ...over }) as Lead;
  it('says what they asked for before anything else', () => {
    expect(requestLine(lead({ request: { note: 'Two\n offices', intent: 'QUOTE', meetingAt: null, timezone: null } }), t, 'en')).toBe('Two offices');
    expect(requestLine(lead({ request: { note: null, intent: 'MEETING', meetingAt: '2030-01-03T11:30:00.000Z', timezone: 'Africa/Cairo' } }), t, 'en')).toBe('request.meeting:Thu, Jan 3, 1:30 PM');
    expect(requestLine(lead({ company: 'Delta' }), t, 'en')).toBe('Delta · NFC tap');
  });
  it('says when in as few words as are clear', () => {
    const now = new Date(2026, 5, 20, 15, 0);
    const at = (d: number, h = 9) => new Date(2026, 5, d, h, 5).toISOString();
    expect(leadClock(at(20), 'en', now)).toBe('9:05 AM');
    expect(leadClock(at(16), 'en', now)).toBe('Tuesday');
    expect(leadClock(at(2), 'en', now)).toBe('June 2');
  });
  it('gives each stage its look', () => {
    const stages = ['New', 'Contacted', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'].map((name, order) => ({ id: name, name, order }));
    expect(stages.map((s) => stageTone(s, stages))).toEqual(['new', 'talking', 'talking', 'offer', 'offer', 'won', 'lost']);
  });
});

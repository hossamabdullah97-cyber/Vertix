import { interestOf, type Trace } from './interest';

const now = new Date('2026-12-20T12:00:00Z').getTime();
const ago = (h: number) => new Date(now - h * 3_600_000);
const lead = (more: Partial<Parameters<typeof interestOf>[0]> = {}) => ({ source: 'card_form', temperature: 'COLD' as const, createdAt: ago(20 * 24), ...more });
const trace = (more: Partial<Trace> = {}): Trace => ({ week: 0, visits: 0, saves: 0, reaches: 0, clicks: 0, last: null, ...more });

describe('interestOf', () => {
  it('someone who keeps coming back and tries to reach you is hot, and the sign says why', () => {
    const got = interestOf(lead(), trace({ week: 3, visits: 4, saves: 1, reaches: 1, last: { type: 'VIEW', action: null, at: ago(1) } }), now);
    expect(got).toMatchObject({ warmth: 'HOT', sign: { kind: 'visits', count: 3 } });
  });

  it('someone who left their details just now is warm; one typed in by hand is cold', () => {
    expect(interestOf(lead({ createdAt: ago(1) }), null, now)).toMatchObject({ score: 45, warmth: 'WARM', sign: { kind: 'left' } });
    expect(interestOf(lead({ source: 'manual', createdAt: ago(1) }), null, now)).toMatchObject({ warmth: 'COLD', sign: { kind: 'added' } });
    expect(interestOf(lead({ source: 'in_person', createdAt: ago(1) }), null, now).sign.kind).toBe('met');
  });

  it('interest fades when nothing more is heard', () => {
    const t = (h: number) => trace({ visits: 2, reaches: 1, last: { type: 'CLICK', action: 'WHATSAPP', at: ago(h) } });
    const [fresh, old] = [interestOf(lead({ createdAt: ago(29 * 24) }), t(2), now), interestOf(lead({ createdAt: ago(29 * 24) }), t(20 * 24), now)];
    expect(fresh.score).toBeGreaterThan(old.score);
    expect(fresh.sign).toMatchObject({ kind: 'click', action: 'WHATSAPP' });
  });

  it('never says less than the owner decided, and stays between 1 and 99', () => {
    expect(interestOf(lead({ temperature: 'HOT', source: 'import' }), null, now)).toMatchObject({ score: 75, warmth: 'HOT' });
    expect(interestOf(lead({ source: null, createdAt: ago(9000) }), null, now).score).toBeGreaterThanOrEqual(1);
    expect(interestOf(lead({ createdAt: ago(1) }), trace({ week: 50, visits: 90, saves: 9, reaches: 9, clicks: 9, last: { type: 'SAVE', action: null, at: ago(0) } }), now).score).toBe(99);
  });
});

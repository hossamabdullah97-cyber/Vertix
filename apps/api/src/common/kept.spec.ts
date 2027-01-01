import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { noteChange } from '@vertex/db';
import { Kept, PATIENCE_MS, SETTLE_MS } from './kept';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A clock that can be put forward, and a database that can be asleep. */
function setup(on = true) {
  let ahead = 0;
  const kept = new Kept(on, () => Date.now() + ahead);
  const db = { value: { orgId: 'o1', name: 'Mona' } as { orgId: string; name: string } | null, wakes: 0, down: false, asked: 0 };
  const read = () =>
    kept.read('card:mona', async () => {
      db.asked++;
      const value = db.value;
      if (db.wakes) await wait(db.wakes);
      if (db.down) throw new Error('away');
      return value;
    });
  return { db, read, later: (ms: number) => (ahead += ms) };
}
/** Long enough after every write the other tests made. */
const calm = (t: ReturnType<typeof setup>) => t.later(SETTLE_MS * 3);

describe('what a visitor opens, kept for when the database sleeps', () => {
  it('gives the copy when the database is slow to wake, and still asks it', async () => {
    const t = setup();
    calm(t);
    await t.read();
    t.db.wakes = 1500;
    const began = Date.now();
    await expect(t.read()).resolves.toEqual({ orgId: 'o1', name: 'Mona' });
    expect(Date.now() - began).toBeLessThan(1000);
    expect(t.db.asked).toBe(2);
  });

  it('waits once to find out, not at every question', async () => {
    const t = setup();
    calm(t);
    await t.read();
    t.db.wakes = 1500;
    const began = Date.now();
    await t.read();
    const once = Date.now() - began;
    await t.read();
    await t.read();
    expect(Date.now() - began - once).toBeLessThan(PATIENCE_MS);
  });

  it('gives what the database says whenever it answers promptly', async () => {
    const t = setup();
    calm(t);
    await t.read();
    t.db.value = { orgId: 'o1', name: 'Changed elsewhere' };
    await expect(t.read()).resolves.toMatchObject({ name: 'Changed elsewhere' });
  });

  it('never gives a copy from before a write, and waits instead', async () => {
    const t = setup();
    calm(t);
    await t.read();
    noteChange('o1', Date.now() + SETTLE_MS * 4);
    t.db.value = { orgId: 'o1', name: 'New number' };
    t.db.wakes = PATIENCE_MS + 100;
    await expect(t.read()).resolves.toMatchObject({ name: 'New number' });
    noteChange('o1', 0);
  });

  it('does not keep what was read while a write may still be under way', async () => {
    const t = setup();
    noteChange('o1');
    await t.read();
    t.db.value = { orgId: 'o1', name: 'After it' };
    t.db.wakes = PATIENCE_MS + 100;
    await expect(t.read()).resolves.toMatchObject({ name: 'After it' });
    noteChange('o1', 0);
  });

  it('leaves another workspace’s copies alone, but not when anyone’s could have changed', async () => {
    const t = setup();
    calm(t);
    await t.read();
    noteChange('o2', Date.now() + SETTLE_MS * 4);
    t.db.wakes = PATIENCE_MS + 100;
    t.db.value = { orgId: 'o1', name: 'Later' };
    await expect(t.read()).resolves.toMatchObject({ name: 'Mona' });
    noteChange(undefined, Date.now() + SETTLE_MS * 4);
    await expect(t.read()).resolves.toMatchObject({ name: 'Later' });
    noteChange(undefined, 0);
  });

  it('forgets a card that is gone, and stands in while the database is away', async () => {
    const t = setup();
    calm(t);
    await t.read();
    t.db.down = true;
    await expect(t.read()).resolves.toMatchObject({ name: 'Mona' });
    t.db.down = false;
    t.db.value = null;
    await expect(t.read()).resolves.toBeNull();
    t.db.down = true;
    await expect(t.read()).rejects.toThrow('away');
  });

  it('gives a copy of its own each time', async () => {
    const t = setup();
    calm(t);
    await t.read();
    t.db.wakes = PATIENCE_MS + 100;
    const a = await t.read();
    a!.name = 'Scribbled on';
    await expect(t.read()).resolves.toMatchObject({ name: 'Mona' });
  });

  it('can be turned off', async () => {
    const t = setup(false);
    calm(t);
    await t.read();
    t.db.wakes = PATIENCE_MS + 100;
    t.db.value = { orgId: 'o1', name: 'Asked' };
    await expect(t.read()).resolves.toMatchObject({ name: 'Asked' });
  });

  it('is told of every write in raw SQL to what it keeps', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : /(?<!\.spec)\.ts$/.test(d.name) ? [join(dir, d.name)] : []));
    const writes = /\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+"?(organizations|cards|card_sections|card_actions|card_variants|payment_links|nfc_tags)\b[^`]*/g;
    const found = files(join(__dirname, '..')).flatMap((f) => {
      const text = readFileSync(f, 'utf8');
      return [...text.matchAll(writes)].filter(() => !text.includes('noteChange(')).map((m) => m[0].replace(/\s+/g, ' ').slice(0, 240));
    });
    // These change nothing a visitor sees: a chip's counts, and two of a workspace's inner settings.
    expect(found.filter((q) => !/"activationCount" =|require2fa|weekly/i.test(q))).toEqual([]);
  });
});

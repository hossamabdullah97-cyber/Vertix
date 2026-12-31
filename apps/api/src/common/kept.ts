import { changedAt } from '@vertex/db';

/** How long an answer is waited for before the one kept is given instead: longer than the database takes awake, far shorter than it takes to wake. */
export const PATIENCE_MS = 200;
/** A read begun this soon after a write is not kept: the write's transaction may not have been over yet. */
export const SETTLE_MS = 10_000;
/** Longest a copy is good for, whatever happened to it outside this process. */
const LONGEST_MS = 24 * 60 * 60_000;
const ITEMS = 500;

/**
 * What a visitor opens, kept in memory for when the database is asleep.
 *
 * The database (Neon) sleeps after some minutes without a question and takes
 * about a second to wake, which the first person to open a card or tap a chip
 * after a quiet spell used to wait for. Now the database is always asked, and
 * an answer that comes promptly is the one given: awake, nothing here changes
 * what anyone sees. Only when it is slow, or away, is the kept copy given
 * instead, and only one read after the last write to that workspace's cards,
 * chips or settings (packages/db/src/changes.ts), so an edited card is never
 * shown as it was before.
 *
 * It knows of the writes this process makes: right for one API server, which
 * is how it runs. With several, set KEEP_PUBLIC=0.
 */
export class Kept {
  private readonly all = new Map<string, { at: number; value: { orgId: string } }>();
  /** Questions that have waited too long and are still unanswered: while there is one, the next need not wait to find out. */
  private overdue = 0;

  constructor(
    private readonly on = process.env.KEEP_PUBLIC !== '0',
    private readonly now = () => Date.now(),
  ) {}

  async read<T extends { orgId: string } | null>(key: string, ask: () => PromiseLike<T>): Promise<T> {
    if (!this.on) return ask();
    const began = this.now();
    const fresh = Promise.resolve(ask()).then((value) => {
      if (!value) this.all.delete(key);
      else if (began > changedAt(value.orgId) + SETTLE_MS) this.keep(key, value, began);
      return value;
    });
    const had = this.all.get(key);
    if (!had || had.at <= changedAt(had.value.orgId) || began - had.at > LONGEST_MS) return fresh;
    const copy = () => structuredClone(had.value) as T;
    let timer: NodeJS.Timeout | undefined;
    const patience = new Promise<T>((done) => {
      timer = setTimeout(() => {
        this.overdue++;
        void fresh.catch(() => undefined).finally(() => this.overdue--);
        done(copy());
      }, this.overdue ? 0 : PATIENCE_MS);
    });
    // An error is the database being away, not the card being gone.
    return Promise.race([fresh.catch(copy), patience]).finally(() => clearTimeout(timer));
  }

  private keep(key: string, value: { orgId: string }, at: number) {
    this.all.delete(key);
    this.all.set(key, { at, value: structuredClone(value) });
    if (this.all.size > ITEMS) this.all.delete(this.all.keys().next().value!);
  }
}

export const kept = new Kept();

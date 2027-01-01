/**
 * The database closes every connection when it goes to sleep, five minutes
 * after the last question (Neon). Prisma keeps an idle one for as long, so
 * the first question of the next visitor could be put to a connection that
 * was closed a moment ago, and fail instead of waking the database. An idle
 * connection is therefore given up a minute earlier.
 */
export const IDLE_SECONDS = 240;

/** The database's address with that limit, unless it names one itself. */
export function withIdleLimit(url: string | undefined): string | undefined {
  if (!url || !/^postgres(ql)?:/.test(url) || /[?&]max_idle_connection_lifetime=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}max_idle_connection_lifetime=${IDLE_SECONDS}`;
}

const closed = (e: unknown) => (e as { code?: string } | null)?.code === 'P1017' || /Server has closed the connection|Connection terminated|kind: Closed/i.test((e as Error | null)?.message ?? '');

/** After this long without an answer, a closed connection was closed while nobody used it: what was asked never reached the database. */
export const QUIET_MS = 30_000;
const TRIES = 3;

/**
 * Gets over connections the database closed (it restarted, or slept early).
 * Prisma does not by itself: it hands a closed connection out again and again,
 * and every question put to it fails. So the first failure gives all of them
 * up, once for everyone, and the question is asked again on a new one.
 *
 * A write is asked again only when nothing had been answered for a while: in
 * the middle of things it may have gone through before the connection broke.
 */
export class Mender {
  private mending: Promise<unknown> | null = null;
  private answered = 0;

  constructor(
    private readonly giveUp: () => Promise<unknown>,
    private readonly now = () => Date.now(),
  ) {}

  async run<T>(ask: () => PromiseLike<T>, { reads, alone }: { reads: boolean; alone: boolean }): Promise<T> {
    for (let i = 1; ; i++) {
      if (this.mending) await this.mending;
      const quiet = this.now() - this.answered > QUIET_MS;
      try {
        const answer = await ask();
        this.answered = this.now();
        return answer;
      } catch (e) {
        if (!closed(e)) {
          this.answered = this.now();
          throw e;
        }
        this.mending ??= this.giveUp()
          .catch(() => undefined)
          .finally(() => (this.mending = null));
        await this.mending;
        // One of several done together cannot be done again on its own.
        if (i >= TRIES || !alone || !(reads || quiet)) throw e;
      }
    }
  }
}

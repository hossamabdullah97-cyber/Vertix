import { describe, expect, it, vi } from 'vitest';
import { Mender, QUIET_MS, withIdleLimit } from './connection';

describe('a database that sleeps', () => {
  it('gives an idle connection up before the database closes it', () => {
    expect(withIdleLimit('postgresql://u:p@h/db?sslmode=require')).toBe('postgresql://u:p@h/db?sslmode=require&max_idle_connection_lifetime=240');
    expect(withIdleLimit('postgresql://u:p@h/db')).toBe('postgresql://u:p@h/db?max_idle_connection_lifetime=240');
    expect(withIdleLimit('postgres://h/db?max_idle_connection_lifetime=9')).toBe('postgres://h/db?max_idle_connection_lifetime=9');
    expect(withIdleLimit(undefined)).toBeUndefined();
    expect(withIdleLimit('prisma://x')).toBe('prisma://x');
  });

  const gone = () => Object.assign(new Error('Server has closed the connection.'), { code: 'P1017' });
  const alone = { reads: true, alone: true };

  it('gives every connection up once and asks again', async () => {
    const giveUp = vi.fn(async () => undefined);
    const m = new Mender(giveUp);
    const ask = () => vi.fn().mockRejectedValueOnce(gone()).mockResolvedValue('here');
    await expect(Promise.all([m.run(ask(), alone), m.run(ask(), alone), m.run(ask(), alone)])).resolves.toEqual(['here', 'here', 'here']);
    expect(giveUp).toHaveBeenCalledTimes(1);
  });

  it('leaves other errors as they are, and does not try for ever', async () => {
    const giveUp = vi.fn(async () => undefined);
    const m = new Mender(giveUp);
    await expect(m.run(vi.fn().mockRejectedValue(new Error('no such column')), alone)).rejects.toThrow('no such column');
    expect(giveUp).not.toHaveBeenCalled();
    const never = vi.fn().mockRejectedValue(gone());
    await expect(m.run(never, alone)).rejects.toThrow('closed');
    expect(never).toHaveBeenCalledTimes(3);
  });

  it('writes again only after a quiet spell, and never one of several done together', async () => {
    let now = 1_000_000;
    const m = new Mender(async () => undefined, () => now);
    const write = () => vi.fn().mockRejectedValueOnce(gone()).mockResolvedValue('written');
    await expect(m.run(write(), { reads: false, alone: true })).resolves.toBe('written');
    // In the middle of things: it may have gone through.
    await expect(m.run(write(), { reads: false, alone: true })).rejects.toThrow('closed');
    now += QUIET_MS + 1;
    await expect(m.run(write(), { reads: false, alone: true })).resolves.toBe('written');
    now += QUIET_MS + 1;
    await expect(m.run(write(), { reads: false, alone: false })).rejects.toThrow('closed');
  });
});

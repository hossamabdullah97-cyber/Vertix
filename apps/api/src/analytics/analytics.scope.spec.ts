import { NotFoundException } from '@nestjs/common';
import type { TenantContext } from '@vertex/db';
import { AnalyticsService } from './analytics.service';
import { isProgram, phoneKey } from './counting';

/** A member's reports cover their own cards and chips; managers see the workspace. */
const as = (role: string) => ({ orgId: 'o1', userId: 'u1', role }) as TenantContext;

function setup() {
  const db = {
    card: { findFirst: jest.fn(async () => null) },
    $queryRaw: jest.fn(async () => []),
  };
  const service = new AnalyticsService({ client: db } as never, {} as never);
  const asked = () => (db.$queryRaw.mock.calls as unknown as [{ sql: string; values: unknown[] }][]).map(([q]) => q);
  return { service, db, asked };
}

describe('analytics scope', () => {
  it('knows whose reports to show', () => {
    expect(AnalyticsService.ownerOf(as('EMPLOYEE'))).toBe('u1');
    for (const role of ['MANAGER', 'ADMIN', 'OWNER']) expect(AnalyticsService.ownerOf(as(role))).toBeUndefined();
  });

  it("counts only a member's own cards and leads", async () => {
    const { service, asked } = setup();
    await service.overview('o1', new Date(0), new Date(), 'u1');
    expect(asked()).toHaveLength(2);
    for (const q of asked()) {
      expect(q.sql).toContain('"ownerId"');
      expect(q.values).toEqual(expect.arrayContaining(['o1', 'u1']));
    }
  });

  it('leaves the whole workspace to managers, and never its own people', async () => {
    const { service, asked } = setup();
    await service.overview('o1', new Date(0), new Date());
    for (const q of asked()) expect(q.sql).not.toContain('"ownerId"');
    expect(asked()[0]!.sql).toContain('memberships');
  });

  it("hides a colleague's card stats from a member", async () => {
    const { service } = setup();
    await expect(service.cardStats('o1', 'c2', 'u1')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('a phone number', () => {
  it('is the same person however it is written', () => {
    for (const p of ['01001234567', '+20 100 123 4567', '0020-100-1234567', '٠١٠٠١٢٣٤٥٦٧']) expect(phoneKey(p)).toBe('001234567');
    expect(phoneKey('123')).toBeNull();
    expect(phoneKey(null)).toBeNull();
  });
});

describe('a program', () => {
  it('is told from a person', () => {
    for (const ua of ['Mozilla/5.0 (Linux; Android 6.0.1) Chrome/130 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'WhatsApp/2.24.6 A', 'facebookexternalhit/1.1', 'Mozilla/5.0 HeadlessChrome/130.0', 'curl/8.4']) expect(isProgram(ua)).toBe(true);
    for (const ua of ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', 'Mozilla/5.0 (Linux; Android 14; CUBOT NOTE 50) Chrome/130 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0]', 'Mozilla/5.0 (iPhone) Instagram 300.0', undefined]) expect(isProgram(ua)).toBe(false);
  });
});

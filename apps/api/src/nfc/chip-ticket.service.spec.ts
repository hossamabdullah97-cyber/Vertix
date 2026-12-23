import { GoneException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChipTicketService } from './chip-ticket.service';

const owner = { orgId: 'org1', userId: 'u1', role: 'OWNER' } as const;
const card = { id: 'c1', slug: 'mona', name: 'Mona', isPublished: true };

function setup(role: string | null = 'OWNER') {
  const db = { membership: { findFirst: jest.fn().mockResolvedValue(role ? { role } : null) } };
  const tags = { cardToLink: jest.fn().mockResolvedValue(card), link: jest.fn().mockResolvedValue({ state: 'linked' }) };
  const jwt = new JwtService({});
  const config = { getOrThrow: () => 'secret' };
  return { service: new ChipTicketService({ client: db } as never, jwt, config as never, tags as never), db, tags, jwt };
}

describe('ChipTicketService', () => {
  it('links to the one card it was made for, as the person who made it with the role they have now', async () => {
    const { service, db, tags } = setup();
    const { ticket } = await service.issue(owner, 'c1');
    expect(await service.open(ticket)).toEqual(card);
    db.membership.findFirst.mockResolvedValue({ role: 'EMPLOYEE' });
    await service.link({ ticket, uid: '04:A1' });
    expect(tags.link).toHaveBeenCalledWith({ orgId: 'org1', userId: 'u1', role: 'EMPLOYEE' }, { uid: '04:A1', cardId: 'c1', replace: undefined });
  });

  it('ends once its maker has left the workspace', async () => {
    const { service, db, tags } = setup();
    const { ticket } = await service.issue(owner, 'c1');
    db.membership.findFirst.mockResolvedValue(null);
    await expect(service.link({ ticket, uid: '04:A1' })).rejects.toBeInstanceOf(GoneException);
    expect(tags.link).not.toHaveBeenCalled();
  });

  it('takes nothing else for a ticket: a session token, an old one, or words', async () => {
    const { service, jwt } = setup();
    const claims = { sub: 'u1', org: 'org1', card: 'c1', purpose: 'chip-link' };
    const session = await jwt.signAsync(claims, { secret: 'secret' });
    const old = await jwt.signAsync(claims, { secret: 'secret:chip-link', expiresIn: -1 });
    const other = await jwt.signAsync({ ...claims, purpose: 'two-step' }, { secret: 'secret:chip-link' });
    for (const ticket of [session, old, other, 'nonsense']) await expect(service.open(ticket)).rejects.toThrow(/expired/);
  });

  it('cannot be used as a session token', async () => {
    const { service, jwt } = setup();
    const { ticket } = await service.issue(owner, 'c1');
    await expect(jwt.verifyAsync(ticket, { secret: 'secret' })).rejects.toThrow();
  });
});

import { ForbiddenException } from '@nestjs/common';
import { TagsService } from './tags.service';

/** A tag service over an in-memory stand-in for the queries removal makes. */
function setup(kind: 'PERSONAL' | 'TEAM') {
  const tag = { id: 'tag1', orgId: 'org1', uid: '04:A1:B2:C3', activationCount: 3 };
  const db = {
    nfcTag: { findFirst: jest.fn().mockResolvedValue(tag), delete: jest.fn().mockResolvedValue(tag) },
    organization: { findUnique: jest.fn().mockResolvedValue({ kind }) },
    nfcChip: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const tags = new TagsService({ client: db } as never, {} as never);
  return { tags, db };
}

const owner = { orgId: 'org1', userId: 'u1', role: 'OWNER' } as const;

describe('TagsService.remove', () => {
  it('lets a personal account remove a chip that was tapped, and frees it for any account', async () => {
    const { tags, db } = setup('PERSONAL');
    await expect(tags.remove(owner, 'tag1')).resolves.toEqual({ id: 'tag1', deleted: true, freed: true });
    expect(db.nfcTag.delete).toHaveBeenCalledWith({ where: { id: 'tag1' } });
    // Back in the registry, not deleted from it, and no longer reserved.
    expect(db.nfcChip.updateMany).toHaveBeenCalledWith({
      where: { uid: '04:A1:B2:C3', status: 'CLAIMED' },
      data: { status: 'AVAILABLE', claimedByOrgId: null, claimedAt: null, allocatedToOrgId: null },
    });
  });

  it('keeps a team’s chip with the team, so its owner can add it again for any member', async () => {
    const { tags, db } = setup('TEAM');
    await expect(tags.remove(owner, 'tag1')).resolves.toMatchObject({ freed: false });
    expect(db.nfcChip.updateMany.mock.calls[0][0].data.allocatedToOrgId).toBe('org1');
  });

  it.each(['ADMIN', 'MANAGER', 'EMPLOYEE'] as const)('refuses a %s, saying only the owner can', async (role) => {
    const { tags, db } = setup('TEAM');
    const r = tags.remove({ ...owner, role }, 'tag1');
    await expect(r).rejects.toBeInstanceOf(ForbiddenException);
    await expect(tags.remove({ ...owner, role }, 'tag1')).rejects.toThrow(/owner/);
    expect(db.nfcTag.delete).not.toHaveBeenCalled();
    expect(db.nfcChip.updateMany).not.toHaveBeenCalled();
  });
});

describe('TagsService.link', () => {
  const card = (id: string, ownerId = 'u1') => ({ id, slug: id, ownerId, isPublished: true, vcardData: { fullName: ` ${id} ` } });
  /** A workspace with these cards, and the chip as it stands in it. */
  function linking(tag: Record<string, unknown> | null, cards = [card('mona'), card('omar', 'u2')]) {
    const db = {
      card: { findFirst: jest.fn(({ where }: { where: { id: string } }) => Promise.resolve(cards.find((c) => c.id === where.id) ?? null)) },
      nfcTag: { findFirst: jest.fn().mockResolvedValue(tag), update: jest.fn().mockResolvedValue({}) },
    };
    const tags = new TagsService({ client: db } as never, {} as never);
    const create = jest.spyOn(tags, 'create').mockResolvedValue({ id: 'new', cardId: null, status: 'UNASSIGNED', assignedUserId: null } as never);
    return { tags, db, create };
  }
  const uid = '04:A1:B2:C3';

  it('adds a chip that is new here and points it at the card, credited to the card’s owner', async () => {
    const { tags, db, create } = linking(null);
    await expect(tags.link(owner, { uid, cardId: 'omar' })).resolves.toMatchObject({ state: 'linked', tagId: 'new', card: { name: 'omar' } });
    expect(create).toHaveBeenCalled();
    expect(db.nfcTag.update).toHaveBeenCalledWith({ where: { id: 'new' }, data: { cardId: 'omar', status: 'ACTIVE', assignedUserId: 'u2' } });
  });

  it('says so, and changes nothing, when the chip already opens the card', async () => {
    const { tags, db } = linking({ id: 't', cardId: 'mona', status: 'ACTIVE', assignedUserId: 'u1' });
    await expect(tags.link(owner, { uid, cardId: 'mona' })).resolves.toMatchObject({ state: 'already' });
    expect(db.nfcTag.update).not.toHaveBeenCalled();
  });

  it('asks before taking a chip off another card, and does it once told to', async () => {
    const { tags, db } = linking({ id: 't', cardId: 'omar', status: 'ACTIVE', assignedUserId: 'u2' });
    await expect(tags.link(owner, { uid, cardId: 'mona' })).resolves.toMatchObject({ state: 'other', other: { id: 'omar' } });
    expect(db.nfcTag.update).not.toHaveBeenCalled();
    await expect(tags.link(owner, { uid, cardId: 'mona', replace: true })).resolves.toMatchObject({ state: 'linked' });
    expect(db.nfcTag.update).toHaveBeenCalled();
  });

  it('keeps an employee to their own card and chip, before the chip is taken', async () => {
    const me = { ...owner, role: 'EMPLOYEE' } as const;
    const theirs = linking(null);
    await expect(theirs.tags.link(me, { uid, cardId: 'omar' })).rejects.toThrow(/your own cards/);
    expect(theirs.create).not.toHaveBeenCalled();
    const held = linking({ id: 't', cardId: null, status: 'UNASSIGNED', assignedUserId: 'u2' });
    await expect(held.tags.link(me, { uid, cardId: 'mona' })).rejects.toThrow(/someone else/);
  });
});

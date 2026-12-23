import { GoneException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { runWithTenant, type TenantContext } from '@vertex/db';
import type { ChipCard, LinkByTicketInput, LinkChipResult } from '@vertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import { TagsService } from './tags.service';

/** Long enough to take a phone out and open the page on it. */
const TICKET_TTL_S = 30 * 60;

/**
 * Carries the linking of a chip to a browser that can read one, when the one
 * the person is signed in on cannot (Samsung Internet, a computer).
 *
 * The ticket is not a sign-in: it links chips to the one card it names, as
 * the person who made it, for half an hour. What they may do is read again
 * each time, so a member removed since, or a card moved away, ends it.
 */
@Injectable()
export class ChipTicketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly tags: TagsService,
  ) {}

  /** Signed with its own key, so it can never pass as a session token. */
  private get secret() {
    return `${this.config.getOrThrow<string>('JWT_SECRET')}:chip-link`;
  }

  async issue(tenant: TenantContext, cardId: string): Promise<{ ticket: string; expiresIn: number }> {
    await this.tags.cardToLink(tenant, cardId);
    const ticket = await this.jwt.signAsync({ sub: tenant.userId, org: tenant.orgId, card: cardId, purpose: 'chip-link' }, { secret: this.secret, expiresIn: TICKET_TTL_S });
    return { ticket, expiresIn: TICKET_TTL_S };
  }

  private async read(ticket: string): Promise<{ tenant: TenantContext; cardId: string }> {
    const over = () => new GoneException('This link has expired. Open the linking page again to get a new one.');
    let claims: { sub: string; org: string; card: string; purpose?: string };
    try {
      claims = await this.jwt.verifyAsync(ticket, { secret: this.secret });
      if (claims.purpose !== 'chip-link') throw new Error('wrong purpose');
    } catch {
      throw over();
    }
    const member = await this.prisma.client.membership.findFirst({
      where: { userId: claims.sub, orgId: claims.org, status: 'ACTIVE', deletedAt: null, org: { isActive: true, deletedAt: null } },
      select: { role: true },
    });
    if (!member) throw over();
    return { tenant: { orgId: claims.org, userId: claims.sub, role: member.role }, cardId: claims.card };
  }

  /** The card a ticket is for, to show before anything is linked. */
  async open(ticket: string): Promise<ChipCard> {
    const { tenant, cardId } = await this.read(ticket);
    return runWithTenant(tenant, () => this.tags.cardToLink(tenant, cardId));
  }

  async link(input: LinkByTicketInput): Promise<LinkChipResult> {
    const { tenant, cardId } = await this.read(input.ticket);
    return runWithTenant(tenant, () => this.tags.link(tenant, { uid: input.uid, cardId, replace: input.replace }));
  }
}

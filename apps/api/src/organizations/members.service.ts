import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { TenantContext } from '@vertex/db';
import type { InviteMemberInput, UpdateMemberInput } from '@vertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import { LimitsService } from '../billing/limits.service';
import { TokensService } from '../mail/tokens.service';
import { MailService } from '../mail/mail.service';
import { AuditService } from './audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WebhookService } from '../integrations/webhook.service';
import { assertEmailVerified } from '../auth/verified-email';

/** Said when someone tries to bring people into a personal workspace. */
export const PERSONAL_HAS_NO_TEAM = 'This is your personal workspace. Make it a company or team workspace in Settings to invite people.';

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: LimitsService,
    private readonly tokens: TokensService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly webhooks: WebhookService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  list() {
    // orgId auto-injected by the tenant extension.
    return this.db.membership.findMany({
      select: {
        id: true,
        role: true,
        status: true,
        teamId: true,
        departmentId: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        team: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        customRole: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Invites a member by email. Nobody joins a workspace without saying yes:
   * someone who already holds an account is asked in the app and by email,
   * and joins when they accept. Everyone else — a new address, or a
   * placeholder left by an invitation that was never accepted — gets a
   * one-time link and chooses their own password. Re-inviting asks again.
   */
  /** A personal workspace has no team: it becomes a company's or team's first. */
  async assertTeamWorkspace(orgId: string) {
    const org = await this.prisma.client.organization.findUnique({ where: { id: orgId }, select: { kind: true } });
    if (org?.kind === 'PERSONAL') throw new BadRequestException(PERSONAL_HAS_NO_TEAM);
  }

  async invite(tenant: TenantContext, input: InviteMemberInput) {
    await this.assertTeamWorkspace(tenant.orgId);
    await assertEmailVerified(this.prisma.client, tenant.userId);
    // Ownership can only be handed out by an owner — otherwise an ADMIN could
    // mint a second OWNER by invitation and escalate through it.
    if (input.role === 'OWNER' && tenant.role !== 'OWNER') {
      throw new ForbiddenException('Only an owner can grant the owner role');
    }
    if (input.teamId) await this.assertTeamInOrg(input.teamId);

    const existingUser = await this.db.user.findFirst({
      where: { email: input.email },
      select: { id: true, passwordHash: true, googleId: true, appleId: true },
    });

    // An account only counts as real once its owner can sign in: a password,
    // or a linked Google or Apple account. Anything else is a placeholder from an
    // earlier invitation, invited again through the emailed link.
    const hasAccount = !!(existingUser?.passwordHash || existingUser?.googleId || existingUser?.appleId);
    // Their place here, if any (the tenant scope keeps this to this workspace).
    const current = existingUser
      ? await this.db.membership.findFirst({
          where: { userId: existingUser.id },
          select: { id: true, status: true },
        })
      : null;
    if (hasAccount && current && current.status !== 'INVITED') {
      throw new ConflictException('This user is already a member');
    }
    // An invitation still open holds its seat; asking again reuses it.
    const pendingMembership = current && (!hasAccount || current.status === 'INVITED') ? current : null;

    // Resending an invitation reuses the seat that invitation already holds,
    // so it must not be charged against the plan a second time.
    await this.limits.assertWithin(
      tenant.orgId,
      'members',
      pendingMembership ? 0 : 1,
    );

    const org = await this.db.organization.findUnique({
      where: { id: tenant.orgId },
      select: { name: true },
    });
    const orgName = org?.name ?? 'your organization';
    const appUrl = this.config.get<string>('APP_PUBLIC_URL', 'http://localhost:3000');

    if (existingUser && hasAccount) {
      if (pendingMembership) {
        await this.db.membership.update({
          where: { id: pendingMembership.id },
          data: { role: input.role, ...(input.teamId !== undefined ? { teamId: input.teamId } : {}), status: 'INVITED' },
        });
      } else {
        await this.attachMembership(tenant, existingUser.id, { role: input.role, teamId: input.teamId, status: 'INVITED' });
      }
      const inviter = await this.db.user.findUnique({ where: { id: tenant.userId }, select: { name: true, email: true } });
      const inviterName = inviter?.name || inviter?.email || null;
      const emailSent = await this.mail.sendJoinInvite(input.email, `${appUrl}/invitations`, orgName, input.role, inviterName);
      await this.audit.log(tenant, 'member.invited', { targetType: 'user', targetId: existingUser.id, metadata: { email: input.email, role: input.role, emailSent, existingAccount: true } });
      // Theirs, not the workspace's: they are not in it yet.
      await this.notifications.notify({
        userId: existingUser.id,
        orgId: null,
        actorId: tenant.userId,
        type: 'member.invited',
        category: 'ORGANIZATION',
        priority: 'HIGH',
        title: `You're invited to join ${orgName}`,
        body: inviterName ?? undefined,
        metadata: { orgId: tenant.orgId, orgName, role: input.role, inviter: inviterName },
      });
      return { status: 'invited' as const, email: input.email, emailSent };
    }

    // Pending invitee: reuse the placeholder account if one exists, otherwise
    // create it. Either way the membership stays INVITED and the employee sets
    // their own password through the emailed link.
    const user = existingUser
      ? await this.db.user.update({
          where: { id: existingUser.id },
          data: { ...(input.name ? { name: input.name } : {}) },
          select: { id: true },
        })
      : await this.db.user.create({
          data: { email: input.email, name: input.name },
          select: { id: true },
        });

    if (pendingMembership) {
      // Re-inviting: refresh the role/team the invitation grants.
      await this.db.membership.update({
        where: { id: pendingMembership.id },
        data: {
          role: input.role,
          ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
          status: 'INVITED',
        },
      });
      // A new link supersedes the old one, so retire any still-live invitation.
      await this.tokens.revokePending('INVITE', user.id);
    } else {
      await this.attachMembership(tenant, user.id, {
        role: input.role,
        teamId: input.teamId,
        status: 'INVITED',
      });
    }

    const token = await this.tokens.create({
      type: 'INVITE',
      email: input.email,
      userId: user.id,
      orgId: tenant.orgId,
      role: input.role,
      teamId: input.teamId,
      ttlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
    });
    // The membership and token above are already committed: whatever happens
    // to the email, the invitation itself exists and its link is usable. A
    // delivery failure is reported to the caller, never thrown, so the Owner
    // can be told plainly to resend rather than seeing a false success or a
    // crashed request.
    const emailSent = await this.mail.sendInvite(
      input.email,
      `${appUrl}/accept-invite?token=${token}`,
      orgName,
      input.role,
    );
    await this.audit.log(tenant, 'member.invited', { targetType: 'user', targetId: user.id, metadata: { email: input.email, role: input.role, emailSent } });
    return { status: 'invited' as const, email: input.email, emailSent };
  }

  async update(tenant: TenantContext, id: string, input: UpdateMemberInput) {
    const target = await this.db.membership.findFirst({ where: { id } });
    if (!target) throw new NotFoundException('Member not found');

    // Only an OWNER can modify another OWNER.
    if (target.role === 'OWNER' && tenant.role !== 'OWNER') {
      throw new ForbiddenException('Only an owner can modify an owner');
    }

    // Only an OWNER can hand out ownership. Without this the guard above is
    // one-sided: it protects an existing owner from being edited, but says
    // nothing about the role being granted, so an ADMIN could promote itself
    // (target.role is ADMIN, so the check passes) and then remove the founder.
    if (input.role === 'OWNER' && tenant.role !== 'OWNER') {
      throw new ForbiddenException('Only an owner can grant the owner role');
    }

    // Prevent demoting the last owner.
    if (input.role && input.role !== 'OWNER' && target.role === 'OWNER') {
      await this.assertNotLastOwner();
    }
    if (input.teamId) await this.assertTeamInOrg(input.teamId);

    // Owners cannot be suspended (protects account access).
    if (input.status === 'SUSPENDED' && target.role === 'OWNER') {
      throw new ForbiddenException('Owners cannot be suspended');
    }

    const updated = await this.db.membership.update({
      where: { id },
      data: {
        // A built-in role chosen directly replaces any custom role on top of the old one.
        ...(input.role ? { role: input.role, customRoleId: null } : {}),
        ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        ...(input.status ? { status: input.status } : {}),
      },
      select: { id: true, role: true, teamId: true, departmentId: true, status: true },
    });

    // Log the most specific action for a clean audit trail.
    const action =
      input.status === 'SUSPENDED' ? 'member.suspended'
      : input.status === 'ACTIVE' ? 'member.reactivated'
      : input.role ? 'member.role_changed'
      : 'member.team_changed';
    const who = await this.db.user.findUnique({ where: { id: target.userId }, select: { name: true, email: true } });
    await this.audit.log(tenant, action, { targetType: 'membership', targetId: id, metadata: { role: input.role, status: input.status, teamId: input.teamId, name: who?.name || who?.email } });

    // Notify the affected member about role/status changes (not team moves).
    if (input.status || input.role) {
      await this.notifications.notify({
        userId: target.userId,
        orgId: tenant.orgId,
        actorId: tenant.userId,
        type: action,
        category: input.status ? 'SECURITY' : 'ORGANIZATION',
        priority: input.status === 'SUSPENDED' ? 'HIGH' : 'MEDIUM',
        title:
          input.status === 'SUSPENDED' ? 'Your access was suspended'
          : input.status === 'ACTIVE' ? 'Your access was reactivated'
          : `Your role is now ${input.role}`,
        metadata: { role: input.role, status: input.status },
      });
    }
    return updated;
  }

  async remove(tenant: TenantContext, id: string) {
    const target = await this.db.membership.findFirst({ where: { id } });
    if (!target) throw new NotFoundException('Member not found');
    if (target.userId === tenant.userId) {
      throw new BadRequestException('You cannot remove yourself');
    }
    if (target.role === 'OWNER') {
      if (tenant.role !== 'OWNER') {
        throw new ForbiddenException('Only an owner can remove an owner');
      }
      await this.assertNotLastOwner();
    }
    const removed = await this.db.user.findUnique({ where: { id: target.userId }, select: { name: true, email: true } });
    await this.db.membership.softDelete({ id });
    await this.audit.log(tenant, 'member.removed', { targetType: 'membership', targetId: id, metadata: { role: target.role, name: removed?.name || removed?.email } });
    await this.notifications.notifyOrgAdmins(tenant.orgId, tenant.userId, {
      type: 'member.removed',
      category: 'ORGANIZATION',
      priority: 'MEDIUM',
      title: 'A member was removed',
      body: removed?.name || removed?.email || undefined,
      metadata: { role: target.role, email: removed?.email },
    });
    return { id, removed: true };
  }

  /**
   * Attaches a member, reviving whatever an earlier removal left behind. The
   * (userId, orgId) pair stays unique in the table even after a soft delete, so
   * a plain create would collide with that tombstone.
   */
  private async attachMembership(
    tenant: TenantContext,
    userId: string,
    data: {
      role: InviteMemberInput['role'];
      teamId?: string;
      status: 'ACTIVE' | 'INVITED';
    },
  ) {
    // Every path through here consumes a seat (a fresh row, or reviving a
    // removed one), so the seat check runs inside the same transaction as the
    // write — otherwise concurrent invites all pass the same stale count.
    // The resend path never reaches this method: it reuses its existing seat.
    return this.limits.guard(tenant.orgId, 'members', async (tx) => {
      const removed = await tx.membership.findFirst({
        where: { userId, deletedAt: { not: null } },
        select: { id: true },
      });
      if (!removed) {
        return tx.membership.create({
          data: { orgId: tenant.orgId, userId, ...data },
        });
      }
      // The revived row starts clean: the old team and department belonged to
      // the membership that was removed, not to this new invitation.
      return tx.membership.update({
        where: { id: removed.id },
        data: {
          role: data.role,
          teamId: data.teamId ?? null,
          departmentId: null,
          status: data.status,
          deletedAt: null,
        },
      });
    });
  }

  private async assertNotLastOwner() {
    const owners = await this.db.membership.count({ where: { role: 'OWNER' } });
    if (owners <= 1) {
      throw new BadRequestException('The organization must keep at least one owner');
    }
  }

  private async assertTeamInOrg(teamId: string) {
    const team = await this.db.team.findFirst({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found');
  }
}

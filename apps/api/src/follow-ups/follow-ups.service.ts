import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma, TenantContext } from '@vertex/db';
import { followUpPlanSchema, renderTemplate, type FollowUpItem, type FollowUpPlan, type FollowUpPlanInput, type SentFollowUpInput } from '@vertex/shared';
import { SWEEP_EVERY_MS } from '../common/background';
import { LIVE_ORG } from '../common/live-org';
import { hourIn } from '../leads/follow-up.service';
import { leadsVisibleTo } from '../leads/lead-visibility';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_PLAN, SUBJECT } from './default-plan';
import { morningAfter, nextTime } from './follow-up-times';

type Lang = 'ar' | 'en';
type Step = FollowUpPlanInput['steps'][number];
/** Messages go out, and their owners are told, in the daytime only. */
const DAY_STARTS = 9;
const DAY_ENDS = 21;
/** The most a workspace sends by itself in a day: a plan is for people one met, not a mailing list. */
export const EMAILS_A_DAY = 100;
const PER_SWEEP = 300;

const SELECT = {
  id: true,
  orgId: true,
  leadId: true,
  userId: true,
  lang: true,
  steps: true,
  step: true,
  nextAt: true,
  status: true,
  reason: true,
  notifiedStep: true,
  startedAt: true,
  org: { select: { name: true, kind: true, settings: true } },
  user: { select: { name: true, email: true, emailVerified: true, ownedCards: { where: { isPublished: true, deletedAt: null }, orderBy: { createdAt: 'asc' }, take: 5, select: { slug: true, vcardData: true, orgId: true } } } },
  lead: { select: { id: true, name: true, company: true, phone: true, email: true, photoUrl: true, metAt: true, deletedAt: true, mailOffAt: true, stage: { select: { isWon: true } }, card: { select: { slug: true } } } },
} satisfies Prisma.FollowUpSelect;
type Row = Prisma.FollowUpGetPayload<{ select: typeof SELECT }>;

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Staying in touch with someone after meeting them: a few messages, days
 * apart, in the owner's name. WhatsApp lets nobody write from a person's own
 * number for them, so there each message waits, filled in, for one tap. By
 * email it goes out by itself, where the workspace chose that. It ends when
 * they answer, a meeting is made, the deal is won, or the messages are over.
 */
@Injectable()
export class FollowUpsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FollowUpsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.prisma.client;
  }
  private get zone() {
    return this.config.get<string>('DEFAULT_TIMEZONE') || 'Africa/Cairo';
  }
  private get appUrl() {
    return (this.config.get<string>('APP_PUBLIC_URL') || 'http://localhost:3000').replace(/\/$/, '');
  }

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.sweep().catch((e) => this.logger.warn(`follow-ups failed: ${(e as Error).message}`)), SWEEP_EVERY_MS);
    this.timer.unref?.();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ── The workspace's plan ──

  private planOf(settings: unknown, lang: Lang): FollowUpPlanInput {
    const own = followUpPlanSchema.safeParse((settings as Record<string, unknown> | null)?.followUp);
    return own.success ? own.data : DEFAULT_PLAN[lang];
  }

  async plan(tenant: TenantContext, lang: Lang): Promise<FollowUpPlan> {
    const org = await this.db.organization.findUnique({ where: { id: tenant.orgId }, select: { settings: true } });
    return { ...this.planOf(org?.settings, lang), emailReady: this.mail.ready };
  }

  async savePlan(tenant: TenantContext, input: FollowUpPlanInput): Promise<FollowUpPlan> {
    const org = await this.db.organization.findUnique({ where: { id: tenant.orgId }, select: { settings: true } });
    await this.db.organization.update({ where: { id: tenant.orgId }, data: { settings: { ...((org?.settings ?? {}) as Prisma.JsonObject), followUp: input } } });
    return { ...input, emailReady: this.mail.ready };
  }

  // ── One lead's ──

  private async visible(tenant: TenantContext, leadId: string) {
    const lead = await this.db.lead.findFirst({ where: { id: leadId, ...leadsVisibleTo(tenant) }, select: { id: true, phone: true, email: true } });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }

  /** Begins, or begins again, with the plan as it is now. */
  async start(tenant: TenantContext, leadId: string, lang: Lang, now = new Date()): Promise<FollowUpItem> {
    const lead = await this.visible(tenant, leadId);
    if (!lead.phone && !lead.email) throw new BadRequestException('Add a phone number or an email first');
    const { steps } = await this.plan(tenant, lang);
    const data = { userId: tenant.userId, lang, steps: steps as unknown as Prisma.InputJsonValue, step: 0, nextAt: morningAfter(now, steps[0]!.days, this.zone), status: 'ON', reason: null, notifiedStep: -1, startedAt: now };
    await this.db.followUp.upsert({ where: { leadId }, create: { ...data, leadId, orgId: tenant.orgId }, update: data });
    return (await this.one(tenant, leadId))!;
  }

  async stop(tenant: TenantContext, leadId: string, reason: string): Promise<FollowUpItem | null> {
    await this.visible(tenant, leadId);
    await this.db.followUp.updateMany({ where: { leadId, status: 'ON' }, data: { status: 'STOPPED', reason, nextAt: null } });
    return this.one(tenant, leadId);
  }

  /** The person sent this step themselves. Said twice (or late), it counts once. */
  async sent(tenant: TenantContext, leadId: string, input: SentFollowUpInput, now = new Date()): Promise<FollowUpItem | null> {
    await this.visible(tenant, leadId);
    const row = await this.db.followUp.findFirst({ where: { leadId }, select: SELECT });
    if (!row) throw new NotFoundException('Nothing to follow up');
    if (row.status === 'ON' && row.step === input.step && (await this.advance(row, now))) await this.record(row, input.channel, input.note ?? null, tenant.userId, now, false);
    return this.one(tenant, leadId);
  }

  async one(tenant: TenantContext, leadId: string): Promise<FollowUpItem | null> {
    await this.visible(tenant, leadId);
    const row = await this.db.followUp.findFirst({ where: { leadId }, select: SELECT });
    return row ? this.item(row) : null;
  }

  /** Those this person keeps in touch with, the next message first. */
  async list(tenant: TenantContext): Promise<FollowUpItem[]> {
    const rows = await this.db.followUp.findMany({ where: { userId: tenant.userId, status: 'ON', lead: { deletedAt: null } }, orderBy: { nextAt: 'asc' }, take: 500, select: SELECT });
    return rows.map((r) => this.item(r));
  }

  // ── What is said ──

  private stepsOf(row: Pick<Row, 'steps'>): Step[] {
    return Array.isArray(row.steps) ? (row.steps as unknown as Step[]) : [];
  }

  private fill(row: Row, body: string): string {
    const card = row.user.ownedCards.find((c) => c.orgId === row.orgId) ?? row.user.ownedCards[0];
    const v = (card?.vcardData ?? {}) as Record<string, unknown>;
    const slug = card?.slug ?? row.lead.card?.slug;
    return renderTemplate(body, {
      first_name: (row.lead.name ?? '').trim().split(/\s+/)[0],
      name: row.lead.name,
      company: row.lead.company,
      my_name: row.user.name || text(v.fullName),
      my_company: row.org.kind === 'PERSONAL' ? text(v.company) : row.org.name,
      my_phone: text(v.phone),
      card_link: slug ? `${this.appUrl}/c/${slug}` : '',
    });
  }

  /** Whether the next one goes out by itself. */
  private byItself(row: Row): boolean {
    return this.mail.ready && !!row.user.emailVerified && !!row.lead.email && !row.lead.mailOffAt && this.planOf(row.org.settings, row.lang as Lang).autoEmail;
  }

  private item(row: Row): FollowUpItem {
    const steps = this.stepsOf(row);
    const next = row.status === 'ON' ? steps[row.step] : undefined;
    const { name, company, phone, email, photoUrl, metAt } = row.lead;
    return {
      leadId: row.leadId,
      name,
      company,
      phone,
      email,
      photoUrl,
      metAt,
      status: row.status as FollowUpItem['status'],
      reason: row.reason,
      step: row.step,
      total: steps.length,
      nextAt: next && row.nextAt ? row.nextAt.toISOString() : null,
      message: next ? this.fill(row, next.body) : null,
      auto: !!next && this.byItself(row),
    };
  }

  // ── As the days go ──

  /** On to the next step, or done. False when someone else already moved it. */
  private async advance(row: Row, now: Date): Promise<boolean> {
    const next = this.stepsOf(row)[row.step + 1];
    const { count } = await this.db.followUp.updateMany({
      where: { id: row.id, step: row.step, status: 'ON' },
      data: { step: row.step + 1, ...(next ? { nextAt: nextTime(row.startedAt, next.days, now, this.zone) } : { status: 'DONE', nextAt: null }) },
    });
    return count > 0;
  }

  /** What was sent, on the lead's own record, and that someone reached out. */
  private async record(row: Row, channel: SentFollowUpInput['channel'], note: string | null, by: string, at: Date, auto: boolean) {
    await this.db.leadActivity.create({ data: { leadId: row.leadId, type: channel, metadata: { note, by, manual: true, followUp: row.step + 1, ...(auto ? { auto: true } : {}) } } });
    await this.db.lead.updateMany({ where: { id: row.leadId, firstContactedAt: null }, data: { firstContactedAt: at } });
    await this.db.lead.updateMany({ where: { id: row.leadId }, data: { lastContactedAt: at } });
  }

  /** Why there is nothing more to say, when something happened since it began. */
  private async over(row: Row): Promise<string | null> {
    if (row.lead.deletedAt) return 'manual';
    if (row.lead.stage?.isWon) return 'won';
    const meeting = await this.db.leadActivity.findFirst({ where: { leadId: row.leadId, type: 'MEETING', createdAt: { gt: row.startedAt } }, select: { id: true } });
    return meeting ? 'meeting' : null;
  }

  /** Sends what is due, or tells its owner that it is. Returns how many of each. */
  async sweep(now = new Date()): Promise<{ sent: number; told: number }> {
    const out = { sent: 0, told: 0 };
    const hour = hourIn(this.zone, now);
    if (hour < DAY_STARTS || hour >= DAY_ENDS) return out;
    // Those told once already wait for their owner; left out here, so however many wait, a new one is still reached.
    const due = await this.db.followUp.findMany({ where: { ...LIVE_ORG, status: 'ON', nextAt: { lte: now }, notifiedStep: { lt: this.prisma.client.followUp.fields.step } }, orderBy: { nextAt: 'asc' }, take: PER_SWEEP, select: SELECT });
    for (const row of due) {
      const why = await this.over(row);
      if (why) {
        await this.db.followUp.updateMany({ where: { id: row.id, status: 'ON' }, data: { status: 'STOPPED', reason: why, nextAt: null } });
        continue;
      }
      // Claimed by count, so two servers sweeping at once send only once.
      const claimed = await this.db.followUp.updateMany({ where: { id: row.id, step: row.step, status: 'ON', notifiedStep: row.notifiedStep }, data: { notifiedStep: row.step } });
      if (!claimed.count) continue;
      if (this.byItself(row) && (await this.room(row.orgId, now)) && (await this.email(row))) {
        await this.record(row, 'EMAIL', this.fill(row, this.stepsOf(row)[row.step]!.body), row.userId, now, true);
        await this.advance(row, now);
        out.sent++;
        continue;
      }
      await this.notifications.notify({
        userId: row.userId,
        orgId: row.orgId,
        type: 'lead.follow_up_due',
        category: 'CRM',
        priority: 'HIGH',
        title: `Time to write to ${row.lead.name || 'a lead'}`,
        body: row.lead.company || undefined,
        metadata: { leadId: row.leadId, name: row.lead.name, company: row.lead.company, step: row.step + 1, total: this.stepsOf(row).length },
      });
      out.told++;
    }
    return out;
  }

  /** Whether the workspace may still send by itself today. */
  private async room(orgId: string, now: Date): Promise<boolean> {
    const sent = await this.db.leadActivity.count({ where: { type: 'EMAIL', createdAt: { gt: new Date(now.getTime() - 86_400_000) }, lead: { orgId }, metadata: { path: ['auto'], equals: true } } });
    return sent < EMAILS_A_DAY;
  }

  private async email(row: Row): Promise<boolean> {
    const ar = row.lang === 'ar';
    const body = this.fill(row, this.stepsOf(row)[row.step]!.body);
    const off = this.optOutUrl(row.id);
    const from = row.user.name || row.org.name;
    const linked = esc(body)
      .replace(/https?:\/\/[^\s<]+[^\s<.,،؟!)]/g, (u) => `<a href="${u}" style="color:#1557E6">${u}</a>`)
      .replace(/\n/g, '<br>');
    const why = ar ? `وصلتك هذه الرسالة لأنك التقيت ${esc(from)} أو تركت له بياناتك.` : `You got this because you met ${esc(from)} or left them your details.`;
    return this.mail.send({
      to: row.lead.email!,
      fromName: from,
      replyTo: row.user.email,
      subject: this.fill(row, SUBJECT[ar ? 'ar' : 'en']),
      headers: { 'List-Unsubscribe': `<${off}>` },
      html: `<div dir="${ar ? 'rtl' : 'ltr'}" style="font-family:system-ui,'Segoe UI',Tahoma,sans-serif;max-width:560px;margin:auto;padding:20px;color:#14171c;font-size:16px;line-height:1.75;text-align:${ar ? 'right' : 'left'}"><p style="margin:0">${linked}</p><p style="margin:28px 0 0;padding-top:14px;border-top:1px solid #e9edf3;color:#667080;font-size:12px;line-height:1.6">${why} <a href="${esc(off)}" style="color:#667080">${ar ? 'لا أريد رسائل أخرى' : 'No more of these'}</a></p></div>`,
    });
  }

  // ── "No more of these", without signing in ──

  private optOutToken(id: string): string {
    const secret = this.config.get<string>('JWT_SECRET');
    if (!secret) throw new Error('JWT_SECRET is not set');
    return createHmac('sha256', secret).update(`follow-up-off:${id}`).digest('base64url').slice(0, 32);
  }
  optOutUrl(id: string): string {
    return `${this.appUrl}/unsubscribe?f=${encodeURIComponent(id)}&t=${this.optOutToken(id)}`;
  }

  async optOut(id: string, token: string, now = new Date()): Promise<{ ok: true }> {
    const [mine, theirs] = [Buffer.from(this.optOutToken(id)), Buffer.from(token)];
    if (mine.length !== theirs.length || !timingSafeEqual(mine, theirs)) throw new BadRequestException('This link is not valid');
    const row = await this.db.followUp.findUnique({ where: { id }, select: { leadId: true } });
    if (row) {
      await this.db.lead.updateMany({ where: { id: row.leadId, mailOffAt: null }, data: { mailOffAt: now } });
      await this.db.followUp.updateMany({ where: { id, status: 'ON' }, data: { status: 'STOPPED', reason: 'optout', nextAt: null } });
    }
    return { ok: true };
  }
}

import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { TenantContext } from '@vertex/db';
import { followUpOptOutSchema, followUpPlanSchema, sentFollowUpSchema, startFollowUpSchema, stopFollowUpSchema, type FollowUpPlanInput, type SentFollowUpInput } from '@vertex/shared';
import type { z } from 'zod';
import { RequireScopes } from '../access/scopes.decorator';
import { Area } from '../auth/decorators/area.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Tenant } from '../auth/decorators/tenant.decorator';
import { RequireTenantGuard } from '../auth/guards/require-tenant.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { FollowUpsService } from './follow-ups.service';

/** Staying in touch with leads: whose turn it is, and what the workspace says. */
@UseGuards(RequireTenantGuard)
@Area('leads')
@Controller('follow-ups')
export class FollowUpsController {
  constructor(private readonly followUps: FollowUpsService) {}

  @RequireScopes('crm:read')
  @Get()
  list(@Tenant() tenant: TenantContext) {
    return this.followUps.list(tenant);
  }

  @RequireScopes('crm:read')
  @Get('plan')
  plan(@Tenant() tenant: TenantContext, @Query('lang') lang?: string) {
    return this.followUps.plan(tenant, lang === 'en' ? 'en' : 'ar');
  }

  /** Everyone uses the workspace's messages; managers and up write them. */
  @RequireScopes('crm:write')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @Put('plan')
  savePlan(@Tenant() tenant: TenantContext, @Body(new ZodValidationPipe(followUpPlanSchema)) body: FollowUpPlanInput) {
    return this.followUps.savePlan(tenant, body);
  }

  @RequireScopes('crm:read')
  @Get('lead/:id')
  async one(@Tenant() tenant: TenantContext, @Param('id') id: string) {
    return { followUp: await this.followUps.one(tenant, id) };
  }

  @RequireScopes('crm:write')
  @Post('lead/:id')
  async start(@Tenant() tenant: TenantContext, @Param('id') id: string, @Body(new ZodValidationPipe(startFollowUpSchema)) body: z.infer<typeof startFollowUpSchema>) {
    return { followUp: await this.followUps.start(tenant, id, body.lang) };
  }

  @RequireScopes('crm:write')
  @HttpCode(200)
  @Post('lead/:id/stop')
  async stop(@Tenant() tenant: TenantContext, @Param('id') id: string, @Body(new ZodValidationPipe(stopFollowUpSchema)) body: z.infer<typeof stopFollowUpSchema>) {
    return { followUp: await this.followUps.stop(tenant, id, body.reason) };
  }

  @RequireScopes('crm:write')
  @HttpCode(200)
  @Post('lead/:id/sent')
  async sent(@Tenant() tenant: TenantContext, @Param('id') id: string, @Body(new ZodValidationPipe(sentFollowUpSchema)) body: SentFollowUpInput) {
    return { followUp: await this.followUps.sent(tenant, id, body) };
  }
}

/** "No more of these", from the link in a follow-up email, without signing in. */
@Controller('follow-ups')
export class FollowUpOptOutController {
  constructor(private readonly followUps: FollowUpsService) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(200)
  @Post('opt-out')
  optOut(@Body(new ZodValidationPipe(followUpOptOutSchema)) body: z.infer<typeof followUpOptOutSchema>) {
    return this.followUps.optOut(body.f, body.t);
  }
}

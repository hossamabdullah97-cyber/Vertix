import { Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import type { TenantContext } from '@vertex/db';
import { RequireTenantGuard } from '../auth/guards/require-tenant.guard';
import { Tenant } from '../auth/decorators/tenant.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthThrottleService, tooManyAttempts } from '../auth/auth-throttle.service';
import { WeeklyReportService } from './weekly-report.service';
import { OccasionReportService } from './occasion-report.service';
import { CompanyReportService, REPORT_DAYS } from './company-report.service';
import { Area } from '../auth/decorators/area.decorator';

/** Previews a few times an hour: enough to see it, not to flood an inbox. */
const PREVIEW_LIMIT = 3;
const PREVIEW_WINDOW_MS = 60 * 60_000;

@UseGuards(RequireTenantGuard)
@Area('analytics')
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly weekly: WeeklyReportService,
    private readonly throttle: AuthThrottleService,
    private readonly occasions: OccasionReportService,
    private readonly company: CompanyReportService,
  ) {}

  /** What to do now, and what the last 30, 90 or 365 days (where the reader is) brought and sold. */
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @Get('company')
  companyReport(@Tenant() tenant: TenantContext, @Query('days') days?: string, @Query('tz') tz?: string) {
    return this.company.report(tenant, REPORT_DAYS.includes(Number(days)) ? Number(days) : 30, tz);
  }

  /** The leads behind one of its numbers. */
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @Get('company/people')
  companyPeople(@Tenant() tenant: TenantContext, @Query('key') key: string, @Query('member') member?: string) {
    return this.company.list(tenant, key, typeof member === 'string' && member ? member : undefined);
  }

  /** Reminds everyone with leads waiting, once in half a day. */
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @HttpCode(200)
  @Post('company/remind')
  companyRemind(@Tenant() tenant: TenantContext) {
    return this.company.remind(tenant);
  }

  /** What an occasion (an exhibition, a launch) brought in, against an ordinary day. */
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @Get('occasions/:id')
  occasion(@Tenant() tenant: TenantContext, @Param('id') id: string) {
    return this.occasions.report(tenant, id);
  }

  /** Emails the caller this workspace's report for the last seven days, now. */
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @Post('weekly/preview')
  async preview(@Tenant() tenant: TenantContext) {
    const key = `weekly-preview:${tenant.userId}`;
    const wait = await this.throttle.blockedFor(key, PREVIEW_LIMIT, PREVIEW_WINDOW_MS);
    if (wait > 0) throw tooManyAttempts(wait);
    await this.throttle.hit(key, PREVIEW_WINDOW_MS);
    return this.weekly.preview(tenant.userId, tenant.orgId);
  }
}

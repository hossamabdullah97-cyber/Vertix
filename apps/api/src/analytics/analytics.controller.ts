import { BadRequestException, Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { RequireTenantGuard } from '../auth/guards/require-tenant.guard';
import type { TenantContext } from '@vertex/db';
import { OrgId, Tenant } from '../auth/decorators/tenant.decorator';
import { ConfigService } from '@nestjs/config';
import { validZone } from '../common/zone';
import { RequireScopes } from '../access/scopes.decorator';

/** Parses a from/to range, defaulting to the last 30 days. */
function range(from?: string, to?: string) {
  const t = to ? new Date(to) : new Date();
  const f = from ? new Date(from) : new Date(t.getTime() - 30 * 86_400_000);
  // A range from a hand-edited address is refused plainly, not passed on to the database.
  if (Number.isNaN(t.getTime()) || Number.isNaN(f.getTime())) throw new BadRequestException('The start and end of the period must be dates');
  if (f > t) throw new BadRequestException('The period must start before it ends');
  return { f, t };
}

@RequireScopes('analytics:read')
@UseGuards(RequireTenantGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly config: ConfigService,
  ) {}

  /**
   * The last `days` calendar days where the reader is (`tz`), against as many
   * before them: people, and times, in whole and by day. What Home, Analytics
   * and the phone app show.
   */
  @Get('numbers')
  numbers(@Tenant() tenant: TenantContext, @OrgId() orgId: string, @Query('days') days?: string, @Query('tz') tz?: string) {
    const n = Number(days);
    const span = Number.isInteger(n) && n >= 1 && n <= 366 ? n : 30;
    const home = this.config.get<string>('DEFAULT_TIMEZONE');
    return this.analytics.numbers(orgId, span, validZone(tz) ? tz : validZone(home) ? home : 'Africa/Cairo', AnalyticsService.ownerOf(tenant));
  }

  /** Every card over its whole life, by its id. */
  @Get('cards')
  allCards(@Tenant() tenant: TenantContext, @OrgId() orgId: string) {
    return this.analytics.allCards(orgId, AnalyticsService.ownerOf(tenant));
  }

  @Get('overview')
  overview(
    @Tenant() tenant: TenantContext,
    @OrgId() orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { f, t } = range(from, to);
    return this.analytics.overview(orgId, f, t, AnalyticsService.ownerOf(tenant));
  }

  @Get('timeseries')
  timeseries(
    @Tenant() tenant: TenantContext,
    @OrgId() orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('tz') tz?: string,
  ) {
    const { f, t } = range(from, to);
    return this.analytics.timeseries(orgId, f, t, AnalyticsService.ownerOf(tenant), validZone(tz) ? tz : 'UTC');
  }

  @Get('cards/:cardId')
  cardStats(@Tenant() tenant: TenantContext, @OrgId() orgId: string, @Param('cardId') cardId: string) {
    return this.analytics.cardStats(orgId, cardId, AnalyticsService.ownerOf(tenant));
  }

  @Get('top-cards')
  topCards(@Tenant() tenant: TenantContext, @OrgId() orgId: string, @Query('from') from?: string, @Query('to') to?: string) {
    const { f, t } = range(from, to);
    return this.analytics.topCards(orgId, f, t, 5, AnalyticsService.ownerOf(tenant));
  }

  /** Per-chip performance: taps, people reached, and clients produced. */
  @Get('nfc-tags')
  tagPerformance(
    @Tenant() tenant: TenantContext,
    @OrgId() orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    const { f, t } = range(from, to);
    // A whole number between 1 and 500; anything else falls back to the default.
    const n = Number(limit);
    const take = limit && Number.isInteger(n) && n > 0 ? Math.min(n, 500) : undefined;
    return this.analytics.tagPerformance(orgId, f, t, take, AnalyticsService.ownerOf(tenant));
  }

  /** Standings for the team members carrying the hardware. */
  @Get('members')
  memberPerformance(
    @Tenant() tenant: TenantContext,
    @OrgId() orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { f, t } = range(from, to);
    return this.analytics.memberPerformance(orgId, f, t, AnalyticsService.ownerOf(tenant));
  }

  /** Which of the cards' apps were tapped, most first. */
  @Get('links')
  links(@Tenant() tenant: TenantContext, @OrgId() orgId: string, @Query('from') from?: string, @Query('to') to?: string) {
    const { f, t } = range(from, to);
    return this.analytics.links(orgId, f, t, AnalyticsService.ownerOf(tenant));
  }

  @Get('referrers')
  referrers(@Tenant() tenant: TenantContext, @OrgId() orgId: string, @Query('from') from?: string, @Query('to') to?: string) {
    const { f, t } = range(from, to);
    return this.analytics.referrers(orgId, f, t, 6, AnalyticsService.ownerOf(tenant));
  }
}

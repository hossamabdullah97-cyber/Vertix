import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { PlatformScope } from '../auth/decorators/platform-scope.decorator';
import { SuperAdminGuard } from '../auth/guards/super-admin.guard';
import { JOURNEY, UsageService, type JourneyRange, type JourneyStep } from './usage.service';

const journeyRange = (range?: string): JourneyRange => (range === 'all' ? 'all' : range === '90' ? 90 : 30);

/** How the product is used, for the people who run the platform. */
@PlatformScope()
@Controller('admin/usage')
@UseGuards(SuperAdminGuard)
export class AdminUsageController {
  constructor(private readonly usage: UsageService) {}

  @Get()
  view(@Query('range') range?: string) {
    return this.usage.view(range === '90' ? 90 : 30);
  }

  /** From an account to its first client: how many got how far. */
  @Get('journey')
  journey(@Query('range') range?: string) {
    return this.usage.journey(journeyRange(range));
  }

  /** The people who got no further than a step. */
  @Get('journey/stopped')
  stopped(@Query('step') step?: string, @Query('range') range?: string) {
    if (!JOURNEY.includes(step as JourneyStep)) throw new BadRequestException('Unknown step');
    return this.usage.stoppedAt(step as JourneyStep, journeyRange(range));
  }
}

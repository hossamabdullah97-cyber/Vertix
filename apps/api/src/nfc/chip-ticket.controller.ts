import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { TenantContext } from '@vertex/db';
import {
  chipTicketSchema,
  linkByTicketSchema,
  openChipTicketSchema,
  type ChipTicketInput,
  type LinkByTicketInput,
  type OpenChipTicketInput,
} from '@vertex/shared';
import { Area } from '../auth/decorators/area.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Tenant } from '../auth/decorators/tenant.decorator';
import { RequireTenantGuard } from '../auth/guards/require-tenant.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ChipTicketService } from './chip-ticket.service';

/** Linking a chip from another browser or phone than the one signed in. */
@Area('chips')
@Controller('nfc/tickets')
export class ChipTicketController {
  constructor(private readonly tickets: ChipTicketService) {}

  @UseGuards(RequireTenantGuard)
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE')
  @Post()
  issue(@Tenant() tenant: TenantContext, @Body(new ZodValidationPipe(chipTicketSchema)) body: ChipTicketInput) {
    return this.tickets.issue(tenant, body.cardId);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('open')
  @HttpCode(200)
  open(@Body(new ZodValidationPipe(openChipTicketSchema)) body: OpenChipTicketInput) {
    return this.tickets.open(body.ticket);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('link')
  @HttpCode(200)
  link(@Body(new ZodValidationPipe(linkByTicketSchema)) body: LinkByTicketInput) {
    return this.tickets.link(body);
  }
}

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { BillingModule } from '../billing/billing.module';
import { IntegrationsModule } from '../integrations/integrations.module';
import { TagsService } from './tags.service';
import { TagsController } from './tags.controller';
import { ChipTicketController } from './chip-ticket.controller';
import { ChipTicketService } from './chip-ticket.service';
import { GatewayService } from './gateway.service';
import { KeepReadyService } from './keep-ready.service';
import { CardsModule } from '../cards/cards.module';
import { GatewayController } from './gateway.controller';

@Module({
  imports: [BillingModule, CardsModule, IntegrationsModule, JwtModule.register({})],
  controllers: [TagsController, ChipTicketController, GatewayController],
  providers: [TagsService, ChipTicketService, GatewayService, KeepReadyService],
  exports: [TagsService],
})
export class NfcModule {}

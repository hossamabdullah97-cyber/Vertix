import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminAppsController, AppsController } from './apps.controller';
import { AppsService } from './apps.service';

@Module({
  imports: [AuthModule],
  controllers: [AppsController, AdminAppsController],
  providers: [AppsService],
})
export class AppsModule {}

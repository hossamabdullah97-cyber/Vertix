import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AuthThrottleService } from '../auth/auth-throttle.service';
import { ReportsController } from './reports.controller';
import { WeeklyReportService } from './weekly-report.service';
import { CompanyReportService } from './company-report.service';
import { OccasionReportService } from './occasion-report.service';

@Module({
  imports: [AnalyticsModule],
  controllers: [ReportsController],
  providers: [WeeklyReportService, OccasionReportService, CompanyReportService, AuthThrottleService],
})
export class ReportsModule {}

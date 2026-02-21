import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminOverviewController } from './admin-overview.controller';
import { ModerationService } from './moderation.service';
import { ReportsController } from './reports.controller';

@Module({
  imports: [AuthModule],
  controllers: [ReportsController, AdminModerationController, AdminOverviewController],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}


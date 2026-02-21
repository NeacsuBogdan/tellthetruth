import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EventsModule } from '../events/events.module';
import { OwnerVerificationSettingsController } from './owner-verification-settings.controller';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  imports: [AuthModule, EventsModule],
  controllers: [VerificationController, OwnerVerificationSettingsController],
  providers: [VerificationService],
  exports: [VerificationService],
})
export class VerificationModule {}

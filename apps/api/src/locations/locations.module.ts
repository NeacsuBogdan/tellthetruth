import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { OwnerLocationsController } from './owner-locations.controller';
import { PublicLocationsController } from './public-locations.controller';
import { LocationsService } from './locations.service';

@Module({
  imports: [AuthModule, StorageModule],
  controllers: [PublicLocationsController, OwnerLocationsController],
  providers: [LocationsService],
})
export class LocationsModule {}

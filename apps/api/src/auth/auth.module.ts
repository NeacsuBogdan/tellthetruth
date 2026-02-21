import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AccessTokenGuard } from './guards/access-token.guard';
import { OptionalAccessTokenGuard } from './guards/optional-access-token.guard';
import { RolesGuard } from './guards/roles.guard';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, AccessTokenGuard, OptionalAccessTokenGuard, RolesGuard],
  exports: [AuthService, JwtModule, AccessTokenGuard, OptionalAccessTokenGuard, RolesGuard],
})
export class AuthModule {}

import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OtpMailerService } from './otp-mailer.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, OtpMailerService],
  exports: [AuthService, OtpMailerService],
})
export class AuthModule {}

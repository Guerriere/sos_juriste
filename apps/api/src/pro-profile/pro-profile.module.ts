import { Module } from '@nestjs/common';
import { ProProfileController } from './pro-profile.controller';
import { ProProfileService } from './pro-profile.service';

@Module({
  controllers: [ProProfileController],
  providers: [ProProfileService],
  exports: [ProProfileService],
})
export class ProProfileModule {}

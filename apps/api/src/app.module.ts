import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { KycModule } from './kyc/kyc.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProProfileModule } from './pro-profile/pro-profile.module';
import { PublicDirectoryModule } from './public-directory/public-directory.module';

@Module({
  imports: [
    PrismaModule,
    CommonModule,
    AuthModule,
    PublicDirectoryModule,
    ProProfileModule,
    KycModule,
  ],
})
export class AppModule {}

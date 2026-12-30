import { Controller, Get, Header, Inject, Param, Query, UseGuards } from '@nestjs/common';
import { PublicDirectoryQuerySchema } from '@sos/shared';
import { RateLimit, RateLimitGuard } from '../common/rate-limiter/rate-limit.guard';
import { PublicDirectoryService } from './public-directory.service';

@Controller('public')
@UseGuards(RateLimitGuard)
export class PublicDirectoryController {
  constructor(
    @Inject(PublicDirectoryService) private readonly directoryService: PublicDirectoryService,
  ) {}

  @Get('referentials')
  @Header('Cache-Control', 'public, max-age=300')
  @RateLimit({ keyPrefix: 'public_referentials', max: 60, windowMs: 60 * 1000, keyBy: 'ip' })
  async getReferentials() {
    return this.directoryService.getReferentials();
  }

  @Get('professionals')
  @RateLimit({ keyPrefix: 'public_directory', max: 45, windowMs: 60 * 1000, keyBy: 'ip' })
  async listProfessionals(@Query() rawQuery: Record<string, unknown>) {
    const query = PublicDirectoryQuerySchema.parse(rawQuery);
    return this.directoryService.searchProfessionals(query);
  }

  @Get('professionals/:slug')
  @RateLimit({ keyPrefix: 'public_pro_detail', max: 60, windowMs: 60 * 1000, keyBy: 'ip' })
  async getProfessional(@Param('slug') slug: string) {
    return this.directoryService.getProfessionalBySlug(slug);
  }
}

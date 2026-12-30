import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CreateUnavailabilitySchema, UpdateProProfileSchema } from '@sos/shared';
import type { Request } from 'express';
import type { AuthContext } from '../common/auth-context';
import { AuthGuard } from '../common/guards/auth.guard';
import { CsrfGuard } from '../common/guards/csrf.guard';
import { Roles, RolesGuard } from '../common/guards/roles.guard';
import { IdempotencyService } from '../common/idempotency.service';
import { RateLimit, RateLimitGuard } from '../common/rate-limiter/rate-limit.guard';
import { ProProfileService } from './pro-profile.service';

@Controller('pro/profile')
@UseGuards(AuthGuard, RolesGuard, CsrfGuard, RateLimitGuard)
@Roles('PROFESSIONNEL')
export class ProProfileController {
  constructor(
    @Inject(ProProfileService) private readonly proProfileService: ProProfileService,
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  async getMyProfile(@Req() req: Request & { auth: AuthContext }) {
    return this.proProfileService.getMyProfile(req.auth);
  }

  @Patch()
  @RateLimit({ keyPrefix: 'pro_profile_patch', max: 20, windowMs: 60 * 1000, keyBy: 'user' })
  async updateMyProfile(
    @Req() req: Request & { auth: AuthContext },
    @Body() body: unknown,
  ) {
    const input = UpdateProProfileSchema.parse(body);
    return this.proProfileService.updateMyProfile(req.auth, input);
  }

  @Post('unavailabilities')
  @HttpCode(HttpStatus.CREATED)
  async addUnavailability(
    @Req() req: Request & { auth: AuthContext },
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    const input = CreateUnavailabilitySchema.parse(body);
    const result = await this.idempotency.execute({
      key: idempotencyKey,
      scope: `POST:/api/v1/pro/profile/unavailabilities:${req.auth.userId}`,
      actorUserId: req.auth.userId,
      payload: input,
      status: HttpStatus.CREATED,
      handler: () => this.proProfileService.addUnavailability(req.auth, input),
    });
    return result.body;
  }

  @Delete('unavailabilities/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeUnavailability(
    @Req() req: Request & { auth: AuthContext },
    @Param('id') id: string,
  ) {
    await this.proProfileService.removeUnavailability(req.auth, id);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Headers,
  Inject,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { OtpRequestSchema, OtpVerifySchema, RegisterSchema } from '@sos/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { AppEnv } from '../config/env';
import type { AuthContext } from '../common/auth-context';
import { APP_ENV } from '../common/config.token';
import { AuthGuard } from '../common/guards/auth.guard';
import { CsrfGuard, SkipCsrf } from '../common/guards/csrf.guard';
import { IdempotencyService } from '../common/idempotency.service';
import { extractRealIp } from '../common/ip.util';
import { RateLimit, RateLimitGuard } from '../common/rate-limiter/rate-limit.guard';
import { AuthService, MFA_PENDING_COOKIE } from './auth.service';

const MfaVerifyBodySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Le code MFA doit contenir 6 chiffres'),
});

@Controller('auth')
@UseGuards(RateLimitGuard)
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  @Post('register')
  @SkipCsrf()
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit({ keyPrefix: 'auth_register', max: 5, windowMs: 15 * 60 * 1000, keyBy: 'ip' })
  async register(
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: Request & { requestId?: string },
  ) {
    const input = RegisterSchema.parse(body);
    const ipAddress = extractRealIp(req, this.env.TRUST_PROXY_HOPS);
    const result = await this.idempotency.execute({
      key: idempotencyKey,
      scope: 'POST:/api/v1/auth/register',
      payload: input,
      status: HttpStatus.ACCEPTED,
      handler: () =>
        this.authService.register(input, {
          ipAddress,
          userAgent: req.headers['user-agent'],
          requestId: req.requestId,
        }),
    });
    return result.body;
  }

  @Post('otp/request')
  @SkipCsrf()
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit({
    keyPrefix: 'auth_otp_request',
    max: 5,
    windowMs: 15 * 60 * 1000,
    keyBy: 'ip+destination',
  })
  async requestOtp(@Body() body: unknown, @Req() req: Request) {
    const input = OtpRequestSchema.parse(body);
    const ipAddress = extractRealIp(req, this.env.TRUST_PROXY_HOPS);
    return this.authService.requestOtp(input, ipAddress);
  }

  @Post('otp/verify')
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth_otp_verify', max: 10, windowMs: 15 * 60 * 1000, keyBy: 'ip' })
  async verifyOtp(
    @Body() body: unknown,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = OtpVerifySchema.parse(body);
    const ipAddress = extractRealIp(req, this.env.TRUST_PROXY_HOPS);
    const result = await this.authService.verifyOtp(input, {
      ipAddress,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });

    const isProd = this.env.NODE_ENV === 'production';
    const maxAge = this.env.SESSION_TTL_HOURS * 60 * 60 * 1000;

    res.cookie(this.env.COOKIE_NAME, result.rawSessionToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge,
    });

    res.cookie(this.env.CSRF_COOKIE_NAME, result.csrfToken, {
      httpOnly: false,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge,
    });

    return result.response;
  }

  @Get('me')
  async me(@Req() req: Request) {
    return this.authService.getMeFromSessionToken(
      req.cookies?.[this.env.COOKIE_NAME],
    );
  }

  @Post('logout')
  @UseGuards(AuthGuard, CsrfGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() req: Request & { auth: AuthContext },
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(req.auth);
    res.clearCookie(this.env.COOKIE_NAME, { path: '/' });
    res.clearCookie(this.env.CSRF_COOKIE_NAME, { path: '/' });
  }

  @Get('sessions')
  @UseGuards(AuthGuard)
  async listSessions(@Req() req: Request & { auth: AuthContext }) {
    return this.authService.listSessions(req.auth);
  }

  @Delete('sessions/:id')
  @UseGuards(AuthGuard, CsrfGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeSession(
    @Req() req: Request & { auth: AuthContext },
    @Param('id') id: string,
  ) {
    await this.authService.revokeSession(req.auth, id);
  }

  @Post('mfa/enroll')
  @UseGuards(AuthGuard, CsrfGuard)
  @HttpCode(HttpStatus.OK)
  async enrollMfa(
    @Req() req: Request & { auth: AuthContext },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.enrollMfa(req.auth);
    res.cookie(MFA_PENDING_COOKIE, result.pendingToken, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60 * 1000,
    });
    return { secret: result.secret, otpauthUrl: result.otpauthUrl };
  }

  @Post('mfa/verify')
  @UseGuards(AuthGuard, CsrfGuard)
  @HttpCode(HttpStatus.OK)
  @RateLimit({
    keyPrefix: 'auth_mfa_verify',
    max: 5,
    windowMs: 5 * 60 * 1000,
    keyBy: 'user',
  })
  async verifyMfa(
    @Req() req: Request & { auth: AuthContext },
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { code } = MfaVerifyBodySchema.parse(body);
    const pendingToken = req.cookies?.[MFA_PENDING_COOKIE];
    const result = await this.authService.verifyMfa(
      req.auth,
      code,
      typeof pendingToken === 'string' ? pendingToken : undefined,
    );
    if (result.clearPendingCookie) {
      res.clearCookie(MFA_PENDING_COOKIE, { path: '/' });
    }
    return { mfaVerified: result.mfaVerified, verifiedAt: result.verifiedAt };
  }
}

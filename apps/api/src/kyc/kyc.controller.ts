import { createHash } from 'node:crypto';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminKycDecisionSchema, KycStatusSchema } from '@sos/shared';
import type { Request } from 'express';
import { z } from 'zod';
import type { AppEnv } from '../config/env';
import type { AuthContext } from '../common/auth-context';
import { APP_ENV } from '../common/config.token';
import { AppException } from '../common/errors/app.exception';
import { AuthGuard } from '../common/guards/auth.guard';
import { CsrfGuard } from '../common/guards/csrf.guard';
import { RequireMfa, Roles, RolesGuard } from '../common/guards/roles.guard';
import { IdempotencyService } from '../common/idempotency.service';
import { extractRealIp } from '../common/ip.util';
import { parseMultipartFormData } from '../common/multipart.util';
import { RateLimit, RateLimitGuard } from '../common/rate-limiter/rate-limit.guard';
import { KycService } from './kyc.service';

const AdminKycQuerySchema = z.object({
  status: KycStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

@Controller()
@UseGuards(AuthGuard, RolesGuard, CsrfGuard, RateLimitGuard)
export class KycController {
  constructor(
    @Inject(KycService) private readonly kycService: KycService,
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  @Get('pro/kyc')
  @Roles('PROFESSIONNEL')
  async getMyKyc(@Req() req: Request & { auth: AuthContext }) {
    return this.kycService.getMyKyc(req.auth);
  }

  @Post('pro/kyc/documents')
  @Roles('PROFESSIONNEL')
  @HttpCode(HttpStatus.CREATED)
  @RateLimit({ keyPrefix: 'kyc_doc_upload', max: 10, windowMs: 60 * 1000, keyBy: 'user' })
  async uploadDocument(
    @Req() req: Request & { auth: AuthContext; requestId?: string },
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    const parsed = await parseMultipartFormData(req, this.env.KYC_UPLOAD_MAX_BYTES);
    if (!parsed.file) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Aucun fichier reçu dans le champ multipart.',
      );
    }

    const fileSha = createHash('sha256').update(parsed.file.buffer).digest('hex');
    const ipAddress = extractRealIp(req, this.env.TRUST_PROXY_HOPS);

    const result = await this.idempotency.execute({
      key: idempotencyKey,
      scope: `POST:/api/v1/pro/kyc/documents:${req.auth.userId}`,
      actorUserId: req.auth.userId,
      payload: {
        docType: parsed.fields.docType,
        fileSha,
        originalName: parsed.file.originalName,
      },
      status: HttpStatus.CREATED,
      handler: () =>
        this.kycService.uploadDocument(
          req.auth,
          {
            docTypeRaw: parsed.fields.docType,
            originalName: parsed.file!.originalName,
            buffer: parsed.file!.buffer,
          },
          {
            ipAddress,
            userAgent: req.headers['user-agent'],
            requestId: req.requestId,
          },
        ),
    });

    return result.body;
  }

  @Post('pro/kyc/submit')
  @Roles('PROFESSIONNEL')
  @HttpCode(HttpStatus.OK)
  async submitKyc(@Req() req: Request & { auth: AuthContext; requestId?: string }) {
    const ipAddress = extractRealIp(req, this.env.TRUST_PROXY_HOPS);
    return this.kycService.submitKyc(req.auth, {
      ipAddress,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Get('admin/kyc')
  @Roles('ADMIN_SOS')
  @RequireMfa()
  async listAdminKyc(@Query() rawQuery: Record<string, unknown>) {
    const query = AdminKycQuerySchema.parse(rawQuery);
    return this.kycService.listAdminKyc(query);
  }

  @Get('admin/kyc/:id/documents/:docId/download')
  @Roles('ADMIN_SOS')
  @RequireMfa()
  async downloadAdminDocument(
    @Req() req: Request & { auth: AuthContext; requestId?: string },
    @Param('id') id: string,
    @Param('docId') docId: string,
  ) {
    const ipAddress = extractRealIp(req, this.env.TRUST_PROXY_HOPS);
    return this.kycService.getAdminDocumentDownloadUrl(req.auth, id, docId, {
      ipAddress,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Post('admin/kyc/:id/decision')
  @Roles('ADMIN_SOS')
  @RequireMfa()
  @HttpCode(HttpStatus.OK)
  async decideKyc(
    @Req() req: Request & { auth: AuthContext; requestId?: string },
    @Param('id') id: string,
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    const input = AdminKycDecisionSchema.parse(body);
    const ipAddress = extractRealIp(req, this.env.TRUST_PROXY_HOPS);

    const result = await this.idempotency.execute({
      key: idempotencyKey,
      scope: `POST:/api/v1/admin/kyc/${id}/decision`,
      actorUserId: req.auth.userId,
      payload: input,
      status: HttpStatus.OK,
      handler: () =>
        this.kycService.decideKyc(req.auth, id, input, {
          ipAddress,
          userAgent: req.headers['user-agent'],
          requestId: req.requestId,
        }),
    });

    return result.body;
  }
}

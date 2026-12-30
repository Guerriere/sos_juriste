import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppException } from './errors/app.exception';

@Injectable()
export class IdempotencyService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async execute<T>(params: {
    key?: string;
    scope: string;
    actorUserId?: string | null;
    payload: unknown;
    status?: number;
    handler: () => Promise<T>;
  }): Promise<{ status: number; body: T; replayed: boolean }> {
    const { key, scope, actorUserId, payload, handler } = params;
    const defaultStatus = params.status ?? 200;

    if (!key) {
      const body = await handler();
      return { status: defaultStatus, body, replayed: false };
    }

    const requestHash = createHash('sha256')
      .update(JSON.stringify(payload ?? {}))
      .digest('hex');

    const existing = await this.prisma.idempotencyKey.findUnique({
      where: { key_scope: { key, scope } },
    });

    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'IDEMPOTENCY_KEY_REUSED',
          'Cette clé d’idempotence a déjà été utilisée avec un contenu différent.',
        );
      }
      if (existing.responseStatus !== null && existing.responseBody !== null) {
        return {
          status: existing.responseStatus,
          body: existing.responseBody as T,
          replayed: true,
        };
      }
    }

    const body = await handler();

    await this.prisma.idempotencyKey.upsert({
      where: { key_scope: { key, scope } },
      create: {
        key,
        scope,
        actorUserId: actorUserId ?? null,
        requestHash,
        responseStatus: defaultStatus,
        responseBody: body as Prisma.InputJsonValue,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      update: {
        responseStatus: defaultStatus,
        responseBody: body as Prisma.InputJsonValue,
      },
    });

    return { status: defaultStatus, body, replayed: false };
  }
}

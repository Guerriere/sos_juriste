import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

export interface RlsContext {
  userId?: string | null;
  cabinetId?: string | null;
  role?: string | null;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_PRISMA_CONNECT === 'true') {
      return;
    }
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Exécute un callback dans une transaction avec le contexte RLS PostgreSQL
   * (`SET LOCAL` via `set_config(..., true)`).
   */
  async withRlsContext<T>(
    ctx: RlsContext,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_user_id', ${ctx.userId ?? ''}, true)`;
      await tx.$executeRaw`SELECT set_config('app.current_cabinet_id', ${ctx.cabinetId ?? ''}, true)`;
      await tx.$executeRaw`SELECT set_config('app.current_role', ${ctx.role ?? ''}, true)`;
      return fn(tx);
    });
  }
}

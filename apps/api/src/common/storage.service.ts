import { createHmac } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AppEnv } from '../config/env';
import { APP_ENV } from './config.token';

@Injectable()
export class StorageService {
  private readonly objects = new Map<string, Buffer>();

  constructor(@Inject(APP_ENV) private readonly env: AppEnv) {}

  async putPrivateObject(key: string, buffer: Buffer): Promise<void> {
    this.objects.set(key, Buffer.from(buffer));
  }

  async getPrivateObject(key: string): Promise<Buffer | null> {
    return this.objects.get(key) ?? null;
  }

  generateSignedDownloadUrl(
    storageKey: string,
    ttlSeconds = 120,
  ): { signedUrl: string; expiresAt: string } {
    const expiresAtEpoch = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = `${storageKey}:${expiresAtEpoch}`;
    const signature = createHmac('sha256', this.env.STORAGE_SIGNING_SECRET)
      .update(payload)
      .digest('hex');

    const encodedKey = encodeURIComponent(storageKey);
    const signedUrl = `https://storage.local/private/${encodedKey}?expires=${expiresAtEpoch}&sig=${signature}`;
    return {
      signedUrl,
      expiresAt: new Date(expiresAtEpoch * 1000).toISOString(),
    };
  }
}

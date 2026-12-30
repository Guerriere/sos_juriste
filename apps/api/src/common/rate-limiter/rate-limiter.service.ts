import { Injectable } from '@nestjs/common';

@Injectable()
export class RateLimiterService {
  private readonly windows = new Map<string, number[]>();

  /**
   * Fenêtre glissante en mémoire. Retourne `true` si la requête est autorisée, `false` si limitée.
   */
  consume(key: string, max: number, windowMs: number, nowMs = Date.now()): boolean {
    const cutoff = nowMs - windowMs;
    const existing = this.windows.get(key) ?? [];
    const active = existing.filter((ts) => ts > cutoff);

    if (active.length >= max) {
      this.windows.set(key, active);
      return false;
    }

    active.push(nowMs);
    this.windows.set(key, active);
    return true;
  }

  reset(): void {
    this.windows.clear();
  }
}

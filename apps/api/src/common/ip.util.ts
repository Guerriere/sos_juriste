import type { Request } from 'express';

function normalizeIp(raw: string | undefined | null): string {
  if (!raw) return '0.0.0.0';
  const trimmed = raw.trim();
  if (trimmed.startsWith('::ffff:')) {
    return trimmed.slice(7);
  }
  return trimmed;
}

/**
 * Extrait l'IP réelle du client derrière exactement `trustProxyHops` reverse proxies.
 * Ignore les en-têtes `X-Forwarded-For` forgés à gauche par le client.
 */
export function extractRealIp(req: Request, trustProxyHops: number): string {
  const remoteAddr = normalizeIp(req.socket?.remoteAddress ?? req.ip);

  if (trustProxyHops <= 0) {
    return remoteAddr;
  }

  const xffHeader = req.headers['x-forwarded-for'];
  if (!xffHeader) {
    return remoteAddr;
  }

  const xffRaw = Array.isArray(xffHeader) ? xffHeader.join(',') : xffHeader;
  const xffList = xffRaw
    .split(',')
    .map((part) => normalizeIp(part))
    .filter((part) => part.length > 0 && part !== '0.0.0.0');

  if (xffList.length === 0) {
    return remoteAddr;
  }

  // Chaîne complète : [...xffList, remoteAddr]
  // Avec N proxies de confiance, le client réel est à l'index (chain.length - 1 - N).
  const chain = [...xffList, remoteAddr];
  const clientIndex = Math.max(0, chain.length - 1 - trustProxyHops);
  return chain[clientIndex] ?? remoteAddr;
}

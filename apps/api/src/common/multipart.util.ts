import { HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import { AppException } from './errors/app.exception';

export interface ParsedMultipartFile {
  fieldName: string;
  originalName: string;
  declaredMimeType: string;
  buffer: Buffer;
}

export interface ParsedMultipartResult {
  fields: Record<string, string>;
  file: ParsedMultipartFile | null;
}

export type AllowedMagicMime = 'application/pdf' | 'image/jpeg' | 'image/png';

/**
 * Détecte le vrai type de fichier via ses magic bytes.
 * Rejette explicitement SVG, HTML, XML, scripts et exécutables.
 */
export function detectAllowedMagicMime(buffer: Buffer): AllowedMagicMime | null {
  if (buffer.length < 4) {
    return null;
  }

  // Rejet explicite SVG / HTML / XML (même renommé en .png ou .pdf)
  const headText = buffer
    .subarray(0, Math.min(buffer.length, 256))
    .toString('utf8')
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script')
  ) {
    return null;
  }

  // Rejet exécutables (PE/MZ, ELF, shebang)
  if (
    (buffer[0] === 0x4d && buffer[1] === 0x5a) || // MZ
    (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) || // ELF
    (buffer[0] === 0x23 && buffer[1] === 0x21) // #!
  ) {
    return null;
  }

  // PDF: %PDF-
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  return null;
}

/**
 * Parse un corps `multipart/form-data` en appliquant un plafond strict de taille.
 */
export async function parseMultipartFormData(
  req: Request,
  maxFileBytes: number,
): Promise<ParsedMultipartResult> {
  const contentType = req.headers['content-type'] ?? '';
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!boundaryMatch) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_ERROR',
      'Requête multipart/form-data invalide (boundary manquant).',
    );
  }
  const boundary = boundaryMatch[1] ?? boundaryMatch[2];
  if (!boundary) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_ERROR',
      'Boundary multipart manquant.',
    );
  }

  const contentLengthHeader = req.headers['content-length'];
  const overheadLimit = 128 * 1024;
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (!Number.isNaN(len) && len > maxFileBytes + overheadLimit) {
      throw new AppException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'FILE_TOO_LARGE',
        'Le fichier dépasse la taille maximale autorisée de 10 Mo.',
      );
    }
  }

  const rawBody = await readStreamWithLimit(req, maxFileBytes + overheadLimit);
  const boundaryBuf = Buffer.from(`--${boundary}`);
  const parts = splitBuffer(rawBody, boundaryBuf);

  const fields: Record<string, string> = {};
  let file: ParsedMultipartFile | null = null;

  for (const part of parts) {
    // Ignorer préambule et épilogue `--`
    if (part.length === 0) continue;
    const trimmedStart =
      part[0] === 0x0d && part[1] === 0x0a ? part.subarray(2) : part;
    if (trimmedStart.subarray(0, 2).toString('utf8') === '--') continue;

    const headerEnd = trimmedStart.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd === -1) continue;

    const headerStr = trimmedStart.subarray(0, headerEnd).toString('utf8');
    // Retirer le CRLF final avant la boundary suivante
    let bodyBuf = trimmedStart.subarray(headerEnd + 4);
    if (
      bodyBuf.length >= 2 &&
      bodyBuf[bodyBuf.length - 2] === 0x0d &&
      bodyBuf[bodyBuf.length - 1] === 0x0a
    ) {
      bodyBuf = bodyBuf.subarray(0, bodyBuf.length - 2);
    }

    const nameMatch = /name="([^"]+)"/i.exec(headerStr);
    if (!nameMatch?.[1]) continue;
    const fieldName = nameMatch[1];

    const filenameMatch = /filename="([^"]*)"/i.exec(headerStr);
    if (filenameMatch) {
      if (bodyBuf.length > maxFileBytes) {
        throw new AppException(
          HttpStatus.PAYLOAD_TOO_LARGE,
          'FILE_TOO_LARGE',
          'Le fichier dépasse la taille maximale autorisée de 10 Mo.',
        );
      }
      const mimeMatch = /content-type:\s*([^\r\n]+)/i.exec(headerStr);
      file = {
        fieldName,
        originalName: filenameMatch[1] || 'document',
        declaredMimeType: (mimeMatch?.[1] ?? 'application/octet-stream').trim(),
        buffer: bodyBuf,
      };
    } else {
      fields[fieldName] = bodyBuf.toString('utf8');
    }
  }

  return { fields, file };
}

function readStreamWithLimit(req: Request, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        req.destroy();
        reject(
          new AppException(
            HttpStatus.PAYLOAD_TOO_LARGE,
            'FILE_TOO_LARGE',
            'Le fichier dépasse la taille maximale autorisée de 10 Mo.',
          ),
        );
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function splitBuffer(buf: Buffer, separator: Buffer): Buffer[] {
  const result: Buffer[] = [];
  let start = 0;
  while (start <= buf.length) {
    const idx = buf.indexOf(separator, start);
    if (idx === -1) {
      result.push(buf.subarray(start));
      break;
    }
    result.push(buf.subarray(start, idx));
    start = idx + separator.length;
  }
  return result;
}

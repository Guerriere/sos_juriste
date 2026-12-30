import { createServer, type Server } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { OtpMailerService } from '../src/auth/otp-mailer.service';
import { loadEnv } from '../src/config/env';

describe('OtpMailerService — transport SMTP local', () => {
  let server: Server | undefined;

  afterEach(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) =>
        server!.close((error) => (error ? reject(error) : resolve())),
      );
    }
    server = undefined;
  });

  it('transmet réellement le message au serveur SMTP configuré', async () => {
    let acceptedMessage = '';
    server = createServer((socket) => {
      socket.setEncoding('utf8');
      socket.write('220 smtp-test.local ESMTP\r\n');
      let pending = '';
      let readingMessage = false;

      socket.on('data', (chunk: string) => {
        pending += chunk;
        let newline = pending.indexOf('\n');
        while (newline >= 0) {
          const line = pending.slice(0, newline).replace(/\r$/, '');
          pending = pending.slice(newline + 1);

          if (readingMessage) {
            if (line === '.') {
              readingMessage = false;
              socket.write('250 2.0.0 accepted\r\n');
            } else {
              acceptedMessage += `${line}\n`;
            }
          } else if (/^(EHLO|HELO)\b/i.test(line)) {
            socket.write(
              '250-smtp-test.local\r\n250-8BITMIME\r\n250-SMTPUTF8\r\n250 OK\r\n',
            );
          } else if (/^(MAIL FROM|RCPT TO)\b/i.test(line)) {
            socket.write('250 2.1.0 accepted\r\n');
          } else if (/^DATA\b/i.test(line)) {
            readingMessage = true;
            socket.write('354 end with <CRLF>.<CRLF>\r\n');
          } else if (/^QUIT\b/i.test(line)) {
            socket.write('221 2.0.0 closing connection\r\n');
            socket.end();
          } else {
            socket.write('250 2.0.0 ok\r\n');
          }

          newline = pending.indexOf('\n');
        }
      });
    });

    await new Promise<void>((resolve, reject) => {
      server!.once('error', reject);
      server!.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Serveur SMTP local indisponible');
    }

    const service = new OtpMailerService(
      loadEnv({
        NODE_ENV: 'development',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(address.port),
        SMTP_SECURE: 'false',
        SMTP_FROM: 'otp@example.test',
      }),
    );

    await service.sendOtp({
      channel: 'EMAIL',
      destination: 'personne@example.test',
      purpose: 'VERIFY_EMAIL',
      code: '482610',
    });

    expect(acceptedMessage).toContain('To: personne@example.test');
    expect(acceptedMessage).toContain('482610');
  });
});

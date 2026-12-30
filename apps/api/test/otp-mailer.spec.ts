import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OtpMailerService } from '../src/auth/otp-mailer.service';
import { loadEnv } from '../src/config/env';

const { createTransportMock, sendMailMock } = vi.hoisted(() => ({
  createTransportMock: vi.fn(),
  sendMailMock: vi.fn(),
}));

vi.mock('nodemailer', () => ({
  createTransport: createTransportMock,
}));

describe('OtpMailerService — SMTP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createTransportMock.mockReturnValue({ sendMail: sendMailMock });
    sendMailMock.mockResolvedValue({ messageId: 'test-message' });
  });

  it('refuse clairement l’envoi hors test si SMTP est absent', async () => {
    const service = new OtpMailerService(loadEnv({ NODE_ENV: 'development' }));

    let failure: unknown;
    try {
      await service.sendOtp({
        channel: 'EMAIL',
        destination: 'personne@example.test',
        purpose: 'VERIFY_EMAIL',
        code: '482610',
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toMatchObject({ code: 'INTERNAL_ERROR' });
    expect(failure).toBeInstanceOf(Error);
    expect((failure as { getStatus(): number }).getStatus()).toBe(503);
    expect((failure as Error).message).toContain(
      'Configurez SMTP_HOST, SMTP_PORT et SMTP_FROM',
    );
    expect(createTransportMock).not.toHaveBeenCalled();
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('envoie le code par SMTP avec la configuration et un contenu minimal', async () => {
    const env = loadEnv({
      NODE_ENV: 'development',
      SMTP_HOST: 'smtp.example.test',
      SMTP_PORT: '2525',
      SMTP_SECURE: 'false',
      SMTP_FROM: 'otp@example.test',
    });
    const service = new OtpMailerService(env);

    await service.sendOtp({
      channel: 'EMAIL',
      destination: 'personne@example.test',
      purpose: 'VERIFY_EMAIL',
      code: '482610',
    });

    expect(createTransportMock).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.example.test',
        port: 2525,
        secure: false,
      }),
    );
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'otp@example.test',
        to: 'personne@example.test',
        subject: 'Code de vérification SOS Juriste',
        text: expect.stringContaining('482610'),
      }),
    );
  });

  it('ne relaie ni ne journalise le détail d’une erreur SMTP', async () => {
    const email = 'confidentiel@example.test';
    const code = '482610';
    const env = loadEnv({
      NODE_ENV: 'development',
      SMTP_HOST: 'smtp.example.test',
      SMTP_FROM: 'otp@example.test',
    });
    const service = new OtpMailerService(env);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    sendMailMock.mockRejectedValue(
      new Error(`Failed for ${email}, message contained ${code}`),
    );

    try {
      let safeMessage = '';
      try {
        await service.sendOtp({
          channel: 'EMAIL',
          destination: email,
          purpose: 'VERIFY_EMAIL',
          code,
        });
      } catch (error) {
        safeMessage = error instanceof Error ? error.message : String(error);
      }
      expect(safeMessage).toContain(
        'Vérifiez la configuration SMTP ou réessayez plus tard',
      );
      expect(safeMessage).not.toContain(email);
      expect(safeMessage).not.toContain(code);
      expect(safeMessage).not.toContain('Failed for');
      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it('rejette une configuration SMTP incomplète et les codes téléphone non pris en charge', async () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'development',
        SMTP_HOST: 'smtp.example.test',
      }),
    ).toThrow('SMTP_FROM');

    const service = new OtpMailerService(
      loadEnv({ NODE_ENV: 'development' }),
    );
    await expect(
      service.sendOtp({
        channel: 'PHONE',
        destination: '+237600000000',
        purpose: 'VERIFY_PHONE',
        code: '482610',
      }),
    ).rejects.toThrow('par téléphone n’est pas configuré');
  });
});

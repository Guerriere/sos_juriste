import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import type { OtpChannel, OtpPurpose } from '@sos/shared';
import { AppException } from '../common/errors/app.exception';
import { APP_ENV } from '../common/config.token';
import type { AppEnv } from '../config/env';

export interface DispatchedOtp {
  channel: OtpChannel;
  destination: string;
  purpose: OtpPurpose;
  code: string;
  sentAt: Date;
}

@Injectable()
export class OtpMailerService {
  private readonly testOutbox: DispatchedOtp[] = [];
  private transporter?: Transporter;

  constructor(@Inject(APP_ENV) private readonly env: AppEnv) {}

  async sendOtp(input: {
    channel: OtpChannel;
    destination: string;
    purpose: OtpPurpose;
    code: string;
  }): Promise<void> {
    // Le téléphone n'est pas activé au pilote F1 ; ne jamais accuser réception d'un SMS non envoyé.
    if (input.channel !== 'EMAIL') {
      throw this.deliveryError(
        'L’envoi des codes OTP par téléphone n’est pas configuré.',
      );
    }

    // L'outbox est uniquement un adaptateur de test, jamais un succès de production.
    if (this.env.NODE_ENV === 'test' && !this.env.SMTP_HOST) {
      this.testOutbox.push({ ...input, sentAt: new Date() });
      return;
    }

    if (!this.env.SMTP_HOST || !this.env.SMTP_FROM) {
      throw this.deliveryError(
        'L’envoi du code est indisponible : le service e-mail n’est pas configuré. Configurez SMTP_HOST, SMTP_PORT et SMTP_FROM puis réessayez.',
      );
    }

    try {
      const transporter = this.getTransporter();
      await transporter.sendMail({
        from: this.env.SMTP_FROM,
        to: input.destination,
        subject: 'Code de vérification SOS Juriste',
        text: `Votre code de vérification SOS Juriste est : ${input.code}\n\nCe code expire dans ${this.env.OTP_TTL_SECONDS} secondes. Si vous n’avez pas demandé ce code, ignorez ce message.`,
        // Réduit le risque de fuite de code accidentelle par capture de requête HTTP.
        headers: { 'X-Auto-Response-Suppress': 'All' },
      });
    } catch {
      // Les erreurs SMTP peuvent contenir le destinataire, des en-têtes ou d'autres données.
      // Ne jamais les relayer ni journaliser le code, l'adresse ou l'erreur brute.
      throw this.deliveryError(
        'Le code de vérification n’a pas pu être envoyé. Vérifiez la configuration SMTP ou réessayez plus tard.',
      );
    }
  }

  getLastTestOtp(destination: string): DispatchedOtp | undefined {
    if (this.env.NODE_ENV !== 'test') {
      return undefined;
    }
    const normalized = destination.trim().toLowerCase();
    for (let i = this.testOutbox.length - 1; i >= 0; i -= 1) {
      const item = this.testOutbox[i];
      if (item && item.destination === normalized) {
        return item;
      }
    }
    return undefined;
  }

  clearTestOutbox(): void {
    this.testOutbox.length = 0;
  }

  private getTransporter(): Transporter {
    if (!this.transporter) {
      this.transporter = createTransport({
        host: this.env.SMTP_HOST!,
        port: this.env.SMTP_PORT,
        secure: this.env.SMTP_SECURE,
        ...(this.env.SMTP_USER && this.env.SMTP_PASSWORD
          ? { auth: { user: this.env.SMTP_USER, pass: this.env.SMTP_PASSWORD } }
          : {}),
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      });
    }
    return this.transporter;
  }

  private deliveryError(message: string): AppException {
    return new AppException(
      HttpStatus.SERVICE_UNAVAILABLE,
      'INTERNAL_ERROR',
      message,
    );
  }
}

const SENSITIVE_KEY_PATTERN =
  /otp|otpCode|verificationCode|mfaCode|authCode|email|phone|cookie|authorization|token|password|secret|csrf|session|mfa/i;

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_E164_PATTERN = /\+\d{8,15}/g;

export function redactString(value: string): string {
  return value
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(PHONE_E164_PATTERN, '[REDACTED_PHONE]');
}

/**
 * Supprime récursivement toute donnée personnelle ou secrète avant journalisation.
 */
export function redactPii(input: unknown, depth = 0): unknown {
  if (depth > 8 || input === null || input === undefined) {
    return input;
  }

  if (typeof input === 'string') {
    return redactString(input);
  }

  if (typeof input !== 'object') {
    return input;
  }

  if (Array.isArray(input)) {
    return input.map((item) => redactPii(item, depth + 1));
  }

  const record = input as Record<string, unknown>;
  const output: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(record)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      output[key] = '[REDACTED]';
    } else {
      output[key] = redactPii(value, depth + 1);
    }
  }

  return output;
}

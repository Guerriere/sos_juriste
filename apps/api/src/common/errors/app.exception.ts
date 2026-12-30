import { HttpException, HttpStatus } from '@nestjs/common';
import type { FieldValidationError, StandardErrorCode } from '@sos/shared';

export class AppException extends HttpException {
  readonly code: StandardErrorCode;
  readonly details?: FieldValidationError[];

  constructor(
    status: HttpStatus,
    code: StandardErrorCode,
    message: string,
    details?: FieldValidationError[],
  ) {
    super({ code, message, details }, status);
    this.code = code;
    this.details = details;
  }
}

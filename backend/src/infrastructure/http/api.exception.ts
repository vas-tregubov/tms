import { HttpException, type HttpStatus } from '@nestjs/common';

import type { ApiError } from './api-error';

// Only application-owned safe responses may bypass generic exception redaction.
export class ApiException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly error: ApiError,
  ) {
    super(error, status);
  }
}

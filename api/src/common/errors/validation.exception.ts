import { BadRequestException, type ValidationError } from '@nestjs/common';
import type { FieldErrorDto } from './error-response.dto.js';

export class ValidationException extends BadRequestException {
  constructor(errors: ValidationError[]) {
    super({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      fields: toFieldErrors(errors),
    });
  }
}

/** Flattens nested errors, so that a nested field reads "address.city". */
function toFieldErrors(
  errors: ValidationError[],
  parentPath = '',
): FieldErrorDto[] {
  return errors.flatMap((error) => {
    const field = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const nested = toFieldErrors(error.children ?? [], field);
    if (!error.constraints) return nested;
    return [
      {
        field,
        rules: Object.keys(error.constraints),
        messages: Object.values(error.constraints),
      },
      ...nested,
    ];
  });
}

import { BadRequestException, ConflictException } from '@nestjs/common';

/** Refuses one field, for a rule that needs the database. */
export const invalidField = (field: string, rule: string, message: string) =>
  new BadRequestException({
    code: 'VALIDATION_ERROR',
    message: 'Validation failed',
    fields: [{ field, rules: [rule], messages: [message] }],
  });

export const conflict = (code: string, message: string) =>
  new ConflictException({ code, message });

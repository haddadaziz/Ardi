import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/** An empty text means that the information is not known. */
export const OptionalText =
  (maxLength: number) => (target: object, key: string) => {
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string'
        ? value.trim().replace(/\s+/g, ' ') || null
        : value,
    )(target, key);
    IsOptional()(target, key);
    IsString()(target, key);
    MaxLength(maxLength)(target, key);
    ApiPropertyOptional({ type: String, nullable: true, maxLength })(
      target,
      key,
    );
  };

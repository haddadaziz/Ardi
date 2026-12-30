import { plainToInstance } from 'class-transformer';
import {
  IsInt,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export class Environment {
  @IsInt()
  @Min(1)
  @Max(65535)
  API_PORT: number = 3001;

  @Matches(/^postgres(ql)?:\/\/.+/, {
    message: 'DATABASE_URL must be a PostgreSQL connection string',
  })
  DATABASE_URL: string;

  @MinLength(32, {
    message: 'JWT_ACCESS_SECRET must have at least 32 characters',
  })
  JWT_ACCESS_SECRET: string;

  @IsUrl({ require_tld: false, require_protocol: true })
  WEB_ORIGIN: string = 'http://localhost:3000';
}

/** Stops the API at startup, with a clear message, when a variable is missing or invalid. */
export function validateEnvironment(raw: Record<string, unknown>): Environment {
  const environment = plainToInstance(Environment, raw, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });
  const errors = validateSync(environment);
  if (errors.length > 0) {
    const reasons = errors.flatMap((error) =>
      Object.values(error.constraints ?? {}),
    );
    throw new Error(`Invalid environment: ${reasons.join('; ')}`);
  }
  return environment;
}

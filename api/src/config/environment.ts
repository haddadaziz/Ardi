import { plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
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

  /** Address of the website, written in the links sent by e-mail. */
  @IsUrl({ require_tld: false, require_protocol: true })
  SITE_URL: string = isProduction() ? '' : 'http://localhost:3000';

  /** Without it in production, nobody could confirm an address or reset a password. */
  @Matches(/^smtps?:\/\/.+/, {
    message: 'SMTP_URL must look like smtps://user:password@host:465',
  })
  SMTP_URL: string = isProduction() ? '' : 'smtp://localhost:1025';

  @IsNotEmpty()
  MAIL_FROM: string = 'Ardi <ne-pas-repondre@ardi.test>';

  /** The free server is for non-commercial use: the paid one has its own address. */
  @IsUrl({ require_tld: false, require_protocol: true })
  OPEN_METEO_URL: string = 'https://api.open-meteo.com';

  /** Empty with the free server. */
  @IsString()
  OPEN_METEO_API_KEY: string = '';

  /** Lines that a person reads, or JSON that a hosting service can search. */
  @IsIn(['text', 'json'])
  LOG_FORMAT: 'text' | 'json' = 'text';

  /** Swagger. Off in production, unless it is asked for. */
  @IsIn(['on', 'off'])
  API_DOCS: 'on' | 'off' = isProduction() ? 'off' : 'on';
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/** Stops the API at startup, with a clear message, when a variable is missing or invalid. */
export function validateEnvironment(raw: Record<string, unknown>): Environment {
  // "SITE_URL=" in the .env file means the default value.
  const filled = Object.entries(raw).filter(([, value]) => value !== '');
  const environment = plainToInstance(Environment, Object.fromEntries(filled), {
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

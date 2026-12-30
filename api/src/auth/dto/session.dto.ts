import { ApiProperty } from '@nestjs/swagger';
import { UserDto } from '../../users/user.dto.js';

export class TokensDto {
  @ApiProperty({
    description: "À envoyer dans l'en-tête Authorization: Bearer",
  })
  accessToken: string;

  @ApiProperty()
  accessTokenExpiresAt: Date;

  @ApiProperty({ description: 'Utilisable une seule fois sur /auth/refresh' })
  refreshToken: string;

  @ApiProperty()
  refreshTokenExpiresAt: Date;
}

export class SessionDto extends TokensDto {
  @ApiProperty({ type: UserDto })
  user: UserDto;
}

export type Tokens = Omit<SessionDto, 'user'>;

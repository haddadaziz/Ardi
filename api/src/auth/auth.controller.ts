import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import type { User } from '../generated/prisma/client.js';
import { UserDto } from '../users/user.dto.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import {
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
} from './dto/credentials.dto.js';
import { SessionDto, TokensDto } from './dto/session.dto.js';
import { LoginThrottlerGuard } from './guards/login-throttler.guard.js';
import { TokensService } from './tokens.service.js';

@ApiTags('Comptes')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({
    summary: 'Crée un compte gérant ou technicien et ouvre une session',
  })
  @ApiCreatedResponse({ type: SessionDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'Un compte utilise déjà cet e-mail (EMAIL_TAKEN)',
  })
  register(@Body() dto: RegisterDto): Promise<SessionDto> {
    return this.auth.register(dto);
  }

  @Public()
  @UseGuards(LoginThrottlerGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ouvre une session' })
  @ApiOkResponse({ type: SessionDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    description: 'E-mail ou mot de passe incorrect (INVALID_CREDENTIALS)',
  })
  @ApiTooManyRequestsResponse({
    type: ErrorResponseDto,
    description: 'Plus de 10 essais en une minute pour cet e-mail',
  })
  login(@Body() dto: LoginDto): Promise<SessionDto> {
    return this.auth.login(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Échange un refresh token contre de nouveaux jetons',
    description:
      'Un refresh token déjà utilisé ferme toutes les sessions du compte.',
  })
  @ApiOkResponse({ type: TokensDto })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    description: 'Session terminée (INVALID_REFRESH_TOKEN)',
  })
  refresh(@Body() { refreshToken }: RefreshTokenDto): Promise<TokensDto> {
    return this.tokens.rotate(refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Ferme la session, même si le jeton d’accès a expiré',
  })
  @ApiNoContentResponse()
  logout(@Body() { refreshToken }: RefreshTokenDto): Promise<void> {
    return this.tokens.close(refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Profil de la personne connectée' })
  @ApiOkResponse({ type: UserDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  me(@CurrentUser() user: User): UserDto {
    return UserDto.from(user);
  }
}

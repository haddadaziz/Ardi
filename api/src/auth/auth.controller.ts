import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import type { User } from '../generated/prisma/client.js';
import { UserDto } from '../users/user.dto.js';
import { UsersService } from '../users/users.service.js';
import { AccountLinksService } from './account-links.service.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LinkTokenDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateProfileDto,
} from './dto/credentials.dto.js';
import { SessionDto, TokensDto } from './dto/session.dto.js';
import { AccountThrottlerGuard } from './guards/account-throttler.guard.js';
import { LoginThrottlerGuard } from './guards/login-throttler.guard.js';
import { TokensService } from './tokens.service.js';

@ApiTags('Comptes')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
    private readonly links: AccountLinksService,
    private readonly users: UsersService,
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

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Envoie un lien pour choisir un nouveau mot de passe',
    description:
      'La réponse est la même si aucun compte n’a cette adresse. Un lien par minute au plus.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  forgotPassword(@Body() { email }: ForgotPasswordDto): void {
    // Not awaited: the response time would reveal which e-mails have an account.
    void this.links.requestPasswordReset(email);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Change le mot de passe avec le lien reçu, et ferme les sessions',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiGoneResponse({
    type: ErrorResponseDto,
    description: 'Lien déjà utilisé, remplacé ou expiré (LINK_EXPIRED)',
  })
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.links.resetPassword(dto.token, dto.password);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirme l’adresse e-mail avec le lien reçu' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiGoneResponse({
    type: ErrorResponseDto,
    description: 'Lien déjà utilisé, remplacé ou expiré (LINK_EXPIRED)',
  })
  verifyEmail(@Body() { token }: LinkTokenDto): Promise<void> {
    return this.links.verifyEmail(token);
  }

  @Post('verify-email/send')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Envoie un nouveau lien de confirmation, un par minute au plus',
  })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'L’e-mail n’a pas pu partir (MAIL_UNAVAILABLE)',
  })
  sendVerification(@CurrentUser() user: User): Promise<void> {
    return this.links.sendVerification(user);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Profil de la personne connectée' })
  @ApiOkResponse({ type: UserDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  me(@CurrentUser() user: User): UserDto {
    return UserDto.from(user);
  }

  @Patch('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change le nom de la personne connectée' })
  @ApiOkResponse({ type: UserDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  async rename(
    @CurrentUser() { id }: User,
    @Body() { fullName }: UpdateProfileDto,
  ): Promise<UserDto> {
    return UserDto.from(await this.users.rename(id, fullName));
  }

  @UseGuards(AccountThrottlerGuard)
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change le mot de passe, avec celui d’avant',
    description:
      'Ferme les autres sessions et en ouvre une nouvelle ici. Un e-mail prévient la personne.',
  })
  @ApiOkResponse({ type: SessionDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Le mot de passe actuel est faux (champ currentPassword)',
  })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiTooManyRequestsResponse({
    type: ErrorResponseDto,
    description: 'Plus de 10 essais en une minute',
  })
  changePassword(
    @CurrentUser() user: User,
    @Body() dto: ChangePasswordDto,
  ): Promise<SessionDto> {
    return this.auth.changePassword(user, dto);
  }
}

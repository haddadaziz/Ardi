import { ApiProperty, IntersectionType, PickType } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import {
  NormalizeEmail,
  NormalizeSpaces,
} from '../../common/validation/normalize.js';
import { UserRole } from '../../generated/prisma/client.js';

/** Nobody can sign up as an administrator. */
const SIGN_UP_ROLES = [UserRole.MANAGER, UserRole.TECHNICIAN];

export class LoginDto {
  @ApiProperty({ example: 'salma@exemple.ma' })
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'olives-et-soleil' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;
}

export class RegisterDto {
  @ApiProperty({ example: 'Salma Idrissi' })
  @NormalizeSpaces()
  @IsString()
  @Length(2, 100)
  fullName: string;

  @ApiProperty({ example: 'salma@exemple.ma' })
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'olives-et-soleil', minLength: 8, maxLength: 128 })
  @IsString()
  @Length(8, 128)
  password: string;

  @ApiProperty({ enum: SIGN_UP_ROLES, example: UserRole.MANAGER })
  @IsIn(SIGN_UP_ROLES)
  role: UserRole;
}

export class UpdateProfileDto extends PickType(RegisterDto, ['fullName']) {}

export class ChangePasswordDto extends PickType(RegisterDto, ['password']) {
  @ApiProperty({ example: 'olives-et-soleil' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword: string;
}

export class ForgotPasswordDto extends PickType(LoginDto, ['email']) {}

export class LinkTokenDto {
  @ApiProperty({ description: 'Jeton contenu dans le lien reçu par e-mail' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  token: string;
}

export class ResetPasswordDto extends IntersectionType(
  LinkTokenDto,
  PickType(RegisterDto, ['password']),
) {}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  refreshToken: string;
}

import { ApiProperty } from '@nestjs/swagger';
import { type User, UserRole } from '../generated/prisma/client.js';

/** What the API shows of an account: never the password hash. */
export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Salma Idrissi' })
  fullName: string;

  @ApiProperty({ example: 'salma@exemple.ma' })
  email: string;

  @ApiProperty({ enum: UserRole, enumName: 'UserRole' })
  role: UserRole;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: "Vide tant que l'utilisateur n'a pas d'exploitation",
  })
  farmId: string | null;

  @ApiProperty({
    description: 'Faux tant que le lien envoyé à cette adresse n’a pas servi',
  })
  isEmailVerified: boolean;

  @ApiProperty()
  createdAt: Date;

  static from(user: User): UserDto {
    const { id, fullName, email, role, farmId, createdAt } = user;
    const isEmailVerified = user.emailVerifiedAt !== null;
    return { id, fullName, email, role, farmId, isEmailVerified, createdAt };
  }
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FieldErrorDto {
  @ApiProperty({ example: 'email', description: 'Chemin du champ refusé' })
  field: string;

  @ApiProperty({
    example: ['isEmail'],
    description: 'Règles non respectées, que le site web traduit',
    type: [String],
  })
  rules: string[];

  @ApiProperty({ example: ['email must be an email'], type: [String] })
  messages: string[];
}

export class ErrorResponseDto {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({
    example: 'VALIDATION_ERROR',
    description: "Code stable de l'erreur, que le site web traduit",
  })
  code: string;

  @ApiProperty({ example: 'Validation failed' })
  message: string;

  @ApiPropertyOptional({ type: [FieldErrorDto] })
  fields?: FieldErrorDto[];

  @ApiProperty({ example: '/api/parcels' })
  path: string;

  @ApiProperty({ example: '2027-01-10T09:00:00.000Z' })
  timestamp: string;
}

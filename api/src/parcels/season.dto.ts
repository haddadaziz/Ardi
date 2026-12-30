import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNotEmptyObject,
  registerDecorator,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ActiveCropDto, RotationAlertDto } from './parcel.dto.js';
import type { NextCrop, Suggestion, SuggestionReason } from './rotation.js';
import { isPastDay } from './season.js';

export const IsPastDay = () => (target: object, propertyName: string) =>
  registerDecorator({
    name: 'isPastDay',
    target: target.constructor,
    propertyName,
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && isPastDay(value),
      defaultMessage: () => `${propertyName} must be a day that has come`,
    },
  });

/** A season that is over. */
export class PastSeasonDto extends ActiveCropDto {
  @ApiProperty({
    format: 'date',
    example: '2026-06-20',
    description: 'Fin de la culture : récolte ou arrachage',
  })
  @IsPastDay()
  endDate: string;
}

export class NextSeasonDto {
  @ApiPropertyOptional({
    format: 'date',
    example: '2026-06-20',
    description: 'Fin de la culture en place, obligatoire s’il y en a une',
  })
  @ValidateIf((dto: NextSeasonDto) => dto.endDate !== undefined)
  @IsPastDay()
  endDate?: string;

  @ApiPropertyOptional({
    type: ActiveCropDto,
    nullable: true,
    description: 'Nouvelle culture, vide pour laisser la parcelle au repos',
  })
  @ValidateIf((dto: NextSeasonDto) => dto.crop != null)
  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => ActiveCropDto)
  crop?: ActiveCropDto | null;
}

export class NextCropDto {
  @ApiProperty({ example: 'SOFT_WHEAT' })
  code: string;

  @ApiProperty({
    type: RotationAlertDto,
    nullable: true,
    description: 'Alerte que cette culture donnerait',
  })
  alert: RotationAlertDto | null;

  static from({ crop, alert }: NextCrop): NextCropDto {
    return { code: crop.code, alert };
  }
}

export class SuggestionDto {
  @ApiProperty({ example: 'CHICKPEA' })
  code: string;

  @ApiProperty({
    enum: ['FIXES_NITROGEN', 'USES_NITROGEN', 'OTHER_FAMILY'],
    description:
      'Légumineuse qui enrichit le sol en azote, céréale qui en profite, ou autre famille',
  })
  reason: SuggestionReason;

  static from({ crop, reason }: Suggestion): SuggestionDto {
    return { code: crop.code, reason };
  }
}

export class NextCropsDto {
  @ApiProperty({ type: [SuggestionDto], description: 'Trois au maximum' })
  suggestions: SuggestionDto[];

  @ApiProperty({ type: [NextCropDto], description: 'Toutes les cultures' })
  crops: NextCropDto[];
}

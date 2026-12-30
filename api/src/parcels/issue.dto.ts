import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import { OptionalText } from '../common/validation/optional-text.js';
import {
  type CropIssue,
  CropIssueKind,
  SeverityLevel,
} from '../generated/prisma/client.js';
import { IsPastDay } from './season.dto.js';
import { toDay } from './season.js';

export class SaveIssueDto {
  @ApiProperty({
    enum: CropIssueKind,
    enumName: 'CropIssueKind',
    description: 'Maladie ou ravageur',
  })
  @IsEnum(CropIssueKind)
  kind: CropIssueKind;

  @ApiProperty({ example: 'Mildiou' })
  @NormalizeSpaces()
  @IsString()
  @Length(2, 60)
  name: string;

  @ApiProperty({ enum: SeverityLevel, enumName: 'SeverityLevel' })
  @IsEnum(SeverityLevel)
  severity: SeverityLevel;

  @ApiProperty({ format: 'date', example: '2026-12-20' })
  @IsPastDay()
  observedOn: string;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Vide tant que le problème est présent',
  })
  @IsOptional()
  @IsPastDay()
  resolvedOn?: string | null;

  @OptionalText(300)
  notes?: string | null;
}

export type IssueWithAuthor = CropIssue & {
  reportedBy: { fullName: string } | null;
};

export class IssueDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: CropIssueKind, enumName: 'CropIssueKind' })
  kind: CropIssueKind;

  @ApiProperty({ example: 'Mildiou' })
  name: string;

  @ApiProperty({ enum: SeverityLevel, enumName: 'SeverityLevel' })
  severity: SeverityLevel;

  @ApiProperty({ format: 'date' })
  observedOn: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  resolvedOn: string | null;

  @ApiProperty({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Nom de la personne qui l’a signalé',
  })
  reportedBy: string | null;

  static from(issue: IssueWithAuthor): IssueDto {
    const { id, kind, name, severity, observedOn, resolvedOn, notes } = issue;
    return {
      id,
      kind,
      name,
      severity,
      observedOn: toDay(observedOn),
      resolvedOn: resolvedOn && toDay(resolvedOn),
      notes,
      reportedBy: issue.reportedBy?.fullName ?? null,
    };
  }
}

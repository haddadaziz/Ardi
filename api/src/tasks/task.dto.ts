import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmptyObject,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  registerDecorator,
  ValidateNested,
} from 'class-validator';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import { OptionalText } from '../common/validation/optional-text.js';
import {
  InputCategory,
  InputUnit,
  LaborUnit,
  type Prisma,
  TaskStatus,
  TaskType,
} from '../generated/prisma/client.js';
import { IsPastDay } from '../parcels/season.dto.js';
import { isSowingDate, toDay } from '../parcels/season.js';
import { laborCostOf } from './task-rules.js';

const MAX_INPUTS = 20;

const IsPlannedDay = () => (target: object, propertyName: string) =>
  registerDecorator({
    name: 'isPlannedDay',
    target: target.constructor,
    propertyName,
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && isSowingDate(value),
      defaultMessage: () =>
        `${propertyName} must be a day such as 2026-11-15, at most a year from now`,
    },
  });

export class TaskInputDto {
  @ApiProperty({ format: 'uuid', description: 'Article du stock' })
  @IsUUID()
  itemId: string;

  @ApiProperty({
    example: 120,
    description: 'Pour toute la parcelle ou tout le troupeau',
  })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1_000_000)
  quantity: number;
}

export class LaborDto {
  @ApiProperty({ example: 6, description: 'Heures ou journées, au total' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000)
  quantity: number;

  @ApiProperty({ enum: LaborUnit, enumName: 'LaborUnit' })
  @IsEnum(LaborUnit)
  unit: LaborUnit;

  @ApiProperty({ example: 100, description: 'Dirhams par heure ou journée' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000)
  unitCost: number;
}

/** What a task takes: planned first, then as it was really done. */
class WorkDto {
  @ApiProperty({ type: [TaskInputDto], description: 'Vide si rien ne sert' })
  @IsArray()
  @ArrayMaxSize(MAX_INPUTS)
  @ArrayUnique((input?: TaskInputDto) => input?.itemId)
  @ValidateNested({ each: true })
  @Type(() => TaskInputDto)
  inputs: TaskInputDto[];

  @ApiPropertyOptional({ type: LaborDto, nullable: true })
  @IsOptional()
  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => LaborDto)
  labor?: LaborDto | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 80,
    description: 'Pour une irrigation seulement',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1_000_000)
  waterVolumeM3?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 7,
    description:
      'Délai avant récolte en jours, obligatoire pour un traitement phytosanitaire',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  darDays?: number | null;

  @OptionalText(500)
  notes?: string | null;
}

export class SaveTaskDto extends WorkDto {
  @ApiProperty({ example: 'Urée au tallage' })
  @NormalizeSpaces()
  @IsString()
  @Length(2, 80)
  title: string;

  @ApiProperty({
    enum: TaskType,
    enumName: 'TaskType',
    description:
      'FEEDING et CLEANING pour un troupeau, OTHER pour les deux, les autres pour une parcelle',
  })
  @IsEnum(TaskType)
  type: TaskType;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Une parcelle ou un troupeau, jamais les deux',
  })
  @IsOptional()
  @IsUUID()
  parcelId?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  herdId?: string | null;

  @ApiProperty({ format: 'uuid', description: 'Membre de l’exploitation' })
  @IsUUID()
  assignedToId: string;

  @ApiProperty({ format: 'date', example: '2027-01-10' })
  @IsPlannedDay()
  scheduledDate: string;
}

export class CompleteTaskDto extends WorkDto {
  @ApiProperty({ format: 'date', example: '2026-12-20' })
  @IsPastDay()
  completedOn: string;
}

export class TasksQueryDto {
  @ApiPropertyOptional({
    example: '2026-12',
    description: 'Toutes les interventions prévues ou faites ce mois-ci',
  })
  @IsOptional()
  @Matches(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/)
  month?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  parcelId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  herdId?: string;
}

export const withDetails = {
  assignedTo: { select: { id: true, fullName: true } },
  inputs: {
    include: { inputItem: true },
    orderBy: { inputItem: { name: 'asc' } },
  },
  stockMovements: {
    where: { type: 'OUT' },
    orderBy: { position: 'desc' },
  },
} satisfies Prisma.TaskInclude;

export type TaskWithDetails = Prisma.TaskGetPayload<{
  include: typeof withDetails;
}>;

/** What each item cost, once the task is done. An older use was put back in stock. */
export const usesOf = (task: TaskWithDetails) =>
  task.status === TaskStatus.COMPLETED
    ? task.inputs.flatMap(
        ({ inputItemId }) =>
          task.stockMovements.find(
            (movement) => movement.inputItemId === inputItemId,
          ) ?? [],
      )
    : [];

export class AssigneeDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Youssef Amrani' })
  fullName: string;
}

export class TaskInputDetailDto extends TaskInputDto {
  @ApiProperty({ example: 'Urée 46 %' })
  name: string;

  @ApiProperty({ enum: InputCategory, enumName: 'InputCategory' })
  category: InputCategory;

  @ApiProperty({ enum: InputUnit, enumName: 'InputUnit' })
  unit: InputUnit;

  @ApiProperty({ type: Number, nullable: true })
  dosePerHectare: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Une fois l’intervention terminée. Réservé au gérant',
  })
  cost: number | null;
}

export class TaskDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Urée au tallage' })
  title: string;

  @ApiProperty({ enum: TaskType, enumName: 'TaskType' })
  type: TaskType;

  @ApiProperty({ enum: TaskStatus, enumName: 'TaskStatus' })
  status: TaskStatus;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  parcelId: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  herdId: string | null;

  @ApiProperty({ type: AssigneeDto })
  assignedTo: AssigneeDto;

  @ApiProperty({ format: 'date' })
  scheduledDate: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  completedOn: string | null;

  @ApiProperty({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({ type: [TaskInputDetailDto] })
  inputs: TaskInputDetailDto[];

  @ApiProperty({ type: LaborDto, nullable: true })
  labor: LaborDto | null;

  @ApiProperty({ type: Number, nullable: true })
  waterVolumeM3: number | null;

  @ApiProperty({ type: Number, nullable: true })
  darDays: number | null;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Premier jour où la récolte est de nouveau possible',
  })
  darEndDate: string | null;

  @ApiProperty({ description: 'Main-d’œuvre, en dirhams' })
  laborCost: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Intrants et main-d’œuvre, une fois l’intervention terminée. Réservé au gérant',
  })
  totalCost: number | null;

  static from(task: TaskWithDetails, withCosts: boolean): TaskDto {
    const { id, title, type, status, parcelId, herdId, notes } = task;
    const { laborQuantity, laborUnit, laborUnitCost, darDays } = task;
    const { completedAt, darEndDate, assignedTo } = task;
    const uses = usesOf(task);
    const laborCost = laborCostOf(laborQuantity, laborUnitCost);
    const isPriced = withCosts && status === TaskStatus.COMPLETED;
    return {
      id,
      title,
      type,
      status,
      parcelId,
      herdId,
      assignedTo,
      scheduledDate: toDay(task.scheduledDate),
      completedOn: completedAt && toDay(completedAt),
      notes,
      inputs: task.inputs.map(
        ({ inputItemId, inputItem, quantity, dosePerHectare }) => ({
          itemId: inputItemId,
          name: inputItem.name,
          category: inputItem.category,
          unit: inputItem.unit,
          quantity: quantity.toNumber(),
          dosePerHectare: dosePerHectare?.toNumber() ?? null,
          cost: isPriced
            ? (uses
                .find((use) => use.inputItemId === inputItemId)
                ?.totalCost.toNumber() ?? null)
            : null,
        }),
      ),
      labor:
        laborQuantity && laborUnit && laborUnitCost
          ? {
              quantity: laborQuantity.toNumber(),
              unit: laborUnit,
              unitCost: laborUnitCost.toNumber(),
            }
          : null,
      waterVolumeM3: task.waterVolumeM3?.toNumber() ?? null,
      darDays,
      darEndDate: darEndDate && toDay(darEndDate),
      laborCost: laborCost.toNumber(),
      totalCost: isPriced
        ? uses
            .reduce((sum, { totalCost }) => sum.plus(totalCost), laborCost)
            .toNumber()
        : null,
    };
  }
}

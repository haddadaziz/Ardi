import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmptyObject,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import { OptionalText } from '../common/validation/optional-text.js';
import {
  InputCategory,
  type InputItem,
  InputUnit,
  MovementType,
  type StockMovement,
  StockReason,
} from '../generated/prisma/client.js';
import { IsPastDay } from '../parcels/season.dto.js';
import { toDay } from '../parcels/season.js';
import {
  STOCK_STATUSES,
  statusOf,
  type StockStatus,
  totalOf,
} from './stock-level.js';

const MAX_QUANTITY = 1_000_000;
const MAX_PRICE = 100_000;
const SMALLEST_QUANTITY = 0.001;

const IsQuantity = (min: number) => (target: object, key: string) => {
  IsNumber({ maxDecimalPlaces: 3 })(target, key);
  Min(min)(target, key);
  Max(MAX_QUANTITY)(target, key);
};

const IsPrice = () => (target: object, key: string) => {
  IsNumber({ maxDecimalPlaces: 2 })(target, key);
  Min(0)(target, key);
  Max(MAX_PRICE)(target, key);
};

/** What is already in the store. */
export class StockEntryDto {
  @ApiProperty({ example: 350 })
  @IsQuantity(SMALLEST_QUANTITY)
  quantity: number;

  @ApiProperty({ example: 6.5, description: 'Dirhams par unité' })
  @IsPrice()
  unitCost: number;

  @ApiProperty({ format: 'date', example: '2026-12-15' })
  @IsPastDay()
  date: string;
}

export class CreateStockItemDto {
  @ApiProperty({
    example: 'Urée 46 %',
    description: 'Unique dans l’exploitation',
  })
  @NormalizeSpaces()
  @IsString()
  @Length(2, 80)
  name: string;

  @ApiProperty({ enum: InputCategory, enumName: 'InputCategory' })
  @IsEnum(InputCategory)
  category: InputCategory;

  @ApiProperty({ enum: InputUnit, enumName: 'InputUnit' })
  @IsEnum(InputUnit)
  unit: InputUnit;

  @ApiProperty({
    example: 100,
    description: 'Alerte en dessous de cette quantité, 0 pour aucune alerte',
  })
  @IsQuantity(0)
  lowStockThreshold: number;

  @ApiPropertyOptional({
    type: StockEntryDto,
    nullable: true,
    description: 'Vide si l’article n’est pas encore en stock',
  })
  @IsOptional()
  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => StockEntryDto)
  entry?: StockEntryDto | null;
}

/** The unit cannot change: every quantity of the journal depends on it. */
export class UpdateStockItemDto extends PartialType(
  OmitType(CreateStockItemDto, ['unit', 'entry']),
  { skipNullProperties: false },
) {}

const RECORDED_REASONS = [
  StockReason.PURCHASE,
  StockReason.USE,
  StockReason.LOSS,
  StockReason.COUNT,
] as const;

export class RecordStockMovementDto {
  @ApiProperty({ enum: RECORDED_REASONS })
  @IsIn(RECORDED_REASONS)
  reason: (typeof RECORDED_REASONS)[number];

  @ApiProperty({ format: 'date', example: '2026-12-20' })
  @IsPastDay()
  date: string;

  @ApiProperty({
    example: 50,
    description:
      'Quantité entrée ou sortie. Pour COUNT, quantité réellement comptée',
  })
  @IsQuantity(0)
  quantity: number;

  @ApiPropertyOptional({
    example: 6.8,
    description: 'Prix d’achat par unité, pour un achat seulement',
  })
  @IsOptional()
  @IsPrice()
  unitCost?: number;

  @OptionalText(300)
  notes?: string | null;
}

/** What the farm produced goes in an item it already has, or in a new one. */
export class ProductEntryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Article qui le reçoit, sauf avec newItemName',
  })
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @ApiPropertyOptional({
    example: 'Orge de la ferme',
    description: 'Crée l’article, compté en kilos. Réservé au gérant',
  })
  @IsOptional()
  @NormalizeSpaces()
  @IsString()
  @Length(2, 80)
  newItemName?: string;

  @ApiProperty({ format: 'date', example: '2026-12-20' })
  @IsPastDay()
  date: string;

  @OptionalText(300)
  notes?: string | null;
}

export class RecordManureDto extends ProductEntryDto {
  @ApiProperty({ example: 1500, description: 'Dans l’unité de l’article' })
  @IsQuantity(SMALLEST_QUANTITY)
  quantity: number;

  @ApiPropertyOptional({
    example: 0.3,
    description:
      'Valeur par unité, comptée dans les recettes du troupeau. Rien si elle est absente. Réservée au gérant',
  })
  @IsOptional()
  @IsPrice()
  unitCost?: number;
}

export class StockItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Urée 46 %' })
  name: string;

  @ApiProperty({ enum: InputCategory, enumName: 'InputCategory' })
  category: InputCategory;

  @ApiProperty({ enum: InputUnit, enumName: 'InputUnit' })
  unit: InputUnit;

  @ApiProperty({ example: 350 })
  quantity: number;

  @ApiProperty({ example: 100 })
  lowStockThreshold: number;

  @ApiProperty({
    enum: STOCK_STATUSES,
    description: 'LOW sous le seuil d’alerte, OUT quand il n’y en a plus',
  })
  status: StockStatus;

  @ApiProperty()
  isArchived: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Prix d’achat moyen du stock. Réservé au gérant',
  })
  unitCost: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Valeur du stock en dirhams. Réservée au gérant',
  })
  value: number | null;

  static from(item: InputItem, withCosts: boolean): StockItemDto {
    const { id, name, category, unit, quantityInStock, isArchived } = item;
    const { unitCost } = item;
    return {
      id,
      name,
      category,
      unit,
      quantity: quantityInStock.toNumber(),
      lowStockThreshold: item.lowStockThreshold.toNumber(),
      status: statusOf(item),
      isArchived,
      unitCost: withCosts ? unitCost.toNumber() : null,
      value: withCosts
        ? totalOf({ quantity: quantityInStock, unitCost }).toNumber()
        : null,
    };
  }
}

export type MovementWithAuthor = StockMovement & {
  recordedBy: { fullName: string } | null;
  task: { id: string; title: string } | null;
  harvestLot: { id: string; lotCode: string } | null;
  herd: { id: string; name: string } | null;
};

export class MovementTaskDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Urée au tallage' })
  title: string;
}

export class MovementLotDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'ARDI-7K4M-9QXT' })
  lotCode: string;
}

export class MovementHerdDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Vaches laitières' })
  name: string;
}

export class StockMovementDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: MovementType, enumName: 'MovementType' })
  type: MovementType;

  @ApiProperty({ enum: StockReason, enumName: 'StockReason' })
  reason: StockReason;

  @ApiProperty({ format: 'date' })
  date: string;

  @ApiProperty({ example: 50, description: 'Toujours positive' })
  quantity: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Prix unitaire au moment du mouvement. Réservé au gérant',
  })
  unitCost: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Réservé au gérant',
  })
  totalCost: number | null;

  @ApiProperty({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Nom de la personne qui l’a enregistré',
  })
  recordedBy: string | null;

  @ApiProperty({
    type: MovementTaskDto,
    nullable: true,
    description: 'Intervention qui a utilisé l’article',
  })
  task: MovementTaskDto | null;

  @ApiProperty({
    type: MovementLotDto,
    nullable: true,
    description: 'Lot de récolte gardé comme aliment',
  })
  harvestLot: MovementLotDto | null;

  @ApiProperty({
    type: MovementHerdDto,
    nullable: true,
    description: 'Troupeau qui a donné le fumier',
  })
  herd: MovementHerdDto | null;

  static from(
    movement: MovementWithAuthor,
    withCosts: boolean,
  ): StockMovementDto {
    const { id, type, reason, date, quantity, notes } = movement;
    return {
      id,
      type,
      reason,
      date: toDay(date),
      quantity: quantity.toNumber(),
      unitCost: withCosts ? movement.unitCost.toNumber() : null,
      totalCost: withCosts ? movement.totalCost.toNumber() : null,
      notes,
      recordedBy: movement.recordedBy?.fullName ?? null,
      task: movement.task,
      harvestLot: movement.harvestLot,
      herd: movement.herd,
    };
  }
}

export type StockItemDetail = {
  item: InputItem;
  /** The latest day first. */
  movements: MovementWithAuthor[];
  isRemovable: boolean;
};

export class StockItemDetailDto extends StockItemDto {
  @ApiProperty({
    type: [StockMovementDto],
    description: 'Du jour le plus récent au plus ancien',
  })
  movements: StockMovementDto[];

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Seul mouvement que le gérant peut annuler : le dernier enregistré, quelle que soit sa date',
  })
  undoableId: string | null;

  @ApiProperty({
    description: 'Faux dès qu’une sortie existe : il ne peut qu’être archivé',
  })
  isRemovable: boolean;

  static fromDetail(
    { item, movements, isRemovable }: StockItemDetail,
    withCosts: boolean,
  ): StockItemDetailDto {
    const { ...summary } = StockItemDto.from(item, withCosts);
    const position = Math.max(...movements.map(({ position }) => position));
    const lastRecorded = movements.find((one) => one.position === position);
    return {
      ...summary,
      movements: movements.map((movement) =>
        StockMovementDto.from(movement, withCosts),
      ),
      undoableId:
        lastRecorded && !lastRecorded.taskId && !item.isArchived
          ? lastRecorded.id
          : null,
      isRemovable,
    };
  }
}

export class JournalQueryDto {
  @ApiPropertyOptional({ description: '`next` de la page précédente' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  before?: number;
}

export type JournalMovement = MovementWithAuthor & {
  inputItem: Pick<InputItem, 'id' | 'name' | 'unit'>;
};

export class JournalMovementDto extends StockMovementDto {
  @ApiProperty({ format: 'uuid' })
  itemId: string;

  @ApiProperty({ example: 'Urée 46 %' })
  itemName: string;

  @ApiProperty({ enum: InputUnit, enumName: 'InputUnit' })
  unit: InputUnit;

  static fromJournal(
    movement: JournalMovement,
    withCosts: boolean,
  ): JournalMovementDto {
    const { ...line } = StockMovementDto.from(movement, withCosts);
    const { id: itemId, name: itemName, unit } = movement.inputItem;
    return { ...line, itemId, itemName, unit };
  }
}

export class JournalDto {
  @ApiProperty({ type: [JournalMovementDto] })
  movements: JournalMovementDto[];

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'À envoyer dans `before` pour lire la suite',
  })
  next: number | null;
}

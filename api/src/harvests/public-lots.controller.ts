import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import { AnimalLotsService } from './animal-lots.service.js';
import { HarvestsService } from './harvests.service.js';
import { readLotCode } from './lot-code.js';
import { PublicAnimalLotDto, PublicLotDto } from './public-lot.dto.js';

/** Apart from the lots of the farm, so that nothing private is added here by mistake. */
@Public()
@ApiTags('Traçabilité publique')
@Controller('public/lots')
export class PublicLotsController {
  constructor(
    private readonly harvests: HarvestsService,
    private readonly animalLots: AnimalLotsService,
  ) {}

  @Get(':code')
  @ApiOperation({
    summary: 'Fiche publique d’un lot, ouverte par son QR code',
    description:
      'Sans connexion. Aucun prix, aucune quantité, aucune personne, ni la position ou le nom de la parcelle ou du troupeau.',
  })
  @ApiExtraModels(PublicLotDto, PublicAnimalLotDto)
  @ApiOkResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(PublicLotDto) },
        { $ref: getSchemaPath(PublicAnimalLotDto) },
      ],
    },
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'LOT_NOT_FOUND',
  })
  async find(
    @Param('code') text: string,
  ): Promise<PublicLotDto | PublicAnimalLotDto> {
    const code = readLotCode(text);
    const harvest = code && (await this.harvests.findPublic(code));
    if (harvest) return PublicLotDto.from(harvest);
    const lot = code && (await this.animalLots.findPublic(code));
    if (lot) return PublicAnimalLotDto.from(lot);
    throw new NotFoundException({
      code: 'LOT_NOT_FOUND',
      message: 'No lot has this code',
    });
  }
}

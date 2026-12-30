import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import { HarvestsService } from './harvests.service.js';
import { PublicLotDto } from './public-lot.dto.js';

/** Apart from the lots of the farm, so that nothing private is added here by mistake. */
@Public()
@ApiTags('Traçabilité publique')
@Controller('public/lots')
export class PublicLotsController {
  constructor(private readonly harvests: HarvestsService) {}

  @Get(':code')
  @ApiOperation({
    summary: 'Fiche publique d’un lot, ouverte par son QR code',
    description:
      'Sans connexion. Aucun prix, aucune quantité, aucune personne, ni la position ou le nom de la parcelle.',
  })
  @ApiOkResponse({ type: PublicLotDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'LOT_NOT_FOUND',
  })
  async find(@Param('code') code: string): Promise<PublicLotDto> {
    return PublicLotDto.from(await this.harvests.findPublic(code));
  }
}

import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../errors/error-response.dto.js';

/** Version of Ardi, also in both package.json files. */
const VERSION = '1.0.0';

const DESCRIPTION = `
API de pilotage d'exploitations et de coopératives agricoles.

**Essayer une route** : ouvrez une session avec \`POST /api/auth/login\`, copiez \`accessToken\`, puis collez-le dans **Authorize**. Il dure 15 minutes. Les comptes de la ferme de démonstration sont dans le README.

**Droits** : une route demande une connexion, sauf si elle n'a pas de cadenas. Une route réservée à un rôle le dit dans sa réponse 403. Un technicien ne reçoit jamais de prix.

**Isolement** : chacun ne voit que son exploitation. Une donnée d'une autre exploitation répond 404, comme si elle n'existait pas.

**Erreurs** : elles ont toutes la même forme, \`ErrorResponseDto\`. Le champ \`code\` est stable, par exemple \`DAR_ACTIVE\` ou \`NOT_ENOUGH_STOCK\`.
`.trim();

/** Every tag of the API, in the order of the page. */
const TAGS = {
  Comptes: 'Inscription, connexion, mot de passe et adresse e-mail',
  Exploitations: 'Exploitation du gérant et son équipe',
  Invitations: 'Faire venir un technicien dans l’exploitation',
  Parcelles: 'Parcelles de la carte et cultures connues d’Ardi',
  'Rotation des cultures': 'Saisons passées, culture suivante et alertes',
  'Analyses de sol': 'Résultats du laboratoire et conseils d’apport',
  'Maladies et ravageurs': 'Problèmes signalés sur une parcelle',
  Interventions: 'Travaux prévus et faits, intrants et main-d’œuvre',
  Stocks: 'Articles, mouvements et prix d’achat moyen',
  Météo: 'Prévisions et alertes de chaque lieu',
  Récoltes: 'Lots de récolte, avec le délai avant récolte (DAR)',
  'Élevage : bâtiments': 'Bâtiments placés sur la carte',
  'Élevage : troupeaux': 'Effectifs, animaux, mouvements et pâturages',
  'Élevage : alimentation et production': 'Rations, lait, œufs et pesées',
  'Élevage : reproduction': 'Saillies et naissances attendues',
  'Élevage : santé': 'Délais d’attente, maladies et mortalité',
  'Lots d’œufs et de lait': 'Lots à vendre, avec le délai d’attente',
  'Traçabilité publique': 'Fiche ouverte par le QR code, sans connexion',
  Rentabilité: 'Coûts, recettes et marge, pour le gérant',
  Supervision: 'Vue de la plateforme, pour l’administrateur',
  'État de l’API': 'Pour l’hébergeur',
};

export function setupSwagger(app: INestApplication): void {
  SwaggerModule.setup('api/docs', app, () => createDocument(app), {
    customSiteTitle: 'Ardi API',
  });
}

function createDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Ardi API')
    .setDescription(DESCRIPTION)
    .setVersion(VERSION)
    .addBearerAuth();
  for (const [name, description] of Object.entries(TAGS)) {
    config.addTag(name, description);
  }
  const document = SwaggerModule.createDocument(app, config.build(), {
    extraModels: [ErrorResponseDto],
  });
  describeRefusedPaths(document);
  return document;
}

/** A path parameter with a wrong format is refused by a pipe, on every route. */
function describeRefusedPaths(document: OpenAPIObject): void {
  for (const [
    path,
    { get, post, put, patch, delete: remove },
  ] of Object.entries(document.paths)) {
    // The code of a public lot is looked up as it is: a wrong one answers 404.
    if (!path.includes('{') || path.includes('/public/')) continue;
    for (const operation of [get, post, put, patch, remove]) {
      if (!operation) continue;
      operation.responses['400'] ??= {
        description: 'Une valeur de l’adresse n’a pas le bon format',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponseDto' },
          },
        },
      };
    }
  }
}

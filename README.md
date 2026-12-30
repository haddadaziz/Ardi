# Ardi — Plateforme SaaS Modulaire de Pilotage Agricole (AgriTech MVP)

Dépôt du projet fil rouge **Ardi** (NestJS, Next.js, PostgreSQL / Prisma).

## Architecture

```
api/                 API REST NestJS (validation, format d'erreur commun, Swagger)
web/                 Site Next.js (App Router, Tailwind CSS, traductions)
docs/diagrams/       Diagrammes UML et Gantt
docker-compose.yml   PostgreSQL, API et site web
.env.example         Modèle de configuration
```

## Lancer le projet

Prérequis : [Docker Desktop](https://www.docker.com/products/docker-desktop/), démarré.

```
copy .env.example .env
docker compose up --build
```

(`cp .env.example .env` sous macOS ou Linux.)

| Service | Adresse |
| --- | --- |
| Site web | http://localhost:3000 |
| Documentation Swagger | http://localhost:3001/api/docs |
| État de l'API | http://localhost:3001/api/health |
| Tables de la base (Adminer) | http://localhost:8080/?pgsql=db&username=ardi&db=ardi |
| PostgreSQL | `localhost:5433` |

Les migrations de la base sont appliquées automatiquement avant le démarrage de l'API.

`Ctrl+C` puis `docker compose down` arrête tout. Les données de la base sont conservées.
Si un port est déjà pris, changez-le dans `.env`.

## Développer avec rechargement automatique

Prérequis : Node.js 24. Seule la base tourne dans Docker, l'API et le site tournent dans deux terminaux :

```
docker compose up -d db
cd api && npm install && npm run db:deploy && npm run start:dev
cd web && npm install && npm run dev
```

Sous Windows PowerShell 5, lancez les commandes jointes par `&&` une par une.

## Base de données

Le schéma est dans `api/prisma/schema.prisma`, et chaque changement dans `api/prisma/migrations/`. Le projet utilise **Prisma 7** : ne pas passer à Prisma 8 sans décision, car ses commandes et son API sont différentes.

Pour voir les tables dans le navigateur, ouvrez http://localhost:8080/?pgsql=db&username=ardi&db=ardi et entrez le `POSTGRES_PASSWORD` de votre `.env`.

| Commande (dans `api/`) | Effet |
| --- | --- |
| `npm run db:migrate -- --name <nom>` | Crée et applique une migration après un changement du schéma |
| `npm run db:deploy` | Applique les migrations existantes |
| `npm run db:studio` | Ouvre Prisma Studio, autre façon de voir et modifier les données |

Certaines règles sont écrites en SQL, car Prisma ne sait pas les exprimer (`..._business_rules/migration.sql`) : stock jamais négatif, superficie positive, DAR obligatoire pour un traitement, une seule saison en cours par parcelle, une seule invitation en attente par e-mail. La base refuse aussi une tâche ou un lot rattaché à la parcelle d'une autre exploitation.

## Vérifier le code

| Dossier | Commandes |
| --- | --- |
| `api/` | `npm run lint`, `npm test`, `npm run test:e2e`, `npm run test:db`, `npm run build` |
| `web/` | `npm run lint`, `npm run typecheck`, `npm run build` |

`npm run test:db` demande une base démarrée (`docker compose up -d db`). Il utilise une base séparée, `ardi_test`, recréée à chaque fois.

## Conventions de l'API

- Les entrées passent par des DTO `class-validator`. Un champ inconnu ou invalide donne une erreur 400.
- Toutes les erreurs ont la même forme : `statusCode`, `code`, `message`, `path`, `timestamp`, et `fields` pour les champs refusés. Le site web traduit les `code` et les `rules`.

## Langues

Les textes sont dans `web/src/messages/`. Le MVP est en français. L'arabe est prêt côté technique (sens de lecture, logo, police) : il reste à traduire `ar.json`, et un texte manquant s'affiche en français. Pour l'essayer, créez un cookie `locale` de valeur `ar`.

## Diagrammes

Les diagrammes sont au format **draw.io**, un fichier par diagramme, à ouvrir sur [app.diagrams.net](https://app.diagrams.net) :

| Diagramme | Contenu |
| --- | --- |
| [Classes](docs/diagrams/ardi-diagramme-de-classe.drawio) | `User`, `RefreshToken`, `Farm`, `Invitation`, `Parcel`, `Crop`, `CropRotation`, `SoilAnalysis`, `Task`, `TaskInput`, `WeatherAlert`, `InputItem`, `StockMovement`, `HarvestLot` et les énumérations |
| [Cas d'utilisation](docs/diagrams/ardi-diagramme-de-cas-d-utilisation.drawio) | `Gérant`, `Technicien`, `Membre de l'exploitation`, `Administrateur Plateforme`, `Visiteur / Acheteur`, `API Open-Meteo` |
| [Séquence](docs/diagrams/ardi-diagramme-de-sequence.drawio) | 2 pages : validation d'une tâche avec décrémentation atomique du stock (`prisma.$transaction`), puis déclaration d'une récolte avec contrôle DAR |
| [Gantt](docs/diagrams/ardi-diagramme-de-gantt.drawio) | Planning du MVP sur 12 semaines (6 sprints) |

## Branches

- `dev` : branche de travail, qui réunit les fonctionnalités validées.
- `main` et `prod` : mises à jour à la fin du projet.
- Une branche par fonctionnalité (par exemple `feature/prisma-schema`), créée depuis `dev`, fusionnée dans `dev` après validation, puis supprimée.

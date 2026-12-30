# Ardi — Plateforme SaaS Modulaire de Pilotage Agricole (AgriTech MVP)

Dépôt du projet fil rouge **Ardi** (NestJS, Next.js, PostgreSQL / Prisma).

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

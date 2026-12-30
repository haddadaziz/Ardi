# Ardi — Plateforme SaaS Modulaire de Pilotage Agricole (AgriTech MVP)

Dépôt du projet fil rouge **Ardi** (NestJS, Next.js, PostgreSQL / Prisma).

## Diagrammes UML

Les diagrammes UML complets au format **draw.io** sont disponibles dans :
- [`docs/diagrams/ardi-diagrams.drawio`](docs/diagrams/ardi-diagrams.drawio)

Il contient 3 onglets importables directement sur [app.diagrams.net](https://app.diagrams.net) :
1. **Diagramme de Classes UML** (`User`, `Farm`, `Invitation`, `Parcel`, `CropRotation`, `SoilAnalysis`, `Task`, `WeatherAlert`, `InputItem`, `StockMovement`, `HarvestLot`)
2. **Diagramme de Cas d'Utilisation** (`Gérant`, `Technicien`, `Membre de l'exploitation`, `Administrateur Plateforme`, `Visiteur / Acheteur`, `API Open-Meteo`)
3. **Diagramme de Séquence** (Validation d'une tâche, décrémentation atomique du stock via `prisma.$transaction` et contrôle DAR)

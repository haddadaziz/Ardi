# Ardi — Plateforme SaaS Modulaire de Pilotage Agricole (AgriTech MVP)

Dépôt du projet fil rouge **Ardi** (NestJS, Next.js, PostgreSQL / Prisma).

Ardi aide une exploitation ou une coopérative agricole marocaine à suivre ses parcelles, ses troupeaux, ses stocks et ses travaux, de la carte à la vente :

- **Terrain** : carte satellite, rotation des cultures, analyses de sol, maladies, météo et alertes.
- **Travail** : interventions du gérant et du technicien, main-d'œuvre, stock qui baisse tout seul quand un travail est terminé.
- **Élevage** : bâtiments, troupeaux, santé, alimentation, reproduction, lait, œufs et pesées.
- **Vente** : récolte refusée tant que le délai d'un traitement court (DAR), lots avec QR code et fiche publique, rentabilité par culture et par troupeau.

Pour l'essayer : [lancer le projet](#lancer-le-projet), puis créer la [ferme de démonstration](#ferme-de-démonstration).

## État du projet

Version 1.0.0 : la première version complète, à lancer sur un ordinateur. Elle n'est pas encore en ligne, et voici ce qu'il faut savoir avant de s'en servir pour de vrai :

- **Conseils à faire valider** : les repères agronomiques (sol, cultures, météo) par un agronome, et ceux de l'[élevage](docs/valeurs-elevage.md) par un vétérinaire. Ils viennent de sources publiques et ne remplacent pas leur avis.
- **Mise en ligne** : il faut un nom de domaine, un service d'envoi d'e-mails, HTTPS, des sauvegardes et un premier compte administrateur. La liste complète est dans [docs/lancement.md](docs/lancement.md).
- **Météo** : le service gratuit d'Open-Meteo est réservé à un usage non commercial. Faire payer Ardi demande un abonnement.
- **Langue** : le site est en français. L'arabe est prêt côté technique, il reste à traduire.

## Architecture

```
api/                 API REST NestJS (validation, format d'erreur commun, Swagger)
web/                 Site Next.js (App Router, Tailwind CSS, traductions)
docs/diagrams/       Diagrammes UML et Gantt
docs/lancement.md    Ce qui reste à faire avant l'ouverture au public
.github/workflows/   Vérifications automatiques
api/demo/            Ferme de démonstration
docker-compose.yml   PostgreSQL, API et site web
.env.example         Modèle de configuration
```

## Lancer le projet

Prérequis : [Git](https://git-scm.com/downloads) et [Docker Desktop](https://www.docker.com/products/docker-desktop/), démarré.

Prenez la version livrée, qui est sur la branche `prod` :

```
git clone --branch prod https://github.com/haddadaziz/Ardi.git
cd Ardi
```

Puis, dans PowerShell, à la racine du projet :

```powershell
copy .env.example .env
Add-Content .env "`nJWT_ACCESS_SECRET=$((New-Guid).Guid)$((New-Guid).Guid)"
docker compose up --build
```

La deuxième ligne crée la clé secrète qui signe les connexions, propre à chaque machine. Sous macOS ou Linux :

```sh
cp .env.example .env
echo "JWT_ACCESS_SECRET=$(openssl rand -hex 32)" >> .env
docker compose up --build
```

| Service | Adresse |
| --- | --- |
| Site web | http://localhost:3000 |
| Documentation Swagger | http://localhost:3001/api/docs |
| État de l'API | http://localhost:3001/api/health |
| E-mails envoyés par Ardi (Mailpit) | http://localhost:8025 |
| Tables de la base (Adminer) | http://localhost:8080/?pgsql=db&username=ardi&db=ardi |
| PostgreSQL | `localhost:5433` |

La carte a besoin d'une clé Esri gratuite pour ses photos, voir [Carte et parcelles](#carte-et-parcelles).

Les migrations de la base sont appliquées automatiquement avant le démarrage de l'API.

`Ctrl+C` puis `docker compose down` arrête tout. Les données de la base sont conservées.
Si un port est déjà pris, changez-le dans `.env`. Sans Docker, voir [les ports](#changer-un-port-sans-docker).

## Développer avec rechargement automatique

Prérequis : Node.js 24. Le fichier `.env` se crée comme ci-dessus. Seules la base et la boîte e-mail tournent dans Docker, l'API et le site tournent dans deux terminaux :

```
docker compose up -d db mail
cd api && npm ci && npm run db:deploy && npm run start:dev
cd web && npm ci && npm run dev
```

Lancé ainsi, le site lit sa clé Esri dans `web/.env.local` (`ESRI_API_KEY=...`), et non dans le `.env` de la racine.

`npm ci` installe les versions exactes du projet. `npm install` sert seulement à ajouter ou à mettre à jour un paquet, car il peut modifier `package-lock.json`.

Sous Windows PowerShell 5, lancez les commandes jointes par `&&` une par une.

### Changer un port sans Docker

Docker adapte les adresses tout seul. Sans lui, changer un port dans `.env` demande aussi ceci :

| Port changé | À adapter |
| --- | --- |
| `POSTGRES_PORT` | Le port dans `DATABASE_URL`, dans `.env` |
| `API_PORT` | `API_URL=http://localhost:<port>` dans `web/.env.local` |

## Base de données

Le schéma est dans `api/prisma/schema.prisma`, et chaque changement dans `api/prisma/migrations/`. Le projet utilise **Prisma 7** : ne pas passer à Prisma 8 sans décision, car ses commandes et son API sont différentes.

Pour voir les tables dans le navigateur, ouvrez http://localhost:8080/?pgsql=db&username=ardi&db=ardi et entrez le `POSTGRES_PASSWORD` de votre `.env`.

| Commande (dans `api/`) | Effet |
| --- | --- |
| `npm run db:migrate -- --name <nom>` | Crée et applique une migration après un changement du schéma |
| `npm run db:deploy` | Applique les migrations existantes |
| `npm run db:studio` | Ouvre Prisma Studio, autre façon de voir et modifier les données |

Certaines règles sont écrites en SQL, car Prisma ne sait pas les exprimer (`..._business_rules/migration.sql`) : stock jamais négatif, superficie positive, DAR obligatoire pour un traitement, une seule saison en cours par parcelle, une seule invitation en attente par e-mail. Celles de l'élevage sont dans `..._livestock/migration.sql` : capacité positive, suivi imposé par l'espèce, un seul pâturage en cours par troupeau. Celles des stocks sont dans `..._stock/migration.sql` : nom d'article unique dans l'exploitation, motif cohérent avec le sens du mouvement. Celles de la santé animale sont dans `..._animal_health/migration.sql` : durée et délais d'attente obligatoires pour un traitement vétérinaire. Celles de la reproduction et des productions sont dans `..._herd_production/migration.sql` : une seule saillie en attente par femelle, une seule saisie de lait ou d'œufs et une seule pesée par jour. Celle des récoltes est dans `..._harvest_lots/migration.sql` : forme du code d'un lot. Celles de la rentabilité de l'élevage sont dans `..._herd_profitability/migration.sql` : un prix seulement pour un achat, une vente ou un abattage, des œufs entiers et des jours dans l'ordre pour un lot. Celles de ce que la ferme garde pour elle sont dans `..._farm_products_to_stock/migration.sql` : un lot pour une récolte mise en stock, un troupeau pour du fumier. Celles des interventions sont dans `..._tasks_and_crop_issues/migration.sql` : une parcelle ou un troupeau, jamais les deux, et un travail qui leur convient. La base refuse aussi une tâche ou un lot rattaché à la parcelle d'une autre exploitation.

## Ferme de démonstration

Une exploitation inventée, avec six parcelles, quatre troupeaux, des stocks, des interventions et des récoltes, pour tout essayer sans rien saisir :

```
docker compose run --rm --build demo
```

| Compte | E-mail | Mot de passe |
| --- | --- | --- |
| Gérant | `gerant@demo.ardi.test` | `demo-ardi-2027` |
| Technicien | `technicien@demo.ardi.test` | `demo-ardi-2027` |

| À voir | Où |
| --- | --- |
| Délai avant récolte en cours | Jnan du puits : la récolte est refusée encore cinq jours |
| QR code, DAR respecté ou non | Récoltes : un lot de tomates porte « DAR non respecté » |
| Lots d'œufs et de lait, délai d'attente respecté ou non | Récoltes, puis Œufs et lait : un lot d'œufs porte « Hors délai », un lot de lait est sans prix |
| Alertes de rotation | Bir Nord (même culture) et Les Buttes (même famille) |
| Sol à corriger, attaque forte | Les Buttes |
| Stock bas, article épuisé | Aliment pondeuses et Vaccin Newcastle |
| Délais d'attente, mortalité anormale | Pondeuses, et la vache Warda (MA 0415) |
| Bâtiment trop plein | Bergerie |
| Troupeau à nourrir, ration et coût | Brebis Sardi, puis Pondeuses : six jours d'aliment en stock |
| Naissances attendues | Louiza (MA 0507) dans une semaine, et 12 brebis |
| Récolte gardée comme aliment | Récoltes, le lot de luzerne : une partie est dans Foin de luzerne |
| Fumier ramassé puis épandu | Stocks, Fumier : des Laitières vers Grande pièce |
| Baisse de la ponte et du lait | Pondeuses, et Laitières |
| Croissance et indice de consommation | Poulets de chair |
| Marge des cultures et de chaque troupeau, coûts et eau | Rentabilité : coût du litre, de l'œuf et du kilo. La campagne précédente montre une orge à perte |

- **Vos comptes ne changent pas** : la commande n'écrit que dans la ferme de `gerant@demo.ardi.test`. Un test le vérifie.
- **Relancer la commande** remet cette ferme à neuf et efface ce qui y a été ajouté. Les dates partent du jour où elle est lancée : relancez-la avant une présentation, sinon les délais sont terminés. Les lots reçoivent de nouveaux codes.
- **Jamais en production toute seule** : `docker compose up` ne la lance pas, et l'image de l'API ne la contient pas. Hors d'un poste de développement, elle refuse le mot de passe ci-dessus et demande `DEMO_PASSWORD`.
- **Pour la compléter** : `api/demo/farm.ts` passe par les services de l'API, donc par les mêmes règles que le site. Une table qui ne disparaît pas avec une parcelle, un troupeau ou une intervention s'ajoute à `emptyFarm`, dans `api/demo/accounts.ts`.
- Les délais d'attente et les doses sont des exemples, pas des valeurs vétérinaires. Sans Docker : `npm run demo:farm`, dans `api/`.

Par temps calme, aucune alerte météo ne s'affiche. Pour en montrer, avec une semaine inventée de pluie, de vent, de chergui et de gel :

```
docker compose -f docker-compose.yml -f docker-compose.weather.yml up -d --build
```

Toutes les exploitations du poste voient alors cette météo. Pour revenir aux vraies prévisions : `docker compose up -d --remove-orphans`.

## Vérifier le code

| Dossier | Commandes |
| --- | --- |
| `api/` | `npm run format:check`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run test:db`, `npm run build` |
| `web/` | `npm run lint`, `npm run typecheck`, `npm run build` |

`npm run test:db` demande une base démarrée (`docker compose up -d db`). Il utilise une base séparée, `ardi_test`, recréée à chaque fois.

Une nouvelle adresse de l'API qui contient un identifiant doit être ajoutée à `api/test/farm-isolation.db-spec.ts` : sinon ce test échoue. Il essaie chaque adresse avec les données d'une autre exploitation.

À chaque envoi sur GitHub, `.github/workflows/checks.yml` lance ces commandes, démarre le projet complet avec Docker et cherche les failles connues des dépendances. Le résultat est dans l'onglet **Actions** du dépôt.

Pour voir les mises à jour disponibles : `npm outdated`, dans `api/` et dans `web/`. Aucun outil n'ouvre de branche ou ne fait de commit tout seul.

Dans `api/package.json`, `overrides` impose des versions corrigées de deux paquets installés par Prisma 7. À retirer quand Prisma les aura mis à jour.

## Conventions de l'API

- Swagger (http://localhost:3001/api/docs) décrit chaque route, ses champs et ses erreurs. Pour essayer une route, suivez les étapes en haut de sa page.
- Une nouvelle route a un résumé, une réponse décrite et un groupe connu de `api/src/common/docs/swagger.ts` : sinon `npm run test:e2e` échoue.
- Les entrées passent par des DTO `class-validator`. Un champ inconnu ou invalide donne une erreur 400.
- Toutes les erreurs ont la même forme : `statusCode`, `code`, `message`, `path`, `timestamp`, et `fields` pour les champs refusés. Le site web traduit les `code` et les `rules`.

## Réglages et journaux

L'API et le site vérifient leurs réglages au démarrage. L'API s'arrête si l'un d'eux manque ou est invalide. En production, le site affiche l'erreur dans ses journaux et ne sert aucune page.

| Variable | Effet |
| --- | --- |
| `API_DOCS` | `on` ou `off` : affiche Swagger. Masqué par défaut quand `NODE_ENV=production`, affiché par `docker-compose.yml` |
| `LOG_FORMAT` | `text` (par défaut) ou `json`, plus facile à filtrer chez un hébergeur |
| `OPEN_METEO_URL`, `OPEN_METEO_API_KEY` | Serveur des prévisions, et sa clé avec un abonnement. Le serveur gratuit par défaut |
| `API_URL` | Adresse de l'API pour le site, obligatoire en production |
| `SITE_URL` | Adresse du site écrite dans les QR codes et dans les liens des e-mails. L'API et le site la demandent en production, voir [QR code et fiche publique](#qr-code-et-fiche-publique) |
| `SMTP_URL`, `MAIL_FROM` | Serveur d'envoi des e-mails, obligatoire en production, et leur expéditeur, voir [E-mails](#e-mails) |

L'API écrit une ligne par requête : méthode, chemin, statut et durée. Le contenu, les jetons et les paramètres de l'adresse n'y sont jamais.

Les en-têtes de sécurité du site sont dans `web/next.config.ts`.

## Comptes et rôles

| Route | Effet |
| --- | --- |
| `POST /api/auth/register` | Crée un compte gérant ou technicien et ouvre une session |
| `POST /api/auth/login` | Ouvre une session |
| `POST /api/auth/refresh` | Échange le refresh token contre de nouveaux jetons |
| `POST /api/auth/logout` | Ferme la session |
| `GET` et `PATCH /api/auth/me` | Profil de la personne connectée, et son nom à corriger |
| `POST /api/auth/change-password` | Change le mot de passe avec celui d'avant, et ferme les autres sessions |
| `POST /api/auth/forgot-password` | Envoie un lien pour choisir un nouveau mot de passe |
| `POST /api/auth/reset-password` | Change le mot de passe avec ce lien, et ferme les sessions |
| `POST /api/auth/verify-email` | Confirme l'adresse e-mail avec le lien reçu à l'inscription |
| `POST /api/auth/verify-email/send` | Envoie un nouveau lien de confirmation |

- **Toute route demande une connexion**, sauf avec `@Public()`. `@Roles('MANAGER')` la limite à des rôles, et `@CurrentUser()` donne l'utilisateur, relu dans la base à chaque requête : un nouveau rôle ou une nouvelle exploitation compte tout de suite.
- Les mots de passe sont hachés avec Argon2id. Après 10 essais en une minute sur un même e-mail, la connexion répond 429.
- Le jeton d'accès (JWT) dure 15 minutes. Le refresh token dure 30 jours, ne sert qu'une fois, et seule son empreinte est stockée. S'il revient plus d'une minute après avoir servi, il a pu être volé : toutes les sessions du compte sont fermées.
- **Liens par e-mail** (`api/src/auth/account-links.service.ts`) : chacun sert une seule fois. Il dure une heure pour un mot de passe, 24 heures pour une adresse. Un nouveau lien remplace l'ancien, un par minute au plus, et seule son empreinte est stockée. Un lien mort répond 410 (`LINK_EXPIRED`).
- **Mot de passe oublié** : la réponse est la même si l'adresse n'a pas de compte. Le changement ferme toutes les sessions : un jeton d'accès déjà donné marche encore 15 minutes au plus. Un e-mail prévient le titulaire du compte. La personne se reconnecte elle-même, comme le conseille l'[OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
- **Mon compte** (`/compte`) : le nom et le mot de passe. L'adresse e-mail ne se change pas encore.
- **Adresse à confirmer** : un technicien ne voit ses invitations qu'ensuite (403 `EMAIL_NOT_VERIFIED`), sinon n'importe qui pourrait s'inscrire avec l'adresse invitée. `@VerifiedUser()` pose cette règle. Un gérant n'est pas bloqué : son menu le lui rappelle. Les comptes créés avant cette règle sont considérés comme confirmés.
- Personne ne peut s'inscrire comme administrateur, voir [Supervision](#supervision).
- Le navigateur ne voit jamais les jetons : le serveur Next.js les garde dans des cookies `HttpOnly` et appelle l'API. `web/src/proxy.ts` renouvelle la session. Une page protégée commence par `await requireUser()`.

### E-mails

Sur un poste de développement, aucun e-mail ne part : Mailpit les reçoit tous et les montre sur http://localhost:8025. En production, mettez dans `SMTP_URL` l'adresse donnée par un service d'envoi, et dans `MAIL_FROM` une adresse de votre domaine. Si l'envoi échoue, l'inscription marche quand même et le lien peut être redemandé.

## Supervision

| Route | Effet |
| --- | --- |
| `GET /api/admin/overview` | Nombre d'exploitations, de comptes et d'hectares |
| `GET /api/admin/farms` et `GET /api/admin/farms/:id` | Exploitations (`?search=`, `?region=`, `?page=`), puis l'une d'elles avec son équipe |
| `GET /api/admin/accounts` | Comptes (`?search=`, `?role=`, `?page=`) |

- **Réservée au rôle `ADMIN`**, sur `/administration`. Elle ne fait que lire : aucune route ne modifie quoi que ce soit.
- **Ce qu'elle ne montre pas** : prix, marges, quantités récoltées et position des parcelles. Un administrateur n'a pas d'exploitation, donc les autres routes lui répondent 403.
- **Dernière visite** : `users.last_seen_at`, écrit quand une session s'ouvre ou se renouvelle, donc à 15 minutes près.

Pour créer un administrateur, ou lui renvoyer un lien :

```
docker compose exec api node dist/create-admin.js nom@exemple.com "Nom complet"
```

Le mot de passe se choisit avec le lien reçu par e-mail : il n'est jamais tapé dans une commande. Une adresse qui a déjà un compte gérant ou technicien est refusée.

## Exploitations et invitations

| Route | Effet |
| --- | --- |
| `POST /api/farms` | Le gérant crée son exploitation, une seule par gérant |
| `GET` et `PATCH /api/farms/mine` | Lit ou modifie sa propre exploitation |
| `GET /api/farms/mine/members` | Équipe de l'exploitation |
| `DELETE /api/farms/mine/members/:id` | Le gérant retire un technicien |
| `POST /api/farms/mine/leave` | Le technicien quitte l'exploitation |
| `POST` et `GET /api/invitations` | Le gérant invite un technicien, et suit ses invitations |
| `POST /api/invitations/:id/send` | Le gérant envoie de nouveau l'e-mail d'une invitation en attente |
| `DELETE /api/invitations/:id` | Le gérant annule une invitation en attente |
| `GET /api/invitations/received` | Le technicien voit les invitations à son adresse |
| `POST /api/invitations/:id/accept` et `/reject` | Le technicien rejoint l'exploitation, ou refuse |

- **Isolation entre exploitations** : `@FarmId()` donne l'exploitation de l'utilisateur connecté, ou répond 403 (`NO_FARM`). Toute requête métier doit filtrer avec cette valeur. Aucune route ne reçoit l'identifiant d'une exploitation, et une ressource d'une autre exploitation répond 404.
- **Numéro national** de l'exploitation : facultatif et libre, car son format dépend du service qui le donne.
- **E-mail d'invitation** (`api/src/invitations/invitation-mail.ts`) : il mène à l'inscription déjà remplie, ou à la connexion si la personne a un compte. Il ne part que si le gérant a confirmé sa propre adresse, pour que personne n'écrive à des inconnus au nom d'Ardi. Un e-mail toutes les dix minutes au plus par invitation, et 20 invitations par heure (429 `TOO_MANY_INVITATIONS`).
- Sans e-mail, l'invitation marche quand même : le technicien la voit en se connectant avec l'adresse invitée, même si son compte est créé après. Le gérant peut aussi copier le lien d'inscription.
- **Durée** : une invitation peut être acceptée pendant 14 jours. Expirée, elle reste visible du gérant, qui peut inviter de nouveau la même adresse.
- **Retrait ou départ d'un technicien** : l'accès s'arrête tout de suite. Ses interventions ouvertes passent au gérant. Ce qu'il a déjà noté garde son nom, et son compte reste utilisable ailleurs.
- Un technicien appartient à une seule exploitation : en accepter une refuse les autres invitations.
- Sur le site, une page de l'exploitation commence par `await requireMember()`, qui envoie vers `/bienvenue` un compte sans exploitation.

## Carte et parcelles

| Route | Effet |
| --- | --- |
| `GET /api/parcels` et `GET /api/parcels/:id` | Parcelles de l'exploitation, archivées comprises |
| `POST /api/parcels`, `PATCH /api/parcels/:id` | Le gérant crée ou corrige une parcelle |
| `POST /api/parcels/:id/archive` et `/restore` | Le gérant archive une parcelle, ou la remet sur la carte |
| `PATCH /api/farms/mine` avec `outline` | Le gérant délimite son domaine, ou corrige son contour |
| `GET /api/crops` | Cultures connues d'Ardi, remplies par une migration |

- **Contour** : un polygone GeoJSON fermé, sans trou, sans côtés qui se croisent, de 200 coins au maximum. L'API le vérifie (`api/src/common/geo/polygon.ts`) et calcule la superficie sur l'ellipsoïde du GPS. Le site refait ce calcul pour l'afficher pendant le dessin, mais seule la valeur de l'API est enregistrée.
- **Domaine** : le gérant le délimite juste après avoir créé son exploitation, sur `/domaine`. Une exploitation sans contour reste utilisable, et la carte propose de l'ajouter. Les parcelles se dessinent ensuite sur le domaine. Une parcelle qui en dépasse est signalée sans être refusée, car certaines exploitations ont des terres séparées.
- **Retrouver sa ferme** : par la position GPS (avec l'ajout d'un coin là où l'on se trouve), par un village, par des coordonnées ou par un lien Google Maps. Les noms des lieux et des routes s'affichent pendant le dessin. Sur un téléphone, la position GPS exige HTTPS.
- **Culture en place** : c'est la saison (`crop_rotations`) sans date de fin. Modifier la parcelle corrige cette saison, sans en ajouter une autre.
- **Rotation, analyses de sol, maladies et ravageurs** : voir ci-dessous.
- **Archivage** : rien n'est supprimé. Une parcelle archivée ne se modifie plus (409 `PARCEL_ARCHIVED`).
- **Valeurs agronomiques** (`crops`) : ordres de grandeur, à faire vérifier par un agronome avant d'en tirer des conseils.
- **Vue 3D** : la photo est posée sur le relief, et les plants sont une illustration, choisie selon la culture et sa date. La vue du dessus la remplace sur un appareil modeste ou trop lent, et le bouton « 3D » permet de choisir.

### Rotation des cultures

| Route | Effet |
| --- | --- |
| `GET /api/parcels/:id/next-crops` | Cultures conseillées pour la suite, et alerte que donnerait chaque culture |
| `POST /api/parcels/:id/next-season` | Le gérant termine la culture en place, puis commence la suivante ou laisse la parcelle au repos |
| `POST /api/parcels/:id/seasons`, `PUT` et `DELETE /api/parcels/:id/seasons/:seasonId` | Le gérant ajoute, corrige ou retire une saison passée |

L'historique (`seasons`) et l'alerte (`rotationAlert`) font partie de chaque parcelle. Les règles sont dans `api/src/parcels/rotation.ts` :

- **Monoculture** (`SAME_CROP`) : la même culture revient dès la saison suivante. L'alerte compte les saisons de suite et n'interdit rien.
- **Même famille** (`SAME_FAMILY`) : une autre culture de la même famille, par exemple de l'orge après du blé.
- **Pas d'alerte** pour un verger ou une vigne (`crops.is_perennial`), ni après une année entière sans culture.
- **Conseils** : trois cultures au plus. Des légumineuses d'abord, ou des céréales après une légumineuse. Sur une parcelle en bour, seulement des cultures qui poussent avec la pluie (`crops.grows_rainfed`).
- Une parcelle porte une culture à la fois : deux saisons qui se chevauchent sont refusées (409 `SEASON_OVERLAP`).

### Analyses de sol

| Route | Effet |
| --- | --- |
| `GET /api/parcels/:id/soil-analyses` | Analyses, de la plus récente à la plus ancienne, comparées à la culture en place, ou à une autre avec `?crop=TOMATO` |
| `POST /api/parcels/:id/soil-analyses` | Le gérant enregistre les résultats du laboratoire, une analyse par jour au plus |
| `PUT` et `DELETE /api/parcels/:id/soil-analyses/:analysisId` | Le gérant corrige ou retire une analyse |

Le diagnostic et les conseils ne sont pas enregistrés : ils sont recalculés à chaque lecture, car ils dépendent de la culture. Les règles sont dans `api/src/parcels/soil-rules.ts`. **Ce sont des repères généraux, à faire valider par un agronome.**

- **Unités** : azote minéral, P₂O₅ Olsen et K₂O échangeable en mg/kg, matière organique en %, conductivité en dS/m.
- **pH et salinité** : comparés à ce que la culture supporte (table `crops`, seuils de salinité de la [FAO](https://www.fao.org/4/T0234E/T0234E03.htm)). Ces seuils valent pour la pâte saturée : une mesure sur extrait 1/5 est multipliée par 14 (sable), 6,5 (argile) ou 9,5 (autres sols).
- **Azote** : besoin de la culture, moins l'azote minéral des 30 premiers centimètres (1 mg/kg = 4,2 kg/ha). Jamais d'apport pour une légumineuse.
- **Phosphore et potassium** : sol pauvre sous 17,5 mg/kg de P₂O₅ ou 225 mg/kg de K₂O, riche au-dessus de 35 ou 300. La dose est de 120 % du besoin sur un sol pauvre, 100 % sur un sol moyen, rien sur un sol riche. Repères tirés des [normes établies dans les Doukkala](https://agrimaroc.net/intensificationagricole/10-badraoui.pdf) pour le blé et la betterave irrigués, étendus ici aux autres cultures. Le seuil de 35 est un choix d'Ardi.
- **Matière organique** : 20 t/ha de fumier ou de compost sous 2 %.
- **État du sol** (`soil` de chaque parcelle, couleurs de la carte) : bon, à surveiller, ou à corriger si une valeur est très loin du seuil.

### Maladies et ravageurs

| Route | Effet |
| --- | --- |
| `GET` et `POST /api/parcels/:id/issues` | Problèmes signalés sur la parcelle, puis en signaler un |
| `PUT /api/parcels/:id/issues/:issueId` | Corrige un signalement, ou indique la date où il a pris fin |
| `DELETE /api/parcels/:id/issues/:issueId` | Le gérant retire un signalement fait par erreur |

- **État sanitaire** (`health` de chaque parcelle, couleurs de la carte) : rien de signalé, à surveiller, ou attaque forte. Il dépend du problème le plus grave parmi ceux qui durent encore (`api/src/parcels/health-rules.ts`).
- **Traitement** : un signalement mène à une intervention déjà remplie. Terminer ce traitement ne ferme pas le signalement : c'est à l'équipe de constater que le problème a disparu.

### Clé Esri

1. Créez un compte gratuit [ArcGIS Location Platform](https://location.arcgis.com), puis ouvrez **My portal > Content > My content > New item > Developer credentials > API key credentials**.
2. Choisissez **Public application**, puis les droits **Basemap styles service** et **Geocode (not stored)**.
3. Dans **Referrers**, mettez l'adresse du site (`http://localhost:3000` en développement).
4. Ajoutez `ESRI_API_KEY=...` dans `.env`, puis relancez `docker compose up -d`.

Une clé dure un an au plus. Le navigateur la voit forcément : ce sont les **Referrers** et les droits qui la protègent. Prévoyez une clé séparée pour la production.

### Services extérieurs

Le navigateur appelle ces hôtes, à autoriser dans une future Content-Security-Policy :

| Hôte | Usage | Conditions |
| --- | --- | --- |
| `ibasemaps-api.arcgis.com` | Photos satellite | 2 millions de tuiles gratuites par mois, usage commercial permis, mention « Powered by Esri » obligatoire |
| `geocode-api.arcgis.com` | Recherche d'un lieu | 20 000 recherches gratuites par mois, résultats à ne pas enregistrer |
| `basemapstyles-api.arcgis.com`, `basemaps-api.arcgis.com`, `ibasemaps-api.arcgis.com` et `cdn.arcgis.com` | Noms des lieux et des routes, pendant le dessin seulement | Leurs tuiles s'ajoutent à la consommation, même droit de la clé que les photos |
| `s3.amazonaws.com/elevation-tiles-prod` | Relief ([Terrain Tiles](https://registry.opendata.aws/terrain-tiles)) | Données ouvertes, sources à citer, sans garantie de service |

L'API appelle `api.open-meteo.com`, voir [Météo](#météo).

Le serveur du site appelle aussi `maps.app.goo.gl` et `goo.gl/maps`, pour lire le lieu d'un lien court que l'utilisateur a collé.

Les sources sont affichées sur la carte (« Powered by Esri ⓘ »). Ne les retirez pas.

## Élevage

| Route | Effet |
| --- | --- |
| `GET /api/buildings` | Bâtiments, avec leur nombre d'animaux |
| `POST /api/buildings`, `PATCH` et `DELETE /api/buildings/:id` | Le gérant place, corrige ou retire un bâtiment |
| `GET /api/herds` et `GET /api/herds/:id` | Troupeaux, puis le détail de l'un d'eux : animaux, mouvements et pâturages |
| `POST /api/herds`, `PATCH` et `DELETE /api/herds/:id` | Le gérant crée, corrige ou supprime un troupeau |
| `POST /api/herds/:id/animals` | Ajoute un animal. Un technicien n'ajoute que des naissances |
| `PUT` et `DELETE /api/herds/:id/animals/:animalId` | Le gérant corrige un animal, ou retire une erreur de saisie |
| `GET`, `PUT` et `DELETE /api/herds/:id/animals/:animalId/photo` | Photo d'un animal, en JPEG. Toute l'équipe l'ajoute ou la remplace, le gérant la supprime |
| `POST /api/herds/:id/movements` | Enregistre une arrivée, un départ ou un transfert. Un technicien ne déclare que les naissances et les mortalités |
| `PATCH /api/herds/:id/movements/:movementId` | Le gérant écrit ou corrige le prix d'un achat, d'une vente ou d'un abattage |
| `DELETE /api/herds/:id/movements/:movementId` | Le gérant annule un mouvement |
| `POST /api/herds/:id/grazings`, `PATCH` et `DELETE /api/herds/:id/grazings/:grazingId` | Mène un troupeau sur une parcelle, termine ou retire ce pâturage |

- **Effectif** : jamais enregistré, c'est la somme des mouvements (`api/src/livestock/headcount.ts`). Un mouvement qui le ferait passer sous zéro, même un jour passé, est refusé (409 `NOT_ENOUGH_ANIMALS`).
- **Suivi** : un par un avec un numéro de boucle pour les bovins et les camelins, par bande pour les volailles, au choix pour les ovins et les caprins. Un numéro de boucle est unique dans l'exploitation.
- **Transfert** : entre deux troupeaux de même espèce et de même suivi. Il écrit un mouvement de chaque côté, et l'annuler retire les deux.
- **Capacité** : la dépasser donne une alerte, sans rien interdire.
- **Pâturage** : un seul en cours par troupeau. En commencer un autre termine le précédent.
- **Prix** : celui de tous les animaux du mouvement, facultatif et réservé au gérant. Entre plusieurs animaux suivis un par un, il est partagé au centime (`api/src/livestock/trade.ts`).
- **Photo** : le navigateur la réduit avant l'envoi (`web/src/lib/small-jpeg.ts`), ce qui retire aussi le lieu de la prise de vue. Elle est dans la base, donc dans ses sauvegardes, et 1 Mo est le maximum.
- **Volailles** : au-delà de 500 par bande, le site rappelle les obligations de la loi 49-99.

### Alimentation, reproduction et production

| Route | Effet |
| --- | --- |
| `GET /api/herds/:id/feeding` | Ration, jours d'aliment restants, coûts et distributions |
| `PUT /api/herds/:id/ration` | Le gérant écrit ce que le troupeau mange par jour |
| `POST /api/tasks/done` avec le type `FEEDING` | Distribue l'aliment, pour un ou plusieurs jours (`durationDays`) |
| `GET /api/breedings` | Naissances attendues dans toute l'exploitation |
| `GET` et `POST /api/herds/:id/breedings` | Saillies et inséminations d'un troupeau |
| `POST /api/herds/:id/breedings/:id/births` et `/failure` | Note une mise bas, ou une saillie sans suite |
| `POST /api/herds/:id/breedings/:id/reopen`, `DELETE /api/herds/:id/breedings/:id` | Le gérant annule la fin d'une saillie, ou supprime une erreur |
| `GET /api/herds/:id/productions` | Lait ou œufs des 90 derniers jours notés, et moyennes de la semaine |
| `PUT` et `DELETE /api/herds/:id/productions/:date` | Écrit ou remplace une journée. Seul le gérant la supprime |
| `GET` et `POST /api/herds/:id/weighings`, `DELETE /api/herds/:id/weighings/:id` | Pesées et croissance. Seul le gérant en supprime une |

- **Distribution** : c'est une [intervention](#interventions) terminée. Elle sort l'aliment du stock au prix d'achat moyen et son coût revient au troupeau. La rouvrir rend l'aliment au stock. La ration remplit seulement le formulaire : les quantités données restent libres.
- **Jours restants** : le stock divisé par ce que mangent chaque jour tous les troupeaux qui partagent cet aliment. Un troupeau vide ne compte pas (`api/src/livestock/feeding.ts`).
- **Coûts** : l'API ne les envoie pas à un technicien.
- **Durée de gestation** (`api/src/livestock/gestation.ts`) : vache 283 jours, chamelle 377, brebis et chèvre 150. C'est une moyenne : la mise bas peut varier d'une à deux semaines. [Sources et limites](docs/valeurs-elevage.md).
- **Naissance** : les petits entrent dans le troupeau de leur mère, avec leur mouvement `BIRTH`. Pour un lot, plusieurs naissances peuvent suivre la même saillie. Annuler retire les petits, sauf si quelque chose a été noté sur eux depuis (409 `YOUNG_HAVE_RECORDS`).
- **Nouvelle saillie** : pour une femelle suivie seule, elle termine celle d'avant sans suite.
- **Lait** : par animal ou pour tout le troupeau. **Œufs** : cassés compris. Le taux de ponte est le nombre d'œufs divisé par les poules présentes ce jour-là (`api/src/livestock/yield.ts`).
- **À ne pas vendre** : le lait et les œufs donnés pendant un délai d'attente sont signalés. Quand le lait de tout le troupeau est mélangé, un seul animal soigné suffit.
- **Indice de consommation** : kilos d'aliment distribués pour un kilo gagné, entre la première et la dernière pesée d'une bande de volailles (`api/src/livestock/growth.ts`). Il n'est pas calculé si un des aliments n'est pas compté en kilos.

## Santé animale

| Route | Effet |
| --- | --- |
| `GET /api/animal-health` | Pour chaque troupeau : délais d'attente en cours, mortalité anormale, maladies et prochain soin |
| `GET /api/herds/:id/health` | La même chose pour un troupeau, avec ses maladies et les ventes faites pendant un délai |
| `POST /api/herds/:id/diseases`, `PUT` et `DELETE /api/herds/:id/diseases/:diseaseId` | Signale une maladie, la corrige ou la déclare guérie, la supprime |
| `POST /api/tasks/done` | Note un soin déjà fait, sans le planifier |
| `GET /api/tasks?herdId=&isCare=true` | Les soins d'un troupeau |

- **Soins** : une vaccination, un traitement vétérinaire ou une visite est une [intervention](#interventions) sur un troupeau. Le calendrier, le stock et les coûts marchent donc de la même façon. Un animal vendu ou mort ne reçoit plus de soin.
- **Délais d'attente** : viande, puis lait ou œufs selon l'espèce, en jours. Ils sont obligatoires pour un vaccin et un traitement, 0 s'il n'y en a pas. Ardi n'en propose aucun : ils sont écrits sur la notice ou l'ordonnance.
- **Calcul** : le délai commence après la dernière dose (`api/src/animal-health/withdrawal.ts`). Il suit l'animal, ou la bande, dans un autre troupeau.
- **Blocage** : la vente et l'abattage sont refusés pendant un délai viande (409 `WITHDRAWAL_ACTIVE`). Les délais lait et œufs bloquent les [lots d'œufs et de lait](#lots-dœufs-et-de-lait).
- **Soin noté en retard** : les ventes déjà faites pendant son délai sont signalées dans le carnet.
- **Rappel** : en terminant un soin, une date de rappel ajoute le suivant au calendrier.
- **Mortalité anormale** (`api/src/animal-health/mortality.ts`) : en 7 jours, au moins 2 morts et plus de 3 % des volailles, ou plus de 1 % des autres animaux. **C'est un repère, à faire valider par un vétérinaire**, comme les noms de vaccins et de maladies proposés. [Sources et limites](docs/valeurs-elevage.md).

## Stocks

| Route | Effet |
| --- | --- |
| `GET /api/stock/items` et `GET /api/stock/items/:id` | Articles, archivés compris, puis l'un d'eux avec son journal |
| `POST /api/stock/items`, `PATCH /api/stock/items/:id` | Le gérant ajoute un article, avec ce qui est déjà en stock, ou le corrige |
| `POST /api/stock/items/:id/archive` et `/restore`, `DELETE /api/stock/items/:id` | Le gérant archive un article, le remet en stock, ou supprime une erreur de saisie |
| `POST /api/stock/items/:id/movements` | Enregistre un achat, une utilisation, une perte ou un inventaire |
| `DELETE /api/stock/items/:id/movements/:movementId` | Le gérant annule le dernier mouvement enregistré d'un article |
| `POST /api/harvests/:id/stock` | Met une récolte, ou une partie, dans le stock d'aliments |
| `POST /api/herds/:id/manure` | Met le fumier d'un troupeau en stock, comme engrais |
| `GET /api/stock/movements` | Journal de tous les articles par date, 50 mouvements à la fois |

- **Quantité et prix** : ils changent seulement par un mouvement, dans la même transaction. La ligne de l'article est verrouillée, donc deux sorties simultanées ne peuvent pas prendre le même stock. Une sortie trop grande est refusée (409 `NOT_ENOUGH_STOCK`).
- **Prix moyen** : un achat est mélangé au stock restant (100 kg à 4 DH puis 50 kg à 7 DH donnent 5 DH le kg). Une sortie part à ce prix, conservé dans le journal. Le calcul est dans `api/src/stock/stock-level.ts`.
- **Inventaire** : on saisit la quantité comptée, et le journal enregistre l'écart.
- **Annulation** : le dernier mouvement enregistré seulement, quelle que soit sa date, car le prix des suivants en dépend. Pour une erreur plus ancienne, faire un inventaire.
- **Récolte gardée comme aliment** : elle entre au coût de revient du kilo à ce jour, sauf si le gérant écrit une autre valeur. Cette valeur ne change plus ensuite. Pour un article compté en sacs, on donne aussi le nombre de sacs. La partie en stock ne peut plus disparaître du lot (409 `LOT_IN_STOCK`) : il faut d'abord annuler l'entrée.
- **Fumier** : une intervention de fertilisation l'épand ensuite, comme un autre engrais. Sans valeur écrite par le gérant, il ne compte pas dans la rentabilité.
- **Alerte** : quand il reste moins que le seuil choisi. Un seuil de 0 ne donne aucune alerte. Le menu affiche le nombre d'articles à racheter.
- **Interventions** : terminer une intervention sort ses intrants du stock (voir ci-dessous). Le journal donne le lien vers elle.
- **Technicien** : il déclare les utilisations et les pertes, et met en stock une récolte ou du fumier dans un article qui existe. L'API ne lui envoie aucun prix.
- **Unité** : elle ne change plus après la création, car tout le journal en dépend.
- **Suppression** : possible tant que rien n'est sorti. Ensuite, l'article s'archive et garde son journal.

## Interventions

| Route | Effet |
| --- | --- |
| `GET /api/tasks` | Interventions à faire et en cours, ou toutes celles d'un mois (`?month=2026-12`), d'une parcelle (`?parcelId=`) ou d'un troupeau (`?herdId=`) |
| `GET /api/tasks/:id` | Une intervention |
| `POST /api/tasks`, `PUT /api/tasks/:id` | Planifie une intervention, ou corrige celle qui n'est pas terminée |
| `PATCH /api/tasks/:id/labor-price` | Le gérant écrit ou corrige le prix de la main-d'œuvre |
| `POST /api/tasks/:id/start`, `/complete` et `/cancel` | La commence, la termine ou l'annule |
| `POST /api/tasks/:id/reopen` | Rouvre une intervention annulée. Seul le gérant rouvre une intervention terminée |
| `DELETE /api/tasks/:id` | Le gérant supprime une erreur de saisie, tant que rien n'est sorti du stock |

- **Lieu** : une parcelle ou un troupeau. Les travaux proposés en dépendent (`api/src/tasks/task-rules.ts`). Un aliment est donné à un troupeau qui a des animaux ce jour-là.
- **Validation** : les quantités réelles remplacent celles prévues. L'intervention, le stock et le journal changent dans une seule transaction : s'il manque un seul article, rien n'est enregistré (409 `NOT_ENOUGH_STOCK`). Les lignes sont verrouillées, donc une intervention ne se termine pas deux fois.
- **Réouverture** : les intrants reviennent en stock au prix où ils étaient sortis, avec le motif `RETURN`.
- **Main-d'œuvre** : un nombre d'heures ou de journées, et un prix par unité. Le technicien note la quantité, le gérant écrit le prix, même une fois l'intervention terminée. Ce que corrige un technicien garde le prix déjà écrit, sauf s'il change l'unité : le prix d'une journée n'est pas celui d'une heure. La rentabilité signale les interventions sans prix.
- **Coûts** : aucun prix n'est envoyé à un technicien, ni pour les intrants, ni pour la main-d'œuvre.
- **Traitement phytosanitaire** : il demande un produit de cette catégorie et son délai avant récolte (DAR), écrit sur l'étiquette. Une récolte ne peut pas être terminée avant la fin du délai (409 `DAR_ACTIVE`), voir [Récoltes](#récoltes).
- **Soins vétérinaires** : ils demandent les délais d'attente et, pour un traitement, une dose et une durée. Voir [Santé animale](#santé-animale).

## Récoltes

| Route | Effet |
| --- | --- |
| `GET /api/harvests` et `GET /api/harvests/:id` | Lots de l'exploitation, ou d'une parcelle (`?parcelId=`), puis l'un d'eux |
| `POST /api/parcels/:id/harvests` | Déclare un lot : date, quantité en kg, qualité A, B ou C, prix |
| `PUT /api/harvests/:id` | Corrige un lot |
| `DELETE /api/harvests/:id` | Le gérant supprime une erreur de saisie |

- **Délai avant récolte (DAR)** : la règle est dans `api/src/parcels/dar.ts`, commune aux lots, aux interventions et à la météo. Un traitement fait le 20 avec un délai de 7 jours interdit la récolte du 20 au 26, et la permet dès le 27. Entre ces dates, déclarer un lot ou y déplacer un lot répond 409 `DAR_ACTIVE`. Seul un traitement terminé compte. La parcelle est verrouillée pendant le contrôle : un traitement ne peut pas s'enregistrer en même temps.
- **Traitement enregistré en retard** : il a eu lieu, donc il n'est pas refusé. Les lots récoltés pendant son délai sont alors signalés (`brokenDar`). Ce signalement est recalculé à chaque lecture, jamais enregistré.
- **Culture** : celle qui occupait la parcelle le jour de la récolte. Sans culture ce jour-là, le lot est refusé (409 `NO_CROP_ON_DAY`).
- **Code** : unique et tiré au hasard, par exemple `ARDI-7K4M-9QXT`, sans caractères qui se ressemblent. Il ouvre la fiche publique du lot.
- **Prix** : réservés au gérant. Un technicien déclare et corrige les lots, sans voir ni saisir de prix.

### Lots d'œufs et de lait

| Route | Effet |
| --- | --- |
| `GET /api/animal-lots` et `GET /api/animal-lots/:id` | Lots de l'exploitation, ou d'un troupeau (`?herdId=`), puis l'un d'eux |
| `POST /api/herds/:id/lots` | Déclare un lot : premier et dernier jour, quantité, qualité, prix de l'œuf ou du litre |
| `PUT /api/animal-lots/:id` | Corrige un lot |
| `DELETE /api/animal-lots/:id` | Le gérant supprime une erreur de saisie |

- **Jours** : un mois au plus par lot, et le troupeau doit avoir des animaux le premier et le dernier jour.
- **Délai d'attente** (`api/src/harvests/lot-withdrawal.ts`) : dans une bande, un seul jour sous délai refuse le lot (409 `WITHDRAWAL_ACTIVE`), car personne ne distingue les œufs d'une poule soignée. Dans un troupeau suivi animal par animal, le lait des autres reste vendable, à hauteur de ce qui est noté pour eux (409 `MILK_WITHHELD` au-delà).
- **Soin enregistré en retard** : comme pour les récoltes, le lot est signalé (`brokenWithdrawal`) et son prix peut encore être écrit.
- **Prix** : réservés au gérant, avec trois décimales pour un œuf.

### QR code et fiche publique

| Route | Effet |
| --- | --- |
| `GET /api/public/lots/:code` | Fiche publique d'un lot, **sans connexion** |

- **Page** : `/lot/ARDI-7K4M-9QXT` sur le site, ouverte par le QR code. Elle n'est pas proposée aux moteurs de recherche.
- **Ce qu'elle montre** : le produit, la région, la date, la qualité, le code, le respect du DAR et les travaux regroupés par type avec leurs dates. Le nom de l'exploitation apparaît seulement pour une coopérative, car celui d'une exploitation individuelle est souvent celui d'une personne.
- **Œufs et lait** : la même adresse montre l'espèce, les jours, le respect du délai d'attente et les soins, visites et distributions d'aliment de l'année.
- **Ce qu'elle ne montre jamais** : prix, quantité, personnes, nom et position de la parcelle, nom du troupeau, maladies, titres et notes des interventions, produits utilisés. La réponse a son propre DTO (`api/src/harvests/public-lot.dto.ts`), et un test échoue si un champ s'y ajoute.
- **DAR** : recalculé à chaque lecture. Si un traitement est enregistré après le lot, la fiche passe à « DAR non respecté ».
- **QR code** : dessiné par le site à partir du code du lot et de `SITE_URL`, sans service extérieur. Il se télécharge en image, ou s'imprime en une grande étiquette ou en 12 étiquettes sur une feuille A4.
- **`SITE_URL`** : une étiquette imprimée ne se corrige plus. Réglez l'adresse définitive du site avant d'imprimer de vraies étiquettes.

Pour scanner avec un téléphone pendant le développement, le téléphone et l'ordinateur étant sur le même Wi-Fi :

1. Trouvez l'adresse IPv4 de l'ordinateur avec `ipconfig`, par exemple `192.168.1.20`.
2. Dans `.env`, mettez `SITE_URL=http://192.168.1.20:3000` et `WEB_HOST=0.0.0.0`.
3. Lancez `docker compose up -d`. Si Windows demande une autorisation, acceptez pour les réseaux privés.
4. Ouvrez le QR code d'un lot sur l'ordinateur, puis scannez-le.

Remettez `WEB_HOST=127.0.0.1` ensuite : sinon, le site reste ouvert à tout le Wi-Fi.

## Rentabilité

| Route | Effet |
| --- | --- |
| `GET /api/analytics/profitability` | Coûts, recettes et marge des cultures et des troupeaux sur la campagne en cours, ou une autre avec `?season=2025-2026`. **Réservé au gérant** |

- **Marge nette** = recettes − (intrants + main-d'œuvre), par parcelle, par culture et pour toutes les cultures. Rien n'est enregistré : tout est recalculé à chaque lecture, donc un prix corrigé compte tout de suite. Les règles sont dans `api/src/analytics/profitability.ts`.
- **Coûts** : ceux des interventions terminées, au prix de sortie du stock.
- **Recettes** : les lots au prix de vente, ou au prix estimé avant la vente. Un lot sans prix manque aux recettes, et le site le signale.
- **Ce que la ferme garde pour elle** : la valeur d'une récolte mise en stock est une recette de la culture, et le troupeau la paie quand l'aliment est distribué. Celle du fumier est une recette du troupeau, et la parcelle la paie quand il est épandu. Le total ne compte donc rien deux fois.
- **Campagne** : de septembre à août. Une culture annuelle compte en entier dans la campagne de sa dernière récolte, pour ne pas séparer ses coûts de ses recettes. Sans récolte, elle reste dans la campagne en cours, puis dans celle où elle se termine. Un verger et la luzerne comptent chaque dépense et chaque récolte à sa date.
- **Coût de revient au kilo** : pour l'ensemble des cultures, il laisse de côté celles qui n'ont encore rien donné.
- **Troupeaux** (`api/src/analytics/herd-profitability.ts`) : marge = animaux vendus ou abattus et lots d'œufs et de lait − (animaux achetés + aliments + soins et autres produits + main-d'œuvre). Chaque montant compte à sa date. Un achat, une vente ou un lot sans prix est signalé.
- **Coût du litre, de l'œuf et du kilo** : les coûts de la campagne divisés par les litres notés, les œufs non cassés, ou le poids vif des animaux vendus et abattus à leur dernière pesée. Pour les volailles de chair, celles encore présentes comptent aussi. L'achat des animaux n'entre pas dans le coût du litre, car une vache donne du lait pendant des années. Il entre dans celui de l'œuf, et dans celui du kilo seulement pour un troupeau sans naissance, donc à l'engrais : les reproducteurs achetés restent. Sans pesée, le coût du kilo reste vide.
- **Méthode** : comme celle de l'[Institut de l'élevage](https://idele.fr/fileadmin/medias/Documents/Note_methodologique_indicateurs_BV_AB.pdf), les achats d'animaux diminuent la marge sans être une charge de production. Ardi fait une exception pour les poules et l'engraissement. Il ne compte pas la variation du cheptel : un troupeau qui s'agrandit montre donc une marge plus basse l'année des achats.
- **Dépenses non comptées** : les pertes de stock et les sorties sans intervention sont affichées à part, car elles ne concernent ni une culture ni un troupeau.

## Météo

| Route | Effet |
| --- | --- |
| `GET /api/weather` | Prévisions sur sept jours, alertes et conseils pour chaque parcelle et chaque bâtiment |

- **Prévisions** : [Open-Meteo](https://open-meteo.com), aux coordonnées de chaque parcelle, arrondies au centième de degré (environ 1 km). Les lieux voisins partagent une prévision. Rien d'autre n'est envoyé.
- **En mémoire pendant une heure** : si Open-Meteo ne répond plus, la dernière prévision sert encore 12 heures. Ensuite, l'API répond 503 (`WEATHER_UNAVAILABLE`), et le reste du site fonctionne sans météo.
- **Alertes** (`api/src/weather/weather-rules.ts`) : recalculées à chaque lecture, jamais enregistrées. Les jours qui se suivent forment une seule alerte. Une parcelle sans culture en place n'en a pas.

| Alerte | Seuil |
| --- | --- |
| Pluie | 5 mm dans la journée (20 mm en bour), avec au moins 50 % de probabilité |
| Forte chaleur | 38 °C pour une culture ou un bâtiment, 35 °C pour des volailles |
| Gel | 2 °C au-dessus de la température qui abîme la culture à son stade |
| Vent violent | Rafales de 60 km/h |

- **Stade de la culture** (`api/src/weather/crop-stages.ts`) : estimé d'après la date de semis, ou le mois pour un verger. Durées tirées du [bulletin 56 de la FAO](https://www.fao.org/4/x0490e/x0490e0b.htm), températures de gel de son [guide sur le gel](https://www.fao.org/4/y7223e/y7223e0a.htm), complétées par des choix d'Ardi. **Ce sont des repères, à faire valider par un agronome et un vétérinaire.**
- **Récolter avant la pluie** : conseillé pour une culture mûre, sauf si le délai avant récolte d'un traitement court encore jusqu'à la pluie.
- **Interventions gênées** : une irrigation ou un traitement prévu au mauvais moment est cité dans l'alerte, et sa fiche conseille de le déplacer.
- **Usage commercial** : le serveur gratuit est [réservé à un usage non commercial](https://open-meteo.com/en/terms). Avec un abonnement, mettez `OPEN_METEO_URL=https://customer-api.open-meteo.com` et `OPEN_METEO_API_KEY=...` dans `.env`. La mention d'Open-Meteo est obligatoire : ne la retirez pas.

## Langues

Les textes sont dans `web/src/messages/`. Le MVP est en français. L'arabe est prêt côté technique (sens de lecture, logo, police) : il reste à traduire `ar.json`, et un texte manquant s'affiche en français. Pour l'essayer, créez un cookie `locale` de valeur `ar`.

## Diagrammes

Les diagrammes sont au format **draw.io**, un fichier par diagramme, à ouvrir sur [app.diagrams.net](https://app.diagrams.net) :

| Diagramme | Contenu |
| --- | --- |
| [Classes](docs/diagrams/ardi-diagramme-de-classe.drawio) | `User`, `RefreshToken`, `AccountToken`, `Farm`, `Invitation`, `Parcel`, `Crop`, `CropRotation`, `SoilAnalysis`, `CropIssue`, `Task`, `TaskInput`, `WeatherAlert` (calculée, sans table), `InputItem`, `StockMovement`, `HarvestLot`, `AnimalLot`, `Building`, `Herd`, `Animal`, `AnimalPhoto`, `HerdMovement`, `Grazing`, `TaskAnimal`, `AnimalDisease`, `RationLine`, `Breeding`, `Production`, `Weighing` et les énumérations |
| [Cas d'utilisation](docs/diagrams/ardi-diagramme-de-cas-d-utilisation.drawio) | `Gérant`, `Technicien`, `Membre de l'exploitation`, `Administrateur Plateforme`, `Visiteur / Acheteur`, `API Open-Meteo` |
| [Séquence](docs/diagrams/ardi-diagramme-de-sequence.drawio) | 2 pages : validation d'une tâche avec décrémentation atomique du stock (`prisma.$transaction`), puis déclaration d'une récolte avec contrôle DAR |
| [Gantt](docs/diagrams/ardi-diagramme-de-gantt.drawio) | Planning du MVP sur 12 semaines (6 sprints) |

## Branches

- `dev` : branche de travail, qui réunit les fonctionnalités validées.
- `prod` : la version livrée. Elle avance jusqu'à `dev` à chaque livraison.
- `main` : pas encore mise à jour, elle ne contient que les premiers diagrammes.
- Une branche par fonctionnalité (par exemple `feature/prisma-schema`), créée depuis `dev`, fusionnée dans `dev` après validation, puis supprimée.
- Le numéro de version est écrit dans `api/package.json`, `web/package.json` et `api/src/common/docs/swagger.ts`.

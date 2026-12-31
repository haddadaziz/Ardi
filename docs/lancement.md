# Avant l'ouverture au public

Ce qui n'est pas nécessaire pour développer et présenter le projet, mais qui doit être réglé avant d'accueillir de vrais utilisateurs.

## Bloquant

| Quoi | Pourquoi | Quand |
| --- | --- | --- |
| Service d'envoi d'e-mails, avec un domaine vérifié (SPF, DKIM, DMARC) | La confirmation d'adresse, le mot de passe oublié et les invitations en dépendent. Sans domaine vérifié, les messages finissent dans les indésirables | Au déploiement : régler `SMTP_URL` et `MAIL_FROM`, puis essayer avec une vraie adresse |
| Limiter les inscriptions, les demandes de lien et les renouvellements de session | La connexion est limitée, et un compte reçoit un lien par minute au plus. Un robot peut encore créer des comptes en masse, et donc faire partir des e-mails. L'API ne voit que l'adresse du site : le site doit d'abord lui transmettre celle du visiteur | Au déploiement, car cela dépend de l'hébergeur |
| HTTPS | Les mots de passe circulent en clair sans lui. L'hébergeur doit transmettre l'en-tête `X-Forwarded-Proto: https`, sinon les cookies ne sont pas marqués `Secure` | Au déploiement |
| Configuration Docker de production | `docker-compose.yml` sert au développement : il contient Adminer, Mailpit, Swagger, la ferme de démonstration et un mot de passe de base connu | Au déploiement |
| Régler `SITE_URL` sur l'adresse définitive du site | Elle est écrite dans les QR codes : une étiquette déjà imprimée ne se corrige plus. Si l'adresse change un jour, l'ancienne doit rediriger vers la nouvelle | Au déploiement, avant d'imprimer la première étiquette |
| Sauvegarde automatique de la base, avec un essai de restauration | Une panne ou une erreur effacerait les données de toutes les exploitations | Au déploiement |
| Données personnelles (loi 09-08, CNDP) | Ardi enregistre des noms et des e-mails : formalités auprès de la CNDP, page de confidentialité, suppression d'un compte. Un hébergement hors du Maroc est un transfert à déclarer aussi. À confirmer auprès de la CNDP | Avant le premier vrai utilisateur |
| Repères agronomiques et vétérinaires validés par un spécialiste | Doses, seuils et durées viennent de sources publiques, [listées pour l'élevage](valeurs-elevage.md). Une erreur peut coûter une récolte ou un animal | Avant le premier vrai utilisateur |
| Premier compte administrateur | Personne ne peut s'inscrire comme administrateur | Au déploiement, avec la commande du [README](../README.md#supervision), une fois les e-mails réglés |

## Important

| Quoi | Pourquoi | Quand |
| --- | --- | --- |
| Politique de contenu complète (CSP) | Elle limite les adresses que le site peut charger, et les dégâts d'un script injecté. La version actuelle ne bloque que le strict minimum | Au déploiement : les adresses à autoriser sont dans le [README](../README.md#services-extérieurs) |
| Clé Esri propre à la production, avec un suivi de sa consommation | La clé est visible dans le navigateur, et sa limite à l'adresse du site n'est pas sûre : la recherche de lieux refuse un autre site, mais les images satellite ont été servies à un autre site lors de notre essai. Esri a un [bug ouvert](https://support.esri.com/en-us/bug/when-configured-to-use-a-referrer-to-limit-access-the-a-bug-000155952) à ce sujet. Une clé copiée peut donc épuiser le quota gratuit, ou être facturée si le paiement à l'usage est activé. Une clé dure un an au plus | Au déploiement : créer une clé limitée au vrai domaine et aux seuls services utilisés, surveiller sa consommation chez Esri et noter sa date d'expiration |
| Alerte en cas de panne ou d'erreur | Sinon, ce sont les utilisateurs qui préviennent | Au déploiement : surveiller `/api/health` et les réponses 500 des journaux |
| Tests du parcours complet dans un navigateur | Les tests automatiques couvrent l'API et ses règles, pas les écrans : le parcours de démonstration est vérifié à la main | Après la première version |
| Offre météo Open-Meteo | L'offre gratuite est réservée à un usage non commercial (10 000 appels par jour) : un abonnement payant à Ardi obligerait à changer d'offre. Le code est prêt : il suffit de régler `OPEN_METEO_URL` et `OPEN_METEO_API_KEY`. La limite gratuite semble comptée par adresse IP : sur un hébergement partagé, elle peut être déjà épuisée par d'autres (réponse 429 vue lors de nos essais) | Avant de faire payer Ardi |
| Compteur de tentatives partagé | Il est en mémoire : deux copies de l'API ne partageraient pas la limite | Seulement s'il faut plusieurs copies de l'API |

## Alléger l'image Docker de l'API

À faire au déploiement. Les paquets de production pèsent 446 Mo, dont plus de la moitié ne sert pas : npm garde l'outil en ligne de commande de Prisma et TypeScript, car `@prisma/client` les déclare comme dépendances facultatives.

Correction, dans `api/Dockerfile`, juste après `RUN npm ci --omit=dev --no-audit --no-fund` :

```dockerfile
RUN cd node_modules && rm -rf prisma typescript effect mysql2 react-dom elkjs @visx @electric-sql \
  && cd @prisma && rm -rf studio-core engines engines-version dev query-plan-executor fetch-engine streams-local config get-platform
```

Essai du 31 décembre 2026, hors Docker, avec Prisma 7.10.1 : 207 Mo, l'API démarre, lit la base et crée un compte. Pas encore essayé dans l'image elle-même. À revérifier après une mise à jour de Prisma. Ne pas utiliser `--omit=optional`, qui peut retirer le module de hachage des mots de passe.

## Réglages de GitHub, à faire par le propriétaire du dépôt

- Vérifier que GitHub Actions s'exécute : au 31 décembre 2026, les vérifications ne démarrent pas. D'ici là, lancer les commandes du [README](../README.md#vérifier-le-code) avant chaque fusion.
- Protéger `dev`, `main` et `prod` : refuser une fusion si les vérifications échouent.
- Activer les alertes Dependabot, **sans** les mises à jour automatiques : elles créeraient des branches et ajouteraient un contributeur au dépôt.
- La détection de clés secrètes dans le code est déjà active.

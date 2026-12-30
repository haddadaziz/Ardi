# Avant l'ouverture au public

Ce qui n'est pas nécessaire pour développer et présenter le projet, mais qui doit être réglé avant d'accueillir de vrais utilisateurs.

## Bloquant

| Quoi | Pourquoi | Quand |
| --- | --- | --- |
| Vérifier l'adresse e-mail à l'inscription | Une personne qui connaît une adresse invitée peut créer le compte à la place de son propriétaire et entrer dans l'exploitation | Après les fonctionnalités, avec un service d'envoi d'e-mails |
| « Mot de passe oublié » | Sans lui, un compte dont le mot de passe est perdu est inutilisable | En même temps : même service d'e-mails |
| Limiter les inscriptions et les renouvellements de session | Seule la connexion est limitée. Un robot peut créer des comptes en masse. L'API ne voit que l'adresse du site : le site doit d'abord lui transmettre celle du visiteur | Au déploiement, car cela dépend de l'hébergeur |
| HTTPS | Les mots de passe circulent en clair sans lui. L'hébergeur doit transmettre l'en-tête `X-Forwarded-Proto: https`, sinon les cookies ne sont pas marqués `Secure` | Au déploiement |
| Configuration Docker de production | `docker-compose.yml` sert au développement : il contient Adminer, Swagger, la ferme de démonstration et un mot de passe de base connu | Au déploiement |
| Régler `SITE_URL` sur l'adresse définitive du site | Elle est écrite dans les QR codes : une étiquette déjà imprimée ne se corrige plus. Si l'adresse change un jour, l'ancienne doit rediriger vers la nouvelle | Au déploiement, avant d'imprimer la première étiquette |
| Sauvegarde automatique de la base, avec un essai de restauration | Une panne ou une erreur effacerait les données de toutes les exploitations | Au déploiement |
| Données personnelles (loi 09-08, CNDP) | Ardi enregistre des noms et des e-mails : formalités auprès de la CNDP, page de confidentialité, suppression d'un compte. Un hébergement hors du Maroc est un transfert à déclarer aussi. À confirmer auprès de la CNDP | Avant le premier vrai utilisateur |
| Premier compte administrateur | Personne ne peut s'inscrire comme administrateur | Avec la supervision des exploitations, dont il a besoin pour servir. Les données de démonstration (ARDI-54) n'en créent pas |

## Important

| Quoi | Pourquoi | Quand |
| --- | --- | --- |
| Retirer un technicien, quitter une équipe, faire expirer une invitation | Un ancien technicien garde l'accès aux données de l'exploitation | Avant le lancement |
| Politique de contenu complète (CSP) | Elle limite les adresses que le site peut charger, et les dégâts d'un script injecté. La version actuelle ne bloque que le strict minimum | Quand la carte et ses fournisseurs d'images sont choisis |
| Clé Esri propre à la production, avec un suivi de sa consommation | La clé est visible dans le navigateur, et sa limite à l'adresse du site n'est pas sûre : la recherche de lieux refuse un autre site, mais les images satellite ont été servies à un autre site lors de notre essai. Esri a un [bug ouvert](https://support.esri.com/en-us/bug/when-configured-to-use-a-referrer-to-limit-access-the-a-bug-000155952) à ce sujet. Une clé copiée peut donc épuiser le quota gratuit, ou être facturée si le paiement à l'usage est activé. Une clé dure un an au plus | Au déploiement : créer une clé limitée au vrai domaine et aux seuls services utilisés, surveiller sa consommation chez Esri et noter sa date d'expiration |
| Alerte en cas de panne ou d'erreur | Sinon, ce sont les utilisateurs qui préviennent | Au déploiement : surveiller `/api/health` et les réponses 500 des journaux |
| Tests du parcours complet dans un navigateur | Ils protègent le parcours de démonstration | Avec ARDI-55 |
| Offre météo Open-Meteo | L'offre gratuite est réservée à un usage non commercial (10 000 appels par jour) : un abonnement payant à Ardi obligerait à changer d'offre. Le code est prêt : il suffit de régler `OPEN_METEO_URL` et `OPEN_METEO_API_KEY`. La limite gratuite semble comptée par adresse IP : sur un hébergement partagé, elle peut être déjà épuisée par d'autres (réponse 429 vue lors de nos essais) | Avant de faire payer Ardi |
| Compteur de tentatives partagé | Il est en mémoire : deux copies de l'API ne partageraient pas la limite | Seulement s'il faut plusieurs copies de l'API |

## Réglages de GitHub, à faire par le propriétaire du dépôt

- Protéger `dev`, `main` et `prod` : refuser une fusion si les vérifications échouent.
- Activer les alertes Dependabot, **sans** les mises à jour automatiques : elles créeraient des branches et ajouteraient un contributeur au dépôt.
- La détection de clés secrètes dans le code est déjà active.

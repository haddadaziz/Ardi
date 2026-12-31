# Valeurs d'élevage : sources et limites

Valeurs vérifiées le 31 décembre 2026. Cette recherche **ne remplace pas l'avis d'un vétérinaire**.

## Durée de gestation

Fichier : `api/src/livestock/gestation.ts`.

| Espèce | Ardi | Ce que disent les sources |
| --- | --- | --- |
| Vache | 283 jours | [Merck](https://www.msdvetmanual.com/multimedia/table/approximate-gestation-periods) : 9 mois. [USDA](https://aipl.arsusda.gov/publish/jds/2009/abs92_2259.htm) : Holstein 279, Brown Swiss 287. [Swissgenetics](https://die-fruchtbare-kuh.ch/fileadmin/user_upload/customers/swissgenetics/Dokumente/Beratungsartikel/2024/Toro_05-24_Beratung_F.pdf) : Holstein 282, Limousin 290 |
| Chamelle | 377 jours (385 avant) | [Algérie](https://orbi.uliege.be/bitstream/2268/326900/1/1-s2.0-S1871141325000095-main.pdf) : 377 ± 9, de 368 à 387. Le même article cite 375 (Sghiri et Driancourt, dont l'[étude](https://acnpsearch.tweb-dev.unibo.it/singlejournalindex/62078355) porte sur le sud du Maroc), 377 et 390. [Arabie saoudite](https://link.springer.com/doi/10.1007/s11250-010-9529-y) : 377,5. [Dubaï](https://papers.sze.hu/research-portal/publications/10.1556/004.2021.00033) : 384. Merck : 365 à 400 |
| Brebis, chèvre | 150 jours | Merck : 150. [L'élevage ovin au Maroc](https://www.agrimaroc.org/books/chapitre_4-reproduction_des_ovins.pdf) : 140 à 154 pour la brebis |

**Incertain** : la race de la vache change la date de quelques jours, et Ardi n'en tient pas compte. Aucune mesure propre aux races marocaines de vaches et de chèvres n'a été trouvée.

## Mortalité anormale

Fichier : `api/src/animal-health/mortality.ts`. Il faut au moins 2 morts en 7 jours, et dépasser le seuil de l'espèce.

| Espèce | Ardi | Ce que disent les sources |
| --- | --- | --- |
| Volailles | 3 % | [Décision 2005/734/CE, annexe II](https://legislation.gov.uk/eudn/2005/734/2013-11-05/data.pdf) : plus de 3 % en une semaine. Cette annexe a été [abrogée en 2017](https://legislation.gov.uk/eudn/2005/734/annex/II?view=plain), et la [décision 2018/1136](https://faolex.fao.org/docs/pdf/eur178843.pdf) demande de surveiller la mortalité sans donner de chiffre. La [France](https://www.beuzeville.fr/wp-content/uploads/2024/11/AM-du-25-09-2023-modifié.pdf) retient le triple de la mortalité quotidienne normale |
| Autres animaux | 1 % (3 % avant) | **Choix d'Ardi.** La [mortalité de référence française](https://www.gds64.fr/wp-content/uploads/2025/01/FCO_20250122_fiche_parametres-solde-FCO_V5.pdf) est d'environ 1,7 % en cinq mois pour les vaches et les brebis adultes : 3 % en une semaine alertait trop tard. À l'export, l'[Australie](https://www.agriculture.gov.au/sites/default/files/documents/ASEL-version-3.3.docx) fait enquêter dès 0,1 % des bovins ou 0,25 % des autres animaux en un jour, avec au moins 3 morts |

**Incertain** : aucun seuil marocain n'a été trouvé. Les jeunes meurent plus que les adultes : l'alerte peut apparaître pendant l'agnelage. Une seule mort ne déclenche rien, mais peut justifier d'appeler le vétérinaire.

## Vaccins proposés

Fichier : `web/src/messages/fr.json`, clé `TaskForm.vaccines`. Ce sont des suggestions de titre, pas un calendrier de vaccination : un autre nom reste accepté.

| Espèce | Proposés | Ce que disent les sources |
| --- | --- | --- |
| Vache | Fièvre aphteuse, dermatose nodulaire, entérotoxémie, rage | Campagnes de l'ONSSA contre la [fièvre aphteuse](https://ecoactu.ma/onssa-campagne-nationale-de-vaccination-du-cheptel/), et contre la [dermatose](https://ecoactu.ma/onssa-le-ca-dresse-le-bilan-2024/) en zone frontalière. [Liste de l'ONSSA](https://www.onssa.gov.ma/wp-content/uploads/2024/03/Liste-positive-des-Medicaments-Veterinaires-18-Mars-2024.pdf) pour les clostridies et la rage |
| Chamelle | Variole cameline, ecthyma contagieux | Vaccins de l'index marocain Medvet : [variole](https://medvet.ma/medicaments/rcps/215), [variole et ecthyma](https://medvet.ma/medicaments/rcps/216). Entérotoxémie et rage sont retirées : aucun vaccin pour camelins trouvé dans la partie lue de la liste de l'ONSSA |
| Brebis | Peste des petits ruminants, clavelée, entérotoxémie, fièvre catarrhale ovine | [Campagnes de l'ONSSA](https://ecoactu.ma/onssa-campagne-nationale-de-vaccination-du-cheptel/) pour les deux premières, sa liste pour les autres |
| Chèvre | Les mêmes que la brebis | La clavelée et la fièvre catarrhale sont ajoutées : la liste de l'ONSSA a des vaccins pour ovins et caprins |
| Volailles | Newcastle, Gumboro, bronchite infectieuse, Marek, variole aviaire, influenza aviaire H9N2 | Newcastle est [obligatoire](https://www.onssa.gov.ma/wp-content/uploads/2021/11/ARR.3308-17.FR.pdf). Les autres sont dans la liste de l'ONSSA. « H9N2 » est précisé : contre la forme hautement pathogène, c'est [l'ONSSA qui décide](https://faolex.fao.org/docs/pdf/Mor181830.pdf) de vacciner |

**Incertain** : la liste de l'ONSSA date de mars 2024 et n'a pas pu être lue en entier. Le vétérinaire choisit les vaccins selon la région et l'âge.

## Délais d'attente

Ardi n'en propose aucun, et c'est voulu : ils dépendent du produit, et sont écrits sur la notice ou l'ordonnance. Ceux de la ferme de démonstration sont des exemples.

## Autres valeurs

| Valeur | Ardi | Ce que disent les sources |
| --- | --- | --- |
| Loi avicole | Plus de 500 volailles par bande | [Loi 49-99](https://faolex.fao.org/docs/pdf/mor125297.pdf), articles 1, 3 et 7 : autorisation, registre et vétérinaire désigné |
| Chaleur, volailles | 35 °C, grave à 38 °C | [Ontario](https://ontario.ca/page/heat-stress-commercial-layers) : la ponte peut baisser au-delà de 32 à 35 °C. [Minnesota](https://extension.umn.edu/poultry-care-and-management/preventing-heat-stress-poultry) : danger mortel vers 38 °C |
| Chaleur, autres animaux | 38 °C, grave à 42 °C | 38 °C vient du cahier des charges, 42 °C est un choix d'Ardi. **C'est tard pour des vaches laitières**, qui souffrent [bien avant](https://ohioline.osu.edu/factsheet/AEX-151), dès 25 °C environ |

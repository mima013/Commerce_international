# Cuivre et cobalt · Prévisions en chaîne

La carte animée du dossier suit un conteneur et sept modèles supervisés. Chaque modèle s’exécute au début de son étape et transmet sa sortie numérique au suivant. La chaîne estime le métal contenu, la valeur facturée et cinq dates. L’entraînement utilise les 48 expéditions **simulées** fournies, avec une ligne par expédition dans chacun des sept axes.

## Essayer depuis le site

Ouvrir la [carte prédictive](../carte.html#trajet) depuis l’explorateur. La page embarque les sept modèles et fonctionne aussi sur disque. Choisir **Point de départ**, puis **Trajet** au-dessus de la carte. Pour comparer deux routes vers Abidjan, conserver le même lot et alterner entre **Via Durban** et **Via Dar es Salaam**. Cliquer sur **Lancer le parcours** pour la lecture automatique ou sur **Étape suivante** pour calculer un seul axe. La pause conserve la position du conteneur et le résultat du modèle en cours. Modifier le lot ramène la chaîne au départ.

La fiche indique l’entrée reçue, la prévision et le prochain modèle. Le **Journal des prévisions** conserve les résultats du lot en cours. Le menu **Vitesse de lecture** agit pendant le déplacement, dans les deux vues et sur les parcours documentaires. Les petites étapes, dont l’entrée par le canal de Vridi, disposent de leur propre temps de lecture. L’enveloppe représente les échanges du contrat et du paiement. Avec l’option de mouvement réduit du navigateur, la carte présente les positions d’étape sans déplacement continu. Le volet **Évaluation des modèles** donne les erreurs sur les lots de test.

### Lire les itinéraires

Les départs proposés sont **Lubumbashi**, **Likasi** et **Kolwezi**, en RDC. Le changement déplace le conteneur et reconstruit les tronçons depuis la ville choisie. Les temps d’approche propres à chaque origine ne figurent pas dans les données d’entraînement. Sur les deux corridors prédictifs, le lot sort de RDC à Kasumbalesa et entre en Zambie. La couleur et le nom du port permettent de suivre chaque itinéraire jusqu’au chargement du navire. Les deux parcours maritimes rejoignent Abidjan, en Côte d’Ivoire, en contournant le sud du continent. Toucher un pays ou le choisir dans **Identifier un pays** surligne ses frontières. Le menu **Cadrer sur…** permet d’agrandir le départ, la frontière ou un port.

| Port de chargement | Pays du trajet terrestre illustré | Utilisation dans le projet |
|---|---|---|
| Durban | RDC → Zambie → Zimbabwe → Afrique du Sud | Prévisions sur les sept axes |
| Dar es Salaam | RDC → Zambie → Tanzanie | Prévisions sur les sept axes |
| Lobito | RDC → Angola | Arrêt au port ou poursuite par l’Atlantique jusqu’à Abidjan |
| Beira | RDC → Zambie → Zimbabwe → Mozambique | Arrêt au port ou poursuite par le canal du Mozambique et le sud de l’Afrique jusqu’à Abidjan |

Dans le [détail du trajet](../carte.html#details-trajet), les flèches passent d’un tronçon au suivant. Sélectionner une ville, un poste-frontière ou un port cadre la carte sur ce lieu. **Suivre le conteneur** rattache le cadrage à la lecture des sept modèles. Dans la vue d’ensemble, agrandir la carte fait apparaître les noms des villes intermédiaires du corridor sélectionné.

Les tronçons routiers prédictifs suivent des itinéraires calculés avec OSRM sur le réseau OpenStreetMap. Les éventuelles distances en kilomètres se rapportent au tracé routier retenu. Les prévisions utilisent les données des expéditions simulées. Les liaisons maritimes sont indicatives. Au niveau d’un repère terrestre, **Voir les rues** ouvre à la demande le plan OpenStreetMap du quartier. Cette vue des rues nécessite Internet. Le fond régional, les villes, les tracés et la simulation sont embarqués dans la page. [Données et attribution OpenStreetMap](https://www.openstreetmap.org/copyright) · [Moteur de routage OSRM](https://project-osrm.org/)

Pour explorer le début du voyage, ouvrir le premier tronçon et sélectionner **Kashamata**, puis **Baya**, sur la RN1 avant Kasumbalesa. À l’autre extrémité, le dernier tronçon illustre l’approche du port d’Abidjan par le canal de Vridi. Le menu **Trajet** donne également accès aux carnets de Lobito et de Beira, avec lecture, pause et sélection du tronçon. Celui de Beira suit la route jusqu’au Mozambique. Celui de Lobito distingue l’approche routière jusqu’à Kolwezi de la liaison ferroviaire vers l’Angola.

Fond et documentation des corridors : [Natural Earth](https://www.naturalearthdata.com/), [corridor Nord–Sud, SADC](https://www.sadc.int/latest-news/sadc-ministers-infrastructure-reaffirm-strategic-transportation-infrastructure), [corridor de Dar es Salaam, SSATP, p. 195](https://ppp.worldbank.org/sites/default/files/2024-08/Africa_SSATP-Legal%20Review._ENpdf.pdf#page=211), [corridor de Lobito, Lobito Atlantic Railway](https://www.lobitoatlantic.com/), [corridor de Beira, SSATP](https://documents1.worldbank.org/curated/en/099062624065590055/pdf/P1747631502efe01918fc51d71b34b63f01.pdf#page=19).

Pour poursuivre depuis l’un de ces deux ports, cliquer sur **Continuer vers Abidjan** dans son carnet. La lecture reprend au port et garde la vitesse choisie. Pour inclure la traversée dès le départ en RDC, choisir **Via Lobito → Abidjan** ou **Via Beira → Abidjan** dans le menu **Trajet**. On peut également ouvrir directement [l’embarquement à Lobito](../carte.html?embarquement=Lobito#details-trajet) ou [l’embarquement à Beira](../carte.html?embarquement=Beira#details-trajet). Ces deux extensions illustrent des tracés maritimes indicatifs. Le jeu d’apprentissage des délais couvre les ports de Durban et Dar es Salaam.

## Outils de décision et de suivi

La barre d’outils de la carte donne accès à cinq usages complémentaires.

| Outil | Utilisation |
|---|---|
| [Comparer les ports](../carte.html#comparateur) | Comparer les trois dates de chargement, d’arrivée à Abidjan et de paiement, à lot et contrat identiques. Sélectionner un port lance le trajet correspondant. |
| [Simuler un incident](../carte.html#incident) | Ajouter un retard ou saisir une date constatée de A3 à A6. Les dates précédentes et la projection initiale restent consultables. La valeur corrigée devient l’entrée des modèles suivants. |
| [Registre](../carte.html#registre) | Filtrer les lots à une date de situation et surveiller leurs échéances. Les variantes et modifications d’échéance sont enregistrées dans le navigateur utilisé. |
| [Coûts par tonne](../carte.html#couts) | Comparer cinq postes des lots historiques par port ou par produit. Les USD/t correspondent à la somme des coûts divisée par la masse nette totale des lots retenus. |
| [Prévu et observé](../carte.html#ecarts) | Examiner les sept résultats d’un lot réservé au test chronologique. Pour les jalons en jours, la vue distingue l’écart cumulé et la variation de cet écart depuis le jalon précédent. |

Pour reproduire un exemple, sélectionner **Cobalt** puis comparer les deux ports. Via Dar es Salaam, l’arrivée à Abidjan est prévue le 25 octobre 2026. Un retard de trois jours à la sortie de RDC déplace cette date au 28 octobre et le paiement du 9 au 12 novembre. Les mouvements du registre et les coûts associés proviennent des expéditions simulées.

## Exécuter les modèles en Python

Depuis le dossier contenant ce README, avec Python 3.12 et un environnement virtuel activé, exécuter les commandes suivantes.

```bash
python -m pip install -r requirements.txt
python chaine.py exemples/cobalt.json
```

Le résultat JSON donne la valeur transmise à chaque axe (`entree_amont`), sa prévision, son unité et, lorsqu’il s’agit d’un jalon, sa date estimée. Le navigateur et Python utilisent les mêmes poids. La date se calcule en arrondissant le nombre de jours au jour le plus proche. La valeur transmise au modèle suivant conserve toute sa précision.

## Les sept modèles

Le jour de constitution du lot est J+0. Un jalon en J+ correspond au temps total écoulé depuis cette date. Toutes les dates A3 à A7 utilisent cette origine commune.

| Axe et table d’apprentissage | Entrées au moment de la prévision | Valeur apprise dans la table de l’axe |
|---|---|---|
| A1 · `A1_Lots` | Produit et masse nette du lot | `metal_contenu_t`, en tonnes de métal. Un rendement est ajusté pour chaque produit. |
| A2 · `A2_Contrats` | Métal prédit par A1, produit, taux de payabilité, prix de référence et prime ou décote | `valeur_facture_usd`, en USD. Le tonnage payable prévu est multiplié par le prix net, puis calibré par produit. |
| A3 · `A3_Formalites` | Valeur facturée prédite par A2, produit | `date_sortie_autorisee − date_lot`, en jours. |
| A4 · `A4_Terrestre` | Sortie RDC prédite par A3, port de chargement prévu | `arrivee_port − date_lot`. Le modèle ajoute au jalon A3 le délai de transfert estimé pour ce port. |
| A5 · `A5_Maritime` | Arrivée au port prédite par A4, même port de chargement | `arrivee_reelle − date_lot`. L’ajustement couvre l’attente au port et la traversée jusqu’à Abidjan. |
| A6 · `A6_Douane_CI` | Arrivée à Abidjan prédite par A5, produit | `date_mainlevee − date_lot`. Le modèle estime le temps supplémentaire jusqu’à la mainlevée. |
| A7 · `A7_Finance` | Mainlevée prédite par A6, port et mode de paiement convenu | `date_paiement − date_lot`. L’écart entre paiement et mainlevée peut être négatif, car le circuit bancaire peut avancer en parallèle. |

Pour A1, l’estimation intervient avant réception de la teneur certifiée. Une fois le certificat disponible, le métal contenu s’obtient directement par masse nette × (1 − humidité) × teneur sur sec. Pour A2, le contrat, la payabilité, la cotation et la prime sont supposés disponibles au jour du lot. Le port prévu et le mode de paiement convenu sont également connus à cet instant. Dans le jeu fourni, ces choix figurent dans le registre et dans la table financière. Sur le terrain, il faut conserver leur valeur telle qu’elle était connue à la date de prévision.

Le fichier JSON d’un scénario représente la payabilité entre 0 et 1. L’interface l’affiche en pourcentage. Le prix de référence et la prime s’expriment par tonne de métal payable. Le champ `masse_nette_t` correspond à la masse du produit, y compris l’humidité de l’hydroxyde. Les 48 envois couvrent 24 lots de chaque produit, 32 départs maritimes de Durban et 16 de Dar es Salaam, tous vers Abidjan.

## Exemple cobalt

Pour un lot de 20 t constitué le 1er septembre 2026, le scénario fourni retient une payabilité de 80 %, un prix de référence de 31 000 USD/t, une décote de 150 USD/t, un chargement à Dar es Salaam et un virement à échéance.

| A1 · Métal | A2 · Facture | A3 · Sortie RDC | A4 · Port de chargement | A5 · Abidjan | A6 · Mainlevée | A7 · Paiement |
|---|---:|---|---|---|---|---|
| 4,436 t | 109 333 USD | 5 sept. | 24 sept. | 25 oct. | 29 oct. | 9 nov. |

## Réentraîner

Les huit CSV inclus sont ceux du registre et des sept axes de l’archive fournie. Le script accepte également le ZIP d’origine directement et le classeur Excel fourni, dont les en-têtes commencent à la quatrième ligne. Choisir une seule des trois commandes.

```bash
python entrainer.py --donnees donnees
python entrainer.py --donnees "../Cuivre_cobalt_7_axes_CSV(1).zip"
python entrainer.py --donnees "../Cuivre_cobalt_7_axes(1).xlsx"
```

Le script régénère `carte.html` à la racine du site et les paramètres sous `previsions/modeles/`. L’option `--sortie` permet de choisir un autre dossier racine. Les CSV conservent les dates de sortie et de paiement observées dans la simulation. Le classeur du dépôt portant le suffixe `_with_predictions.xlsx` contient des colonnes de prédiction à ces deux emplacements. Pour l’entraînement, utiliser les CSV inclus ou le classeur d’origine décrit ci-dessus.

Le script vérifie l’unicité de `id_expedition`, la correspondance exacte des sept tables et la cohérence des produits, ports et dates. Il utilise uniquement les champs nécessaires au scénario et aux étiquettes d’apprentissage. Les KPI récapitulatifs et les repères miniers publics restent en dehors de la matrice d’entrée. Chaque table d’axe fournit sa propre cible. Les identifiants servent à la jointure.

A1 et A2 sont deux régressions linéaires sans constante, ajustées séparément par produit. A3 à A7 sont des régressions ridge, avec standardisation apprise dans chaque ajustement et coefficient de régularisation fixé à 8. Les coefficients sont reconvertis dans leurs unités d’origine pour l’inférence. A4 à A6 reçoivent le jalon prédit comme origine et apprennent une durée supplémentaire, rendue positive ou nulle. A7 apprend un ajustement signé. La fonction `cascade` dans `chaine.py` exécute les modèles en série.

**Transmission pendant l’apprentissage.** Lorsqu’un dossier sert à ajuster A2 ou un axe suivant, son entrée amont est calculée par une chaîne qui a exclu son pli à tous les niveaux. Les sept plis sont stratifiés par produit. L’imbrication évite qu’un résultat constaté sur le dossier se retrouve dans sa propre prévision amont. Les deux premières régressions peuvent ainsi commencer sur de petits sous-ensembles. Il faut au moins sept lots de chaque produit dans l’historique admissible pour ce protocole.

## Erreurs sur dix expéditions réservées au test

La coupure est le **21 mai 2026**. Les sept modèles d’évaluation apprennent sur les **22 expéditions** dont les résultats étaient tous disponibles avant cette date. Les **16 envois** déjà entamés et encore ouverts à la coupure sont écartés. La chaîne prédit ensuite, du début à la fin, les **10 lots** constitués à partir de la coupure. Les sept modèles livrés sont réajustés sur les 48 dossiers après cette évaluation.

| Sortie | Erreur absolue moyenne de la chaîne | Erreur de la référence médiane |
|---|---:|---:|
| A1 · Métal contenu | 0,262 t | 1,853 t |
| A2 · Valeur facturée | 6 751 USD | 28 410 USD |
| A3 · Sortie RDC | 1,53 j | 1,55 j |
| A4 · Arrivée au port de chargement | 2,55 j | 2,70 j |
| A5 · Arrivée à Abidjan | 2,96 j | 3,20 j |
| A6 · Mainlevée | 3,25 j | 3,20 j |
| A7 · Paiement | 4,63 j | 5,40 j |

La référence est une médiane apprise sur le même historique, par produit pour A1–A3, par port pour A4–A6 et par port et mode de paiement pour A7. Une médiane globale sert de repli si un groupe est absent de l’historique. À l’axe A6, cette référence fait légèrement mieux que le modèle. Le petit test simulé mesure le comportement du prototype. Une mesure de performance opérationnelle demande des expéditions réelles et une nouvelle période de test. Les différences entre scénarios décrivent le fonctionnement des modèles et ne suffisent pas à établir un effet causal.

## Où trouver le code et les résultats

| Chemin | Usage |
|---|---|
| `donnees/`, `donnees.py` | Registre, sept CSV et chargement des données |
| `entrainer.py` | Apprentissage, test chronologique, export des coefficients et de la page |
| `chaine.py` | Définition des cibles, préparation des entrées et prédiction Python |
| `modeles/` | Sept modèles JSON numérotés A1 à A7 et manifeste de série |
| `web/` | Gabarit, styles, carte SVG, parcours animé et moteur JavaScript pas à pas |
| `../carte.html` | Page autonome, prête à intégrer |
| `validation.json` | Protocole, effectifs, erreurs et bornes observées pour chaque produit |
| `predictions_test.csv` | 70 lignes pour comparer prévision, observation et médiane, dossier par dossier |
| `exemples/`, `test_chaine.py` | Deux scénarios et tests de non-régression |

Exécuter `python test_chaine.py` pour vérifier le passage des sorties, les entrées invalides et l’indépendance des prévisions vis-à-vis des résultats des dossiers tenus à part. Si Node.js est installé, le même test compare également les sept sorties de Python et du JavaScript embarqué sur les 48 expéditions et l’exemple cobalt.

# Chaîne d'exportation cuivre & cobalt — RDC → Côte d'Ivoire

Site statique (HTML/CSS/JS, sans build ni dépendance) présentant les **sept axes** de la chaîne
d'exportation du cuivre et du cobalt, de la mine du Haut-Katanga à l'usine d'Abidjan :
production du lot, contrat et conformité, formalités d'exportation en RDC, transport terrestre
et transit, fret maritime et assurance, importation et dédouanement en Côte d'Ivoire,
livraison et clôture financière.

## Les trois pages

| Fichier | Rôle |
| --- | --- |
| `index.html` | Explorateur interactif (page d'accueil) : rail de navigation, sélecteur d'axes, onglets (déroulé, flux, acteurs, données, vigilance), compteurs animés. |
| `editorial.html` | Version éditoriale : les 7 axes détaillés, la chaîne observée (Kamoa-Kakula) et la synthèse. |
| `index-v2.html` | Ancienne adresse de l'explorateur : redirige vers l'accueil. |
| `carte.html` | [Carte détaillée des corridors](carte.html#details-trajet) au départ de Lubumbashi. Parcours par tronçon, villes, frontières et ports, accès au plan des rues, comparaison des ports, révision après incident, registre, coûts par tonne et analyse des écarts. |

Les pages sont reliées entre elles par des liens relatifs et fonctionnent sans serveur :
ouvrir `index.html` dans un navigateur suffit.

L’onglet [Exportations mondiales](carte.html#exportations) présente les pays et territoires partenaires déclarés par la RDC pour le cuivre et le cobalt en 2024 et 2025. La période cumulée permet de consulter toutes les destinations des deux années. Chaque fiche indique la valeur, la masse de produit disponible et le lien vers le tableau WITS correspondant à l’année et à la position douanière.

Dans [Trajet du lot](carte.html#trajet), le champ **Pays de destination** propose les partenaires du métal sélectionné. La carte situe la ville de départ et la destination commerciale, avec la possibilité d’ajouter un port de transit au scénario. Le trait plein suit le corridor terrestre choisi et les pointillés représentent la liaison commerciale. [Exemple de lot vers la Chine via Durban](carte.html?destination=CHN&transit=Durban#trajet).

**Détail du trajet** ouvre les tronçons, les points de passage et leurs sources. La liste des ports propose Durban, Dar es Salaam, Lobito, Beira, Walvis Bay (via la Zambie et la Namibie) et Nacala (raccordement à Lusaka vers le Malawi et le Mozambique). Certaines sections régionales sont schématiques. Les distances manquantes sont signalées dans le détail.

Le journal international présente les sept sorties dans l’ordre. A1 à A3 appliquent les modèles du lot. A4 utilise un calibrage distance–durée appris sur les 48 expéditions simulées des deux corridors de référence. Pour un trajet sans port ou avec une distance incomplète, le champ A4 attend un délai. A5 à A7 calculent les jalons à partir des délais de transit, de douane et de paiement du scénario. Les valeurs initiales de ces trois délais proviennent des médianes du jeu vers Abidjan. Le fichier `previsions/modeles/international.json` contient le calibrage et les hypothèses de référence.

Les [données commerciales](previsions/web/donnees-exportations.json) conservent les valeurs en milliers de dollars et les masses en kilogrammes. Les partenaires non précisés et les totaux mondiaux sont conservés à part pour permettre la vérification des sommes. Les 71 positions vérifiées sont énumérées dans `coverage`. Ces statistiques bilatérales sont indépendantes des sept modèles de trajet vers Abidjan.

Les trois pages adaptent le template visuel SEVE au dossier de commerce international. Le terminal portuaire, les cathodes de cuivre et le camion sont des illustrations générées pour ce projet. Les images WebP et les polices [DM Sans](visuels/dm-sans-OFL.txt) et [Manrope](visuels/manrope-OFL.txt) sont hébergées avec le site dans `visuels/`.

## Lecture en ligne

Site publié avec GitHub Pages à l'adresse :

**https://mima013.github.io/Commerce_international/**

Accès direct à chaque page :

- Explorateur interactif (accueil) : https://mima013.github.io/Commerce_international/
- Version éditoriale : https://mima013.github.io/Commerce_international/editorial.html
- Prévisions par expédition sur cette branche : [carte.html](carte.html)

Le code source est sur https://github.com/mima013/Commerce_international.

## Modèles prédictifs

Ouvrir `carte.html` pour comparer deux scénarios ou examiner les erreurs sur les envois simulés. Depuis la racine du dépôt, la commande `python previsions/entrainer.py` régénère cette page et les sept modèles après installation de `previsions/requirements.txt`. Les hypothèses, les données et le protocole de validation figurent dans le [guide des modèles](previsions/README.md).

## Cadre et limites

Modèle pédagogique réalisé dans le cadre du projet final de Commerce extérieur (Master 2 Data
Science, Université Don Bosco de Lubumbashi, 2026-2027). Les montants, durées et procédures
doivent être validés auprès des textes officiels et des opérateurs (ARECOMS, DGDA, CEEC, OCC,
CGEA, douane ivoirienne, banques) : la réglementation minière congolaise évolue rapidement.
Le dossier pédagogique utilise le corridor Sud via Durban. Les expéditions simulées d’entraînement passent par Durban ou Dar es Salaam.

Sources principales : communiqué du 18 février 2026 sur la chaîne Kamoa-Kakula ; Fastmarkets
(août 2026) ; Mining Technology ; Engineering News / Mining Weekly (avril 2026) ; Miningmx et
SMM (juin 2026) ; Le360 Afrique (août 2026) ; Agence internationale de l'énergie ; Impact
Transform, fiches techniques d'exportation RDC ; manuel des procédures de traçabilité des
produits miniers marchands (leganet.cd).

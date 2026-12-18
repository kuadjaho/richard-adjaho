# Richard Kokou ADJAHO (1949 – 2009) — Site hommage

Projet mémorial dédié à **Richard Kokou Adjaho** : haut fonctionnaire, ministre de
l'Intérieur (1991-1993), ambassadeur du Bénin en France (1994-1996), l'un des pères
de la décentralisation béninoise, et écrivain.

Ce dépôt rassemble le corpus documentaire (collecte OSINT du 7 juillet 2026) et la
base du site web hommage.

## Structure du dépôt

| Élément | Contenu |
|---------|---------|
| `index.html` | **Le site mémorial** — single page « magazine » : ouverture, chiffres, chronologie interactive (11 étapes), témoignage long-format, hommages, bibliothèque, galerie avec traces d'archives, données ouvertes |
| `assets/images/` | Photos vérifiées par empreinte SHA-256 |
| `assets/css/` · `assets/js/` | Styles sur-mesure et modules natifs (timeline, galerie, témoignages, orchestration) — Tailwind via CDN, zéro framework |
| `data/` | Données structurées — `richard_adjaho_heritage.json` (corpus principal, schéma v2.0) et `photos_catalog.json` (catalogue photos + bilan de récolte) |
| `schema/` | `schema_heritage.py` — modèle Pydantic v2 validant le corpus |
| `scripts/` | `build_data.py` — valide le corpus et régénère `assets/js/data.js` (source unique de vérité, site utilisable en `file://`) |
| `scraper/` | `scraper_adjaho.py` + `harvest_from_catalog.py` — collecte OSINT et récolte des photos |
| `docs/` | Synthèse des sources + `docs/archives/` : textes intégraux sauvés de la Wayback Machine |

## Données clés

- **Chronologie** : 11 périodes, de la formation en France (≈1968-1978) aux hommages posthumes (2009+).
- **Bibliographie** : 5 ouvrages, tous aux **Éditions du Flamboyant** (Cotonou) — *pas* L'Harmattan.
- **Hommages** : 6 articles de presse (La Nouvelle Tribune, La Nation, L'Événement Précis, etc.).
- **Photos** : 12 planifiées — 3 confirmées, 9 à récupérer (dont archives familiales).

## Voir le site

Ouvrir `index.html` directement dans un navigateur (fonctionne en `file://`),
ou servir localement :

```bash
python3 -m http.server 8000
# puis http://localhost:8000
```

## Régénérer les assets

Le site n'utilise **aucun framework à l'exécution** : Tailwind est compilé en local
(~20 Ko de CSS, contre ~300 Ko de JS au CDN) et les images sont servies en WebP
(dérivés légers ; les originaux et leurs empreintes SHA-256 restent la référence
d'authenticité). Tout se régénère en une commande :

```bash
./scripts/build.sh   # données (Pydantic) + WebP + Tailwind compilé
```

Ou étape par étape :

```bash
python3 scripts/build_data.py   # valide le corpus, vérifie les SHA-256 des photos, puis réécrit assets/js/data.js
# WebP : voir scripts/build.sh (Pillow)
npx tailwindcss@3 -c tailwind.config.js -i assets/css/tailwind-input.css -o assets/css/tailwind.css --minify
```

> Après un changement de CSS ou de JS, incrémenter le `?v=` des balises `<link>` /
> `<script>` dans `index.html` pour forcer le rafraîchissement du cache.

## Mise en ligne

Le site est publié via **GitHub Pages** depuis la branche `main` (dossier racine).
Un `git push` suffit à redéployer (~30 s). Fichier `.nojekyll` présent pour servir
les assets tels quels.

## Relancer la collecte

```bash
pip install requests beautifulsoup4
python scraper/scraper_adjaho.py            # collecte les cibles + récolte photos
```

Les sorties (`corpus/`, `photos/`) sont ignorées par git (voir `.gitignore`).

## Valider le corpus contre le schéma

```bash
pip install pydantic
python -c "from schema.schema_heritage import RichardAdjahoHeritage; import json; \
RichardAdjahoHeritage.model_validate(json.load(open('data/richard_adjaho_heritage.json')))"
```

## Notes méthodologiques

Voir le champ `notes_methodologiques` dans `data/richard_adjaho_heritage.json`.
Corrections majeures déjà intégrées : éditeur (Flamboyant), dates du ministère de
l'Intérieur (1991-1993), intitulé exact du portefeuille (« Administration territoriale »).

## Pistes ouvertes

- Portrait de référence (rang 12) : à fournir par la famille.
- 6 images perdues en ligne (rangs 4, 5, 6, 9, 10, 11) : archives papier de La Nation,
  numérisation d'un exemplaire de *La faillite du contrôle des finances publiques*,
  licence Getty Images / AFP pour la campagne de 2006. Détail par entrée dans
  `data/photos_catalog.json` (champ `note_harvest`).
- Validation familiale des portraits rangs 1, 2 et 7.
- Inventorier les décrets 1991-1993 sur la documenthèque du SGG : les fichiers suivent
  le modèle `https://sgg.gouv.bj/doc/decret-{annee}-{num}/download`.
- Date de parution de *La faillite du contrôle des finances publiques* : 1992 selon la
  notice EconBiz (retenue), 1990 selon le portrait de La Tribune de la Capitale (2019).
- Verser un portrait libre de droits sur Wikimedia Commons (la fiche Wikipédia n'a pas de photo).

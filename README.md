# cooking-app

Application web de recettes de cuisine, **auto-hébergée**, pour un cercle restreint : une
famille et un groupe d'amis. Chacun publie ses recettes et choisit **qui peut les voir** — tout
le monde, un ou plusieurs de ses groupes, ou lui seul. Les cercles ne voient pas les mêmes
choses : cette frontière est appliquée par le serveur, jamais par l'interface.

C'est aussi un **bac à sable** que je fais vivre de bout en bout — développement, CI/CD,
hébergement sur un serveur personnel, observabilité — pour apprendre à concevoir une
application, pas seulement à l'écrire.

<p align="center">
  <img src="docs/images/page-recette.webp" alt="Page d'une recette : ingrédients avec réglage du nombre de personnes, étapes numérotées" width="820">
</p>

<p align="center">
  <img src="docs/images/recherche.webp" alt="Liste des recettes filtrée par la recherche « breton »" width="560">
  &nbsp;
  <img src="docs/images/formulaire-telephone.webp" alt="Formulaire de recette sur téléphone : suggestions d'ingrédients pendant la frappe" width="180">
  &nbsp;
  <img src="docs/images/admin-telephone.webp" alt="Administration sur téléphone : comptes présentés en cartes" width="180">
</p>

<sub>Captures faites avec des données fictives (illustrations de plats dessinées pour
l'occasion), dans le thème neutre. Les visuels propres à chaque groupe ne sont ni dans ce
dépôt ni dans les images Docker (voir plus bas).</sub>

## Fonctionnalités

- **Recettes** : ingrédients avec suggestions pendant la frappe (accents et « œ » ignorés),
  instructions en étapes, durées en heures et minutes, **nombre de personnes réglable**
  (quantités recalculées dans le navigateur), image de couverture.
- **Audience** : « Tous », un ou plusieurs groupes, ou « Moi uniquement ». Seul l'auteur
  (ou l'administrateur) modifie ou supprime une recette.
- **Comptes et profils** : un compte peut porter plusieurs profils (un compte familial, une
  personne par profil, sélection « à la Netflix ») ; pas d'inscription publique, les comptes
  sont créés par l'administrateur.
- **Groupes et thèmes** : chaque groupe peut avoir sa palette et sa page d'accueil ; un profil
  membre de plusieurs groupes choisit son thème.
- **Photos** : image de recette et photo de profil, depuis un téléphone (HEIC d'iPhone
  compris) ; la photo de profil n'est visible que des membres d'un groupe commun.
- **Recherche** par titre, instantanée.
- **Back-office** : comptes, profils, groupes, désactivation puis purge, réattribution des
  recettes — utilisable sur téléphone.

## Architecture

```mermaid
flowchart LR
    U["Navigateur<br/>React · Vite"] -->|HTTPS| CF["Cloudflare<br/>tunnel nommé"]
    subgraph S["Serveur Ubuntu personnel · Docker Compose"]
        N["Nginx<br/>front statique + proxy /api"] --> B["FastAPI<br/>SQLAlchemy · Alembic"]
        B --> DB[("SQLite")]
        B --> M[("Médias")]
        N -.->|images de recettes| M
        T["minuteur systemd<br/>toutes les 2 min"]
    end
    CF --> N
    GH["GitHub Actions<br/>lint · tests · build"] -->|images| R[("GHCR")]
    T -->|tire les nouvelles images| R
    B -->|journaux JSON| O["Alloy → Loki → Grafana<br/>(dépôt séparé)"]
```

| Couche | Outils |
|---|---|
| Backend | Python 3.11, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, argon2-cffi, Pillow, Typer |
| Frontend | React 19, Vite, React Router, Axios, CSS Modules |
| Qualité | Pytest, Ruff, Vitest, Testing Library, ESLint |
| Exploitation | Docker Compose, Nginx, Cloudflare Tunnel, GitHub Actions, GHCR, systemd |

## Choix techniques notables

- **Un seul point d'application du filtre d'audience.** Toute lecture *et* toute écriture de
  recette passe par [`visible_recipes`](backend/app/services/recipe_service.py), qui construit
  la requête SQL. Une recette invisible répond `404`, comme une recette inexistante : on ne
  révèle pas qu'elle existe.
- **Le serveur décide, l'interface affiche.** Le front ne recalcule aucune règle de droit : il
  lit des champs calculés par le serveur (`can_edit`, thème actif, droit de changer de
  profil). Masquer un bouton est un confort ; le refus du serveur est la garantie.
- **Un compte n'est pas un profil.** Le compte est la frontière de sécurité (identifiant et
  mot de passe), le profil est l'identité (recettes, photo). Sessions côté serveur (seule
  l'empreinte SHA-256 du jeton est stockée), mots de passe en Argon2id, connexion limitée par
  IP — l'IP lue dans l'en-tête de Cloudflare, que le client ne peut pas falsifier.
- **Des images traitées comme des entrées hostiles.** Format reconnu par le contenu, pas par
  le nom ; bornes de taille et de pixels vérifiées avant le décodage ; ré-encodage en WebP qui
  supprime les métadonnées (dont la position GPS des photos de téléphone). Images de recettes
  servies par Nginx et mises en cache ; photos de profil servies seulement par l'API, après
  contrôle d'accès ([`media_service`](backend/app/services/media_service.py)).
- **L'artefact testé est celui qui tourne.** Les images Docker sont construites une fois, en
  CI, depuis un clone propre ; le serveur ne contient pas de code source et ne compile rien.
  Les migrations sont **additives** pour qu'un retour arrière reste possible
  ([`ci.yml`](.github/workflows/ci.yml), [`deploy/`](deploy/)).
- **Ce qui décrit l'installation n'est pas dans le dépôt** : secrets, base de données, médias
  envoyés, visuels d'accueil des groupes (réservés à leurs membres et servis par Nginx après
  vérification). Le dépôt et les images Docker étant publics, rien de privé n'y entre.
- **Exploitation outillée.** Journal d'audit en JSON (connexions, refus de droit, actions
  d'administration, actions sur les recettes) conservé 90 jours dans Loki ; sauvegarde
  nocturne de la base et des fichiers, avec contrôle de cohérence
  ([`deploy/backup.sh`](deploy/backup.sh)).

## Qualité

- **400 tests backend** (Pytest) et **479 tests frontend** (Vitest, ≈ 91 % des lignes).
- La CI (lint, tests, build) est obligatoire : `main` n'accepte que des PR dont tous les
  contrôles passent.
- Les nouveaux tests sont **éprouvés par mutation** : on introduit exprès des défauts dans le
  code et on vérifie qu'un test échoue. Une couverture élevée dit ce qui est *exécuté* ; les
  mutations disent ce qui est *vérifié*.
- Les refontes sont précédées de **tests de caractérisation**, écrits sur l'ancien code et
  gardés tels quels : s'ils restent verts, le comportement n'a pas changé.

## Méthode de travail

Projet personnel, mené seul. J'en définis le besoin et les règles (principes d'architecture
écrits dans un cahier des charges), je tranche chaque décision de conception, je relis chaque
modification avant de la committer, et je m'occupe de toute l'exploitation : serveur,
déploiements, observabilité, sauvegardes.

Le code est écrit **avec un assistant IA (Claude, d'Anthropic)**. Jusqu'en novembre 2026, il
me guidait et j'écrivais le code ; depuis, il l'écrit à partir des décisions que je prends, le
teste, puis me présente chaque diff à relire. Ce qui m'appartient dans ce dépôt, ce sont les
choix — et leurs raisons, dans les commentaires et les messages de commit.

## Lancer en local

Prérequis : Python 3.11, Node.js 22.22 ou plus récent.

**Backend** (port 8000)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows : .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                 # si le cookie de session ne se pose pas en http://localhost,
                                     # ajouter SESSION_COOKIE_SECURE=false dans .env
alembic upgrade head                 # crée cooking.db
python -m app.cli create-account --username admin --admin   # mot de passe demandé
uvicorn app.main:app --reload
```

**Frontend** (port 5173, `/api` relayé vers le backend)

```bash
cd frontend
npm ci
npm run dev
```

Se connecter sur <http://localhost:5173> avec le compte créé : le mot de passe provisoire est
à changer à la première connexion. Les autres comptes, profils et groupes se créent ensuite
depuis l'administration (ou par la CLI : `python -m app.cli --help`).

**Tests et lint**

```bash
cd backend  && ruff check . && pytest
cd frontend && npm run lint && npm test     # npm run coverage : rapport de couverture
```

## Déploiement

Un merge sur `main` déclenche la CI, qui construit et publie les images sur GHCR ; sur le
serveur, un minuteur systemd compare les empreintes toutes les deux minutes et ne recrée les
conteneurs que si une image a changé. Le site est exposé par un tunnel Cloudflare : Nginx
n'écoute que sur `127.0.0.1`. Fichiers et procédures (déploiement, sauvegarde, restauration) :
[`deploy/README.md`](deploy/README.md).

## Licence

Aucune licence : le code est public pour être lu, mais tous droits sont réservés. Pour
réutiliser une partie du code, me contacter.

import re
import unicodedata

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.group import Group
from app.models.profile import Profile
from app.services.system_service import ensure_not_system


class GroupServiceError(Exception):
    "Erreur dans la gestion des groupes."


class GroupNotFound(GroupServiceError): ...


class AlreadyInGroup(GroupServiceError): ...


class NotInGroup(GroupServiceError): ...


class InvalidGroupName(GroupServiceError): ...


class GroupAlreadyExists(GroupServiceError): ...


def get_group_by_slug(db: Session, slug: str) -> Group:
    group = db.scalar(select(Group).where(Group.slug == slug))  # None si absent

    if group is None:
        raise GroupNotFound(f"Le groupe {slug} n'existe pas.")

    return group


def add_profile_to_group(db: Session, profile: Profile, group_slug: str) -> Group:
    ensure_not_system(profile.account)  # Système reste hors de tout groupe
    group = get_group_by_slug(db, group_slug)

    if group in profile.groups:
        raise AlreadyInGroup(f"{profile.display_name} est déjà dans le groupe {group.name}.")

    profile.groups.append(group)
    db.commit()

    return group


def remove_profile_from_group(db: Session, profile: Profile, group_slug: str) -> Group:
    ensure_not_system(profile.account)
    group = get_group_by_slug(db, group_slug)

    if group not in profile.groups:
        raise NotInGroup(f"{profile.display_name} n'est pas dans le group {group.name}.")

    profile.groups.remove(group)
    db.commit()

    return group


# --- Création (back-office, 13/12/2026 — décisions GR1–GR7) --------------------------------

MAX_GROUP_NAME_LENGTH = 50

# Slugs interdits : le sélecteur d'audience du front range « Tous » et « Moi uniquement »
# sous les clés 'all' et 'private', À CÔTÉ des slugs de groupes (AudienceSelect.jsx).
# Un groupe nommé ainsi se confondrait avec eux.
RESERVED_GROUP_SLUGS = frozenset({"all", "private"})

# Ligatures : Unicode ne les décompose pas (même table que search/textSearch.js).
_LIGATURES = str.maketrans({"œ": "oe", "æ": "ae", "ß": "ss"})


def clean_group_name(raw: str) -> str:
    """Nom affiché : forme Unicode canonique (NFC), espaces simplifiés. Casse conservée."""
    return " ".join(unicodedata.normalize("NFC", raw).split())


def group_slug(name: str) -> str:
    """Identifiant dérivé du nom (GR2) : minuscules, sans accents, ligatures dépliées,
    uniquement [a-z0-9-]. « Œufs & Cie » → « oeufs-cie ». Peut être vide (« !!! »).

    ⚠️ Le front en affiche un APERÇU avec la même règle (pages/admin/format.js) : une
    modification ici se reporte là-bas. Le serveur reste seul juge (c'est lui qui crée).
    """
    text = unicodedata.normalize("NFD", name.lower())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.translate(_LIGATURES)
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def create_group(db: Session, name: str) -> Group:
    """Crée un groupe SANS thème ni marque (GR4), vide de membres (GR5).

    Doublons refusés par l'identifiant (GR3) : « Cousins », « cousins » et « Cousîns »
    sont le même groupe. L'index unique sur `groups.slug` est la garantie structurelle ;
    la vérification préalable ne sert qu'à donner un message clair.
    """
    name = clean_group_name(name)
    if not name:
        raise InvalidGroupName("Le nom du groupe est vide.")
    if len(name) > MAX_GROUP_NAME_LENGTH:
        raise InvalidGroupName(f"Le nom du groupe fait plus de {MAX_GROUP_NAME_LENGTH} caractères.")
    slug = group_slug(name)
    if not slug:
        raise InvalidGroupName("Le nom doit contenir au moins une lettre ou un chiffre.")
    if slug in RESERVED_GROUP_SLUGS:
        raise InvalidGroupName(f"« {name} » est un nom réservé : choisissez-en un autre.")

    existing = db.scalar(select(Group).where(Group.slug == slug))
    if existing is not None:
        raise GroupAlreadyExists(
            f"Le groupe « {existing.name} » existe déjà (identifiant « {slug} »)."
        )

    group = Group(name=name, slug=slug, theme=None, brand_name=None)
    db.add(group)
    try:
        db.commit()
    except IntegrityError:  # création simultanée : l'index unique a tranché
        db.rollback()
        raise GroupAlreadyExists(f"Le groupe « {name} » existe déjà.") from None
    return group


# --- Thème -------------------------------------------------------------------------


def theme_options(profile: Profile) -> list[Group]:
    """Thèmes entre lesquels ce profil peut choisir : ses groupes QUI ONT UN THÈME, par
    ancienneté (id).

    L'admin et les profils sans groupe n'ont pas de choix (thème neutre). Un groupe sans
    thème (créé depuis le back-office, GR4) n'est jamais proposé et ne devient jamais le
    thème d'un profil : un profil qui n'appartient qu'à de tels groupes reste en neutre.
    """
    if profile.account.is_admin:
        return []
    themed = (group for group in profile.groups if group.theme is not None)
    return sorted(themed, key=lambda group: group.id)


def theme_for(profile: Profile) -> Group | None:
    """ARBITRE UNIQUE du thème (principe 8). None → thème neutre.

    1. admin, sans groupe ou sans groupe À THÈME → neutre ;
    2. choix du profil, s'il est TOUJOURS membre de ce groupe ;
    3. sinon le premier groupe par ancienneté (id) — jamais l'ordre d'insertion.
    """
    options = theme_options(profile)
    if not options:
        return None
    if profile.theme_group in options:
        return profile.theme_group
    return options[0]


def set_theme(db: Session, profile: Profile, group_slug: str | None) -> None:
    """Enregistre le choix de thème du profil (None → revenir au défaut)."""
    if group_slug is None:
        profile.theme_group = None
    else:
        group = get_group_by_slug(db, group_slug)
        if group not in theme_options(profile):
            raise NotInGroup(f"« {profile.display_name} » n'est pas dans le groupe '{group_slug}'.")
        profile.theme_group = group
    db.commit()


# --- Visuels d'accueil par thème ------------------------------------------------------


def can_view_theme_assets(profile: Profile, group_slug: str) -> bool:
    """RÈGLE UNIQUE d'accès aux visuels d'accueil d'un groupe (principe 8).

    Ces fichiers (image Famille, vidéo ChuTeam…) vivent sur le serveur, rangés par slug de
    groupe (/srv/data/cooking/themes/<slug>/). Nginx les sert seulement si cette règle dit oui :
    - l'admin voit tout (tous pouvoirs, cf. cahier §3) ;
    - sinon il faut être MEMBRE du groupe : ces visuels montrent un cercle (des visages, pour
      ChuTeam) et ne franchissent pas la frontière de groupe, comme les recettes.
    Un slug inconnu donne simplement False : on ne distingue pas « n'existe pas » de
    « pas pour vous » (anti-énumération).
    """
    if profile.account.is_admin:
        return True
    return any(group.slug == group_slug for group in profile.groups)

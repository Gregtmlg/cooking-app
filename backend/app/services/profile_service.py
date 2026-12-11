import hashlib

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.identifiers import username_key
from app.models.account import Account
from app.models.profile import Profile
from app.models.session import AuthSession
from app.services import media_service
from app.services.media_service import MediaKind, Variant
from app.services.system_service import ensure_not_system


class ProfileServiceError(Exception):
    """Erreur générique de sélection de profil."""


class ProfileNotFound(ProfileServiceError):
    """Le profil demandé n'existe pas."""


class AmbiguousProfile(ProfileServiceError):
    """Plusieurs profils correspondent : il faut préciser lequel."""


def select_profile(db: Session, auth_session: AuthSession, profile_id: int) -> Profile:
    """
    Sélectionne un profil pour la session donnée.

    Args:
        db: Session SQLAlchemy.
        auth_session: Session d'authentification de l'utilisateur.
        profile_id: ID du profil à sélectionner.

    Returns:
        Le profil sélectionné.

    Raises:
        ProfileNotFound: Si le profil n'existe pas ou n'appartient pas à l'utilisateur.
    """
    profile = db.get(Profile, profile_id)
    # Profil désactivé = introuvable (J5a) : cacher un profil de la liste ne suffit pas,
    # son id pourrait être envoyé à la main. Même erreur fusionnée (anti-énumération).
    if profile is None or profile.account_id != auth_session.account_id or not profile.is_active:
        raise ProfileNotFound("Ce profil n'existe pas ou n'est pas accessible.")
    auth_session.profile_id = profile.id
    db.commit()
    return profile


def can_switch_profile(account: Account) -> bool:
    """Le compte a-t-il un autre profil vers lequel basculer ? (J6a)

    Règle unique, décidée ici et transmise au front dans `SessionRead` : il ne
    recalcule rien, il affiche ou masque « Changer de profil » (principe 8).
    Seuls les profils ACTIFS comptent : un profil désactivé n'est pas sélectionnable (J5a).
    """
    return len(account.active_profiles) > 1


def find_profile(db: Session, username: str, display_name: str | None = None) -> Profile:
    """Retrouve un profil par son compte et, si besoin, son nom affiché.

    `display_name` peut être omis quand le compte n'a qu'un profil.
    Cherche parmi TOUS les profils, désactivés compris (J5a) : c'est ainsi que la CLI
    retrouve un profil pour le réactiver.
    """
    account = db.scalar(select(Account).where(Account.username_key == username_key(username)))
    if account is None:
        raise ProfileNotFound(f"Le compte {username} n'existe pas.")

    if display_name is None:
        candidates = account.profiles
    else:
        candidates = [p for p in account.profiles if p.display_name == display_name]

    if not candidates:
        raise ProfileNotFound(f"Aucun profil « {display_name} » dans le compte '{username}'.")
    if len(candidates) > 1:
        raise AmbiguousProfile(
            f"Le compte '{username}' a plusieurs profils correspondants : précisez lequel."
        )

    return candidates[0]


# --- Photo de profil (T4d J3) ----------------------------------------------------------------
#
# Photo LIMITÉE AU PARTAGE DE GROUPE (décision du 26/10/2026), élargie au même compte (Q4 du
# 11/12/2026) : elle ne se lit que par l'API, après `can_see_photo`. Le dossier
# media/profiles/ n'est jamais monté dans Nginx.


def can_see_photo(account: Account, viewer: Profile | None, target: Profile) -> bool:
    """RÈGLE UNIQUE : ce compte (et son profil choisi, s'il y en a un) peut-il voir la photo
    de ce profil ?

    Oui, dans cet ordre :
    1. le compte est admin (« tous pouvoirs », modération — P2 du 10/12/2026) ;
    2. la cible est un profil du MÊME COMPTE (Q4 du 11/12/2026 : les personnes qui partagent
       un compte se connaissent forcément ; « soi-même » est un cas particulier) ;
    3. un profil est choisi ET il partage au moins un groupe avec la cible.
    Sans profil choisi (écran « Qui cuisine ? »), seules les règles 1 et 2 s'appliquent.

    Utilisée par la lecture de la photo ET par la fiche « auteur » des recettes : jamais
    recopiée ailleurs (principe 8). Un profil désactivé garde sa photo visible (P1) : la
    règle ne regarde pas `is_active`.
    """
    if account.is_admin or target.account_id == account.id:
        return True
    if viewer is None:
        return False
    viewer_groups = {group.id for group in viewer.groups}
    return any(group.id in viewer_groups for group in target.groups)


def photo_url(target: Profile, variant: Variant = Variant.FULL) -> str | None:
    """Adresse de lecture (par l'API, contrôlée), ou None s'il n'y a pas de photo.

    L'id désigne le profil ; `?v=` désigne LA photo : une empreinte courte du jeton, qui
    change à chaque envoi. Sans elle, l'adresse resterait la même après un changement et
    le navigateur garderait l'ancienne image à l'écran (React ne recharge pas un <img>
    dont le `src` n'a pas changé). Une empreinte, pas le jeton : rien à apprendre ici.
    """
    if target.photo_token is None:
        return None
    url = f"/api/v1/profiles/{target.id}/photo"
    if variant is not Variant.FULL:
        url = f"{url}/{variant}"
    return f"{url}?v={_photo_version(target.photo_token)}"


def _photo_version(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()[:8]


def set_profile_photo(db: Session, profile: Profile, data: bytes) -> Profile:
    """Pose ou remplace la photo. Appelée par l'admin ET par « ma photo » (même service).

    Même ordre que l'image de recette (cf. media_service) : nouveaux fichiers → commit
    (échec : on les supprime) → ancienne photo supprimée APRÈS le commit.
    Lève SystemAccountProtected, ou les erreurs de media_service : rien n'a alors changé.
    """
    ensure_not_system(profile.account)
    new_token = media_service.save_image(MediaKind.PROFILE, data)
    old_token = profile.photo_token
    profile.photo_token = new_token
    try:
        db.commit()
    except Exception:
        db.rollback()
        media_service.discard_image(MediaKind.PROFILE, new_token)
        raise
    if old_token:
        media_service.discard_image(MediaKind.PROFILE, old_token)
    return profile


def remove_profile_photo(db: Session, profile: Profile) -> bool:
    """Retire la photo. Renvoie False s'il n'y en avait pas (ce n'est pas une erreur)."""
    ensure_not_system(profile.account)
    old_token = profile.photo_token
    if old_token is None:
        return False
    profile.photo_token = None
    db.commit()
    media_service.discard_image(MediaKind.PROFILE, old_token)
    return True

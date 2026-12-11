import logging

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status

from app.api.deps import (
    SESSION_COOKIE_NAME,
    CurrentAccount,
    CurrentProfile,
    CurrentSession,
    DbSession,
)
from app.core.config import settings
from app.core.rate_limit import client_ip, rate_limit_login
from app.models.account import Account
from app.models.profile import Profile
from app.schemas.auth import (
    AccountRead,
    ChangePasswordRequest,
    LoginRequest,
    ProfileRead,
    SelectProfileRequest,
    SessionRead,
    ThemeChoice,
    ThemeRead,
)
from app.services import account_service, group_service, profile_service, session_service
from app.services.account_service import (
    InvalidPassword,
    MultiProfileChangeForbidden,
    PasswordChangeNotRequired,
    WrongPassword,
)
from app.services.group_service import GroupNotFound, NotInGroup
from app.services.media_service import Variant
from app.services.profile_service import ProfileNotFound

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

SESSION_MAX_AGE = 14 * 24 * 60 * 60  # 14 jours, en secondes — aligné sur SESSION_LIFETIME


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        path="/",
        max_age=SESSION_MAX_AGE,
    )


def _profile_read(profile: Profile) -> ProfileRead:
    """Un profil vu par son compte. Les adresses viennent de profile_service.photo_url
    (règle unique) ; pas de can_see_photo ici : un compte voit toujours ses profils (Q4)."""
    return ProfileRead(
        id=profile.id,
        display_name=profile.display_name,
        photo_url=profile_service.photo_url(profile),
        thumbnail_url=profile_service.photo_url(profile, Variant.THUMB),
    )


def _session_read(account: Account, profile: Profile | None) -> SessionRead:
    """L'état complet de la session : thème (theme_for) et droit de changer de profil
    (can_switch_profile). Le helper ASSEMBLE ; les services DÉCIDENT."""
    can_switch = profile_service.can_switch_profile(account)
    if profile is None:
        return SessionRead(account=account, profile=None, can_switch_profile=can_switch)  # type: ignore
    theme = group_service.theme_for(profile)
    return SessionRead(
        account=account,  # type: ignore
        profile=_profile_read(profile),
        theme=ThemeRead.from_group(theme) if theme else None,
        theme_options=[ThemeRead.from_group(g) for g in group_service.theme_options(profile)],
        can_switch_profile=can_switch,
    )


@router.post("/login", response_model=SessionRead, dependencies=[Depends(rate_limit_login)])
def login(credentials: LoginRequest, db: DbSession, response: Response, request: Request):
    account = account_service.authenticate(db, credentials.username, credentials.password)
    if account is None:
        logger.warning(
            "auth.login_failed", extra={"username": credentials.username, "ip": client_ip(request)}
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Identifiant ou mot de passe incorrect.",
        )
    # Auto-sélection s'il ne reste qu'un profil ACTIF (J5a : Michel seul quand Jeanne
    # est désactivée). Les règles de mot de passe, elles, comptent TOUS les profils (D2).
    active = account.active_profiles
    profile = active[0] if len(active) == 1 else None
    token = session_service.create_session(
        db, account.id, profile_id=profile.id if profile else None
    )
    _set_session_cookie(response, token)
    logger.info(
        "auth.login_succeeded",
        extra={"username": account.username, "account_id": account.id, "ip": client_ip(request)},
    )
    return _session_read(account, profile)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    db: DbSession,
    response: Response,
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
):
    if session_token is not None:
        session_service.delete_session(db, session_token)
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")


@router.get("/me", response_model=SessionRead)
def me(auth_session: CurrentSession):
    return _session_read(auth_session.account, auth_session.profile)


@router.put("/theme", response_model=SessionRead)
def choose_theme(payload: ThemeChoice, profile: CurrentProfile, db: DbSession):
    """Choisit le thème du profil actif parmi ses groupes (None → défaut)."""
    try:
        group_service.set_theme(db, profile, payload.group)
    except NotInGroup as e:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e)) from None
    except GroupNotFound as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(e)
        ) from None
    return _session_read(profile.account, profile)


@router.get("/profiles", response_model=list[ProfileRead])
def list_profiles(account: CurrentAccount):
    """Liste les profils ACTIFS du compte connecté (pour l'écran de sélection)."""
    return [_profile_read(p) for p in account.active_profiles]


@router.post("/select-profile", response_model=ProfileRead)
def select_profile(
    payload: SelectProfileRequest,
    auth_session: CurrentSession,
    db: DbSession,
):
    """Sélectionne le profil actif de la session."""
    try:
        profile = profile_service.select_profile(db, auth_session, payload.profile_id)
    except ProfileNotFound as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        ) from None
    return _profile_read(profile)


@router.post("/change-password", response_model=AccountRead)
def change_password(
    payload: ChangePasswordRequest,
    account: CurrentAccount,
    db: DbSession,
):
    try:
        return account_service.change_password(
            db, account, payload.old_password, payload.new_password
        )
    except (MultiProfileChangeForbidden, PasswordChangeNotRequired) as e:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(e),
        ) from None
    except (WrongPassword, InvalidPassword) as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from None

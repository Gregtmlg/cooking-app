"""Photos de profil (T4d J3) : « ma photo » et la lecture contrôlée.

Le chemin de lecture OPPOSÉ à celui des images de recettes :
- une image de recette est servie par Nginx, en public, à qui connaît son adresse ;
- une photo de profil ne sort QUE d'ici, après la règle `can_see_photo`, et n'est jamais
  mise en cache (`no-store`). Le dossier media/profiles/ n'est pas monté dans Nginx.

Le routeur exige une session et un mot de passe définitif, mais PAS de profil choisi (J4b) :
l'écran « Qui cuisine ? » montre les photos AVANT ce choix. Seul « ma photo » l'exige.

⚠️ Routes en `def`, jamais en `async def` (traitement d'image : cf. recipes.py).
"""

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.api.deps import (
    CurrentAccount,
    CurrentProfile,
    DbSession,
    OptionalProfile,
    require_password_changed,
)
from app.models.account import Account
from app.models.profile import Profile
from app.services import media_service, profile_service
from app.services.media_service import ImageTooLarge, MediaKind, UnsupportedImage, Variant

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/profiles",
    tags=["profiles"],
    dependencies=[Depends(require_password_changed)],
)

# La réponse dépend de QUI la demande : aucun cache, ni chez Cloudflare ni dans le navigateur.
# (Nginx ajoute déjà `no-store` sur /api/ ; on le pose aussi ici, pour le dev et par principe.)
_PRIVATE_IMAGE_HEADERS = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}


def _not_found() -> HTTPException:
    """Refus et absence se confondent : un curieux ne doit même pas apprendre qui a une photo."""
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo introuvable.")


class PhotoRead(BaseModel):
    photo_url: str
    thumbnail_url: str


# --- « Ma photo » : le profil SÉLECTIONNÉ (P3 : sur un compte partagé, quiconque a choisi ce
# profil peut changer sa photo — la frontière de sécurité est le compte, pas le profil).
# `CurrentProfile` dans la signature : sans profil choisi, 403 PROFILE_REQUIRED.
# ⚠️ Déclarées AVANT "/{profile_id}/…" : « me » n'est pas un identifiant.


@router.put("/me/photo", response_model=PhotoRead)
def set_my_photo(
    db: DbSession,
    profile: CurrentProfile,
    file: Annotated[UploadFile, File(description="Image JPEG, PNG, WebP ou HEIC (25 Mo au plus)")],
):
    data = file.file.read(media_service.MAX_UPLOAD_BYTES + 1)  # lecture bornée
    context = {"profile_id": profile.id, "size": len(data)}
    try:
        profile_service.set_profile_photo(db, profile, data)
    except ImageTooLarge as e:
        logger.warning(
            "profile.photo_rejected",
            extra={**context, "reason": "too_large", "content_type": file.content_type},
        )
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail=str(e)) from None
    except UnsupportedImage as e:
        logger.warning(
            "profile.photo_rejected",
            extra={**context, "reason": "unsupported", "content_type": file.content_type},
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(e)
        ) from None
    logger.info("profile.photo_set", extra=context)
    return PhotoRead(
        photo_url=profile_service.photo_url(profile),
        thumbnail_url=profile_service.photo_url(profile, Variant.THUMB),
    )


@router.delete("/me/photo", status_code=status.HTTP_204_NO_CONTENT)
def remove_my_photo(db: DbSession, profile: CurrentProfile):
    if profile_service.remove_profile_photo(db, profile):
        logger.info("profile.photo_removed", extra={"profile_id": profile.id})


# --- Lecture contrôlée -------------------------------------------------------------------------
# `?v=…` dans l'adresse (cf. profile_service.photo_url) : FastAPI ignore ce paramètre, il ne
# sert qu'à forcer le navigateur à recharger une photo qui a changé.


def _photo_response(
    db, account: Account, viewer: Profile | None, profile_id: int, variant: Variant
) -> FileResponse:
    target = db.get(Profile, profile_id)
    if target is None or target.photo_token is None:
        raise _not_found()
    if not profile_service.can_see_photo(account, viewer, target):
        # Le front ne demande jamais une photo dont il a reçu l'adresse `null` : ce cas
        # signale quelqu'un qui essaie des adresses à la main. Même 404 que l'absence.
        logger.warning(
            "profile.photo_forbidden",
            extra={
                "account_id": account.id,
                "profile_id": viewer.id if viewer else None,
                "target_profile_id": target.id,
            },
        )
        raise _not_found()
    path = media_service.media_path(MediaKind.PROFILE, target.photo_token, variant)
    if not path.is_file():  # jeton en base, fichier absent : incident, mais pas un 500
        raise _not_found()
    return FileResponse(path, media_type="image/webp", headers=_PRIVATE_IMAGE_HEADERS)


@router.get("/{profile_id}/photo")
def read_photo(db: DbSession, account: CurrentAccount, viewer: OptionalProfile, profile_id: int):
    return _photo_response(db, account, viewer, profile_id, Variant.FULL)


@router.get("/{profile_id}/photo/thumb")
def read_photo_thumb(
    db: DbSession, account: CurrentAccount, viewer: OptionalProfile, profile_id: int
):
    return _photo_response(db, account, viewer, profile_id, Variant.THUMB)

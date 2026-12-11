import logging
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.api.deps import CurrentProfile, DbSession, get_current_profile, require_password_changed
from app.models.profile import Profile
from app.models.recipe import Recipe
from app.schemas.group import GroupRead
from app.schemas.recipe import (
    AuthorRead,
    RecipeCreate,
    RecipeImageRead,
    RecipeRead,
    RecipeUpdate,
)
from app.services import media_service, profile_service, recipe_service
from app.services.group_service import GroupNotFound
from app.services.media_service import ImageTooLarge, MediaKind, UnsupportedImage, Variant
from app.services.recipe_service import AudienceForbidden, RecipeEditForbidden

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/recipes",
    tags=["recipes"],
    dependencies=[Depends(require_password_changed), Depends(get_current_profile)],
)


def _author(owner: Profile | None, viewer: Profile) -> AuthorRead | None:
    """Fiche de l'auteur : nom toujours, photo seulement si `can_see_photo` (règle unique)."""
    if owner is None:
        return None
    author = AuthorRead(id=owner.id, display_name=owner.display_name)
    if owner.photo_token and profile_service.can_see_photo(viewer.account, viewer, owner):
        author.photo_url = profile_service.photo_url(owner)
        author.thumbnail_url = profile_service.photo_url(owner, Variant.THUMB)
    return author


def _to_read(recipe: Recipe, profile: Profile) -> RecipeRead:
    """Sérialise une recette ET y ajoute ce que le profil courant a le droit d'en savoir."""

    read = RecipeRead.model_validate(recipe)
    read.can_edit = recipe_service.can_edit(profile, recipe)
    if recipe.image_token:
        read.image = RecipeImageRead(
            url=media_service.public_url(MediaKind.RECIPE, recipe.image_token),
            thumbnail_url=media_service.public_url(
                MediaKind.RECIPE, recipe.image_token, Variant.THUMB
            ),
        )
    read.author = _author(recipe.owner, profile)
    return read


@router.get("/", response_model=list[RecipeRead])
def list_recipes(
    db: DbSession,
    profile: CurrentProfile,
    skip: int = 0,
    limit: int = 100,
):
    recipes = recipe_service.get_recipes(db, profile, skip=skip, limit=limit)
    return [_to_read(recipe, profile) for recipe in recipes]


# ⚠️ Déclarée AVANT "/{recipe_id}" : sinon FastAPI tenterait de lire
# "audience-options" comme un identifiant entier (→ 422).
@router.get("/audience-options", response_model=list[GroupRead])
def get_audience_options(db: DbSession, profile: CurrentProfile):
    return recipe_service.audience_options(db, profile)


@router.get("/{recipe_id}", response_model=RecipeRead)
def get_recipe(db: DbSession, profile: CurrentProfile, recipe_id: int):
    db_recipe = recipe_service.get_recipe(db, profile, recipe_id)
    if db_recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Cette recette n'existe pas."
        )
    return _to_read(db_recipe, profile)


@router.post("/", response_model=RecipeRead, status_code=status.HTTP_201_CREATED)
def create_recipe(
    db: DbSession,
    profile: CurrentProfile,
    recipe_in: RecipeCreate,
):
    try:
        db_recipe = recipe_service.create_recipe(db, profile, recipe_in)
    except AudienceForbidden as e:
        logger.warning(
            "recipe.audience_forbidden", extra={"profile_id": profile.id, "reason": str(e)}
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e)) from None
    except GroupNotFound as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(e)
        ) from None
    return _to_read(db_recipe, profile)


@router.patch("/{recipe_id}", response_model=RecipeRead)
def update_recipe(db: DbSession, profile: CurrentProfile, recipe_id: int, recipe_in: RecipeUpdate):
    try:
        db_recipe = recipe_service.update_recipe(db, profile, recipe_id, recipe_in)
    except AudienceForbidden as e:
        logger.warning(
            "recipe.audience_forbidden",
            extra={"profile_id": profile.id, "recipe_id": recipe_id, "reason": str(e)},
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e)) from None
    except RecipeEditForbidden as e:
        logger.warning(
            "recipe.edit_forbidden",
            extra={"profile_id": profile.id, "recipe_id": recipe_id, "reason": str(e)},
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e)) from None
    except GroupNotFound as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(e)
        ) from None

    if db_recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Cette recette n'existe pas."
        )
    return _to_read(db_recipe, profile)


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(db: DbSession, profile: CurrentProfile, recipe_id: int):
    try:
        db_recipe = recipe_service.delete_recipe(db, profile, recipe_id)
    except RecipeEditForbidden as e:
        logger.warning(
            "recipe.edit_forbidden", extra={"profile_id": profile.id, "recipe_id": recipe_id}
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e)) from None

    if db_recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Cette recette n'existe pas."
        )
    return db_recipe


# --- Image de couverture (T4d J2) -----------------------------------------------------------
#
# ⚠️ Routes en `def`, JAMAIS en `async def` : le traitement d'image dure jusqu'à ~2 s et peut
# attendre son tour (un seul à la fois, cf. media_service). En `def`, FastAPI l'exécute dans
# un fil de sa réserve ; en `async def`, il bloquerait la boucle unique d'uvicorn, donc TOUT
# le site pendant ce temps. Un test le vérifie (test_image_routes_are_not_async).


@router.put("/{recipe_id}/image", response_model=RecipeRead)
def set_recipe_image(
    db: DbSession,
    profile: CurrentProfile,
    recipe_id: int,
    file: Annotated[UploadFile, File(description="Image JPEG, PNG, WebP ou HEIC (25 Mo au plus)")],
):
    # Lecture BORNÉE : un octet de plus que la limite suffit à savoir que c'est trop.
    data = file.file.read(media_service.MAX_UPLOAD_BYTES + 1)
    context = {"profile_id": profile.id, "recipe_id": recipe_id, "size": len(data)}
    try:
        db_recipe = recipe_service.set_recipe_image(db, profile, recipe_id, data)
    except RecipeEditForbidden as e:
        logger.warning("recipe.edit_forbidden", extra={**context, "reason": str(e)})
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e)) from None
    except ImageTooLarge as e:
        logger.warning(
            "recipe.image_rejected",
            extra={**context, "reason": "too_large", "content_type": file.content_type},
        )
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail=str(e)) from None
    except UnsupportedImage as e:
        logger.warning(
            "recipe.image_rejected",
            extra={**context, "reason": "unsupported", "content_type": file.content_type},
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(e)
        ) from None

    if db_recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Cette recette n'existe pas."
        )
    logger.info("recipe.image_set", extra=context)
    return _to_read(db_recipe, profile)


@router.delete("/{recipe_id}/image", status_code=status.HTTP_204_NO_CONTENT)
def remove_recipe_image(db: DbSession, profile: CurrentProfile, recipe_id: int):
    try:
        removed = recipe_service.remove_recipe_image(db, profile, recipe_id)
    except RecipeEditForbidden as e:
        logger.warning(
            "recipe.edit_forbidden",
            extra={"profile_id": profile.id, "recipe_id": recipe_id, "reason": str(e)},
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e)) from None

    if removed is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Cette recette n'existe pas."
        )
    if removed:  # rien à journaliser si la recette n'avait pas d'image
        logger.info(
            "recipe.image_removed", extra={"profile_id": profile.id, "recipe_id": recipe_id}
        )

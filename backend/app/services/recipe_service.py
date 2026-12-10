import logging

from sqlalchemy import Select, delete, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.group import Group
from app.models.ingredient import Ingredient
from app.models.profile import Profile
from app.models.recipe import Recipe
from app.models.recipe_ingredient import RecipeIngredient
from app.schemas.recipe import RecipeCreate, RecipeUpdate
from app.services import media_service
from app.services.group_service import get_group_by_slug
from app.services.media_service import MediaKind

logger = logging.getLogger(__name__)


class RecipeServiceError(Exception):
    """Erreur métier liée aux recettes."""


class RecipeEditForbidden(RecipeServiceError):
    """Recette visible, mais le profil n'a pas le droit de la modifier."""


class AudienceForbidden(RecipeServiceError):
    """Le profil tente de publier pour un groupe dont il n'est pas membre."""


class ReassignForbidden(RecipeServiceError):
    """Seul l'admin peut changer le propriétaire d'une recette."""


class NewOwnerNotFound(RecipeServiceError):
    """Le profil désigné comme nouveau propriétaire n'existe pas."""


def can_edit(profile: Profile, recipe: Recipe) -> bool:
    """RÈGLE UNIQUE des droits d'écriture : le propriétaire ou l'admin.

    Sert à la fois à remplir `can_edit` dans les réponses et à refuser PATCH / DELETE.
    """
    return profile.account.is_admin or recipe.owner_id == profile.id


def visible_recipes(profile: Profile) -> Select[tuple[Recipe]]:
    """POINT D'APPLICATION UNIQUE du filtre d'audience.

    Renvoie une REQUÊTE (pas une liste) : on y compose ensuite `.where()`,
    `.offset()`, `.limit()`... Toute lecture ou écriture de recette part d'ici.
    Une recette est visible si : admin OU propriétaire OU « Tous » OU groupe commun.
    """

    query = select(Recipe)
    if profile.account.is_admin:
        return query

    group_ids = [group.id for group in profile.groups]
    return query.where(
        or_(
            Recipe.owner_id == profile.id,
            Recipe.visible_to_all,
            Recipe.audience.any(Group.id.in_(group_ids)),
        )
    )


def reassign_recipe(
    db: Session, actor: Profile, recipe_id: int, new_owner_id: int
) -> Recipe | None:
    """
    Change le propriétaire d'une recette (admin uniquement).
    Ne modifie pas l'audience
    """
    if not actor.account.is_admin:
        raise ReassignForbidden("Seul l'administrateur peut changer le propriétaire d'une recette.")
    recipe = get_recipe(db, actor, recipe_id)
    if not recipe:
        return None  # invisible ou inexistante → 404 (on ne révèle rien)
    new_owner = db.get(Profile, new_owner_id)
    if not new_owner:
        raise NewOwnerNotFound(f"Le profil {new_owner_id} n'existe pas.")
    recipe.owner_id = new_owner_id
    db.commit()
    db.refresh(recipe)
    return recipe


def audience_options(db: Session, profile: Profile) -> list[Group]:
    """Groupes pour lesquels ce profil peut publier (« Tous » / « Moi » s'ajoutent côté front)."""
    if profile.account.is_admin:
        return list(db.scalars(select(Group).order_by(Group.name)))
    return sorted(profile.groups, key=lambda group: group.name)


def _resolve_audience(
    db: Session, profile: Profile, slugs: list[str], current: list[Group] | None = None
) -> list[Group]:
    """Slugs → groupes, en vérifiant le droit de publier pour chacun.

    Autorisé : l'admin ; un groupe dont le profil est membre ; un groupe DÉJÀ dans
    l'audience actuelle de la recette (`current`) — on peut le conserver, pas l'ajouter.
    Lève GroupNotFound (slug inconnu) ou AudienceForbidden.
    """
    current = current or []
    groups = []
    for slug in dict.fromkeys(slugs):  # dédoublonne en gardant l'ordre
        group = get_group_by_slug(db, slug)
        allowed = profile.account.is_admin or group in profile.groups or group in current
        if not allowed:
            raise AudienceForbidden(f"Vous ne pouvez pas publier pour le groupe '{slug}'.")
        groups.append(group)
    return groups


def list_recipes_for_admin(db: Session, actor: Profile) -> list[Recipe]:
    """Recettes avec leur propriétaire, pour l'onglet Réattributions du back-office (J6b-2).

    Passe par `visible_recipes` (point d'application unique) : l'admin voit tout ; un
    non-admin ne verrait que ce qu'il voit déjà — défense en profondeur si la garde
    `require_admin` venait à manquer. Propriétaire et compte chargés en une fois
    (`selectinload`) : pas une requête par recette (piège « N+1 »).
    """
    query = (
        visible_recipes(actor)
        .options(selectinload(Recipe.owner).selectinload(Profile.account))
        .order_by(Recipe.id)
    )
    return list(db.scalars(query))


def get_recipe(db: Session, profile: Profile, recipe_id: int) -> Recipe | None:
    """Une recette visible par ce profil, sinon None (inexistante ou invisible : même réponse)."""
    return db.scalar(visible_recipes(profile).where(Recipe.id == recipe_id))


def get_recipes(db: Session, profile: Profile, skip: int = 0, limit: int = 100) -> list[Recipe]:
    """
    Récupère toutes les recettes avec pagination.
    Les paramètres skip et limit permettent de contrôler le nombre de recettes
    retournées et à partir de quel index commencer la récupération.
    Par défaut, il retourne les 100 premières recettes.
    """
    return list(db.scalars(visible_recipes(profile).offset(skip).limit(limit)))


def create_recipe(db: Session, profile: Profile, recipe_in: RecipeCreate) -> Recipe:
    db_recipe = Recipe(
        title=recipe_in.title,
        description=recipe_in.description,
        instructions=recipe_in.instructions,
        prep_time=recipe_in.prep_time,
        cook_time=recipe_in.cook_time,
        servings=recipe_in.servings,
        owner_id=profile.id,  # Propriétaire = profil actif
        visible_to_all=recipe_in.visible_to_all,
        audience=_resolve_audience(db, profile, recipe_in.audience),
    )
    db.add(db_recipe)
    db.flush()
    # .flush() permet de générer l'ID du nouvel objet Recipe
    # avant de l'utiliser pour créer les relations avec les ingrédients.
    # Cela garantit que l'ID est disponible pour les relations,
    # même si la transaction n'est pas encore validée (commit).
    # Création des associations recette-ingrédient.
    # get_or_create_ingredient évite les doublons : si l'ingrédient existe déjà en base
    # (même nom normalisé en minuscules), il est réutilisé ; sinon il est créé.
    for ingredients_in in recipe_in.ingredients:
        db_ingredient = get_or_create_ingredient(db, ingredients_in.ingredient_name)
        db_recipe_ingredient = RecipeIngredient(
            recipe_id=db_recipe.id,
            ingredient_id=db_ingredient.id,
            quantity=ingredients_in.quantity,
            unit=ingredients_in.unit,
        )
        db.add(db_recipe_ingredient)
    db.commit()
    db.refresh(db_recipe)
    return db_recipe


def _editable_recipe(db: Session, profile: Profile, recipe_id: int) -> Recipe | None:
    """La recette, si ce profil la VOIT (sinon None → 404) ET peut la modifier (sinon 403).

    Toujours dans cet ordre : une recette invisible ne révèle même pas qu'elle existe.
    """
    db_recipe = get_recipe(db, profile, recipe_id)
    if not db_recipe:
        return None  # invisible ou inexistante → 404 (on ne révèle rien)
    if not can_edit(profile, db_recipe):
        raise RecipeEditForbidden("Seul l'auteur de la recette peut la modifier.")
    return db_recipe


def update_recipe(
    db: Session, profile: Profile, recipe_id: int, recipe_in: RecipeUpdate
) -> Recipe | None:
    db_recipe = _editable_recipe(db, profile, recipe_id)
    if not db_recipe:
        return None

    changes = recipe_in.model_dump(exclude_unset=True)
    # Audience résolue AVANT toute modification : un refus ne laisse rien à moitié fait.
    if "audience" in changes:
        db_recipe.audience = _resolve_audience(
            db, profile, changes.pop("audience"), current=db_recipe.audience
        )

    for field, value in changes.items():
        # .model_dump(exclude_unset=True) permet de ne récupérer
        # que les champs qui ont été modifiés dans l'objet RecipeUpdate,
        # en excluant ceux qui n'ont pas été définis (unset).
        # Cela permet d'éviter de réécrire des valeurs
        # par défaut ou nulles pour les champs non modifiés.
        # Stratégie "replace" : on supprime tous les ingrédients existants de la recette
        # et on recrée ceux envoyés par le formulaire. Plus simple qu'un diff ligne par ligne.
        if field == "ingredients":
            # Supprimer les ingrédients existants
            db.execute(delete(RecipeIngredient).where(RecipeIngredient.recipe_id == recipe_id))
            # Ajouter les nouveaux ingrédients
            for ingredients_in in value:
                db_ingredient = get_or_create_ingredient(db, ingredients_in["ingredient_name"])
                db_recipe_ingredient = RecipeIngredient(
                    recipe_id=db_recipe.id,
                    ingredient_id=db_ingredient.id,
                    quantity=ingredients_in.get("quantity"),
                    unit=ingredients_in.get("unit"),
                )
                db.add(db_recipe_ingredient)
        else:
            setattr(db_recipe, field, value)
            # setattr(db_recipe, field, value) permet de mettre à jour dynamiquement
            # les attributs de l'objet db_recipe avec les nouvelles valeurs fournies dans recipe_in.
            # Cela évite d'avoir à écrire manuellement chaque champ à mettre à jour.

    db.commit()
    db.refresh(db_recipe)
    return db_recipe


def delete_recipe(db: Session, profile: Profile, recipe_id: int) -> Recipe | None:
    db_recipe = _editable_recipe(db, profile, recipe_id)
    if not db_recipe:
        return None

    image_token = db_recipe.image_token
    db.execute(delete(RecipeIngredient).where(RecipeIngredient.recipe_id == recipe_id))
    db.delete(db_recipe)
    db.commit()
    if image_token:  # APRÈS le commit : si la suppression avait échoué, l'image serait restée
        _discard_image(image_token)
    return db_recipe


# --- Image de couverture (T4d J2) -----------------------------------------------------------
#
# Fichiers et base ne partagent pas de transaction. Ordre (cf. media_service) :
#   1. écrire les NOUVEAUX fichiers ;
#   2. poser le jeton et commit — si le commit échoue, supprimer les nouveaux fichiers ;
#   3. après un commit réussi seulement, supprimer l'ANCIENNE image.
# Au pire, un fichier orphelin (invisible) ; jamais une recette qui pointe vers un fichier absent.


def _discard_image(token: str) -> None:
    """Supprime les fichiers d'une image dont la base ne parle plus.

    Un échec ici ne doit PAS faire échouer la requête : la base est déjà dans le bon état,
    il ne reste qu'un fichier orphelin. On le signale dans le journal, sans plus.
    """
    try:
        media_service.delete_image(MediaKind.RECIPE, token)
    except OSError:
        logger.warning("media.cleanup_failed", extra={"kind": "recipes", "token": token})


def set_recipe_image(db: Session, profile: Profile, recipe_id: int, data: bytes) -> Recipe | None:
    """Ajoute ou remplace l'image de couverture. Propriétaire ou admin (règle `can_edit`).

    Les droits sont vérifiés AVANT le traitement de l'image : un profil qui n'a pas le
    droit ne coûte ni mémoire ni disque. Lève RecipeEditForbidden, ou les erreurs de
    media_service (UnsupportedImage, ImageTooLarge) — dans ces cas, rien n'a changé.
    """
    db_recipe = _editable_recipe(db, profile, recipe_id)
    if not db_recipe:
        return None

    new_token = media_service.save_image(MediaKind.RECIPE, data)  # étape 1
    old_token = db_recipe.image_token
    db_recipe.image_token = new_token
    try:
        db.commit()  # étape 2
    except Exception:
        db.rollback()
        _discard_image(new_token)
        raise
    if old_token:
        _discard_image(old_token)  # étape 3
    db.refresh(db_recipe)
    return db_recipe


def remove_recipe_image(db: Session, profile: Profile, recipe_id: int) -> bool | None:
    """Retire l'image de couverture. Propriétaire ou admin.

    Renvoie None (recette invisible → 404), True (image retirée) ou False (il n'y en avait
    pas : rien à faire, et ce n'est pas une erreur).
    """
    db_recipe = _editable_recipe(db, profile, recipe_id)
    if not db_recipe:
        return None
    old_token = db_recipe.image_token
    if old_token is None:
        return False
    db_recipe.image_token = None
    db.commit()
    _discard_image(old_token)
    return True


def get_or_create_ingredient(db: Session, ingredient_name: str) -> Ingredient:
    db_ingredient = db.scalar(
        select(Ingredient).where(Ingredient.name == ingredient_name.strip().lower())
    )
    if db_ingredient is None:
        db_ingredient = Ingredient(name=ingredient_name.strip().lower())
        db.add(db_ingredient)
        db.flush()
    return db_ingredient


def get_ingredients(db: Session) -> list[Ingredient]:
    return list(db.scalars(select(Ingredient).order_by(Ingredient.name)))

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, model_validator

from app.schemas.group import GroupRead
from app.schemas.recipe_ingredient import RecipeIngredientCreate, RecipeIngredientRead

# Durée en minutes (décision D5, 13/12/2026) : jamais négative. Contrôlée à l'ENTRÉE
# seulement (création, modification) — pas dans RecipeRead : une éventuelle recette
# ancienne enregistrée avec une durée négative doit rester lisible, pas lever une 500.
# Simple validation Pydantic : aucune contrainte en base, donc aucune migration.
Minutes = Annotated[int, Field(ge=0)]


class RecipeBase(BaseModel):
    title: str
    description: str | None = None
    instructions: str
    prep_time: int | None = None
    cook_time: int | None = None
    servings: int | None = None


class RecipeCreate(RecipeBase):
    prep_time: Minutes | None = None
    cook_time: Minutes | None = None
    ingredients: list[RecipeIngredientCreate] = []  # liste vide par défaut si absent
    # "Tous" (True, []), groupes (False, [slugs])
    # "Moi uniquement" (False, [])

    visible_to_all: bool = False
    audience: list[str] = []

    @model_validator(mode="after")
    def check_audience(self):
        if self.visible_to_all and self.audience:
            raise ValueError("« Tous » ne se combine pas avec des groupes.")
        return self


class RecipeUpdate(RecipeBase):
    title: str | None = None
    description: str | None = None
    instructions: str | None = None
    prep_time: Minutes | None = None
    cook_time: Minutes | None = None
    servings: int | None = None
    ingredients: list[RecipeIngredientCreate] | None = (
        None  # None = None envoyé → pas de mise à jour des ingrédients
    )
    visible_to_all: bool | None = None
    audience: list[str] | None = None

    @model_validator(mode="after")
    def check_audience(self):
        # « Tout ou rien » : les deux champs voyagent ensemble, sinon l'état final
        # pourrait mélanger « Tous » et des groupes.
        if (self.visible_to_all is None) != (self.audience is None):
            raise ValueError("visible_to_all et audience doivent être envoyés ensemble.")
        if self.visible_to_all and self.audience:
            raise ValueError("« Tous » ne se combine pas avec des groupes.")
        return self


class RecipeImageRead(BaseModel):
    """Adresses de l'image de couverture, fabriquées par le serveur (le front les affiche)."""

    url: str
    thumbnail_url: str


class AuthorRead(BaseModel):
    """Auteur d'une recette, tel que CE spectateur a le droit de le voir (T4d J3).

    Le nom est toujours là ; les adresses de photo valent None si l'auteur n'a pas de
    photo OU si le spectateur ne partage aucun groupe avec lui. Décidé par le serveur.
    """

    id: int
    display_name: str
    photo_url: str | None = None
    thumbnail_url: str | None = None


class RecipeRead(RecipeBase):
    id: int
    created_at: datetime
    updated_at: datetime
    ingredients: (
        list[RecipeIngredientRead] | None
    )  # Obligatoire — doit être fourni, peut valoir None
    visible_to_all: bool
    audience: list[GroupRead]
    can_edit: bool = False  # champ calculé, pas en bdd : par défaut à False
    image: RecipeImageRead | None = None  # calculé depuis image_token (cf. _to_read)
    author: AuthorRead | None = None  # calculé pour le spectateur (cf. _to_read)

    model_config = {"from_attributes": True}

from datetime import datetime

from pydantic import BaseModel


class ProfileEntryRead(BaseModel):
    id: int
    display_name: str
    groups: list[str]
    theme: str | None
    deactivated_at: datetime | None
    photo_url: str | None
    thumbnail_url: str | None

    model_config = {"from_attributes": True}


class AccountEntryRead(BaseModel):
    id: int
    username: str
    is_admin: bool
    must_change_password: bool
    is_active: bool
    is_system: bool
    created_at: datetime
    active_sessions: int
    profiles: list[ProfileEntryRead]

    model_config = {"from_attributes": True}


class GroupEntryRead(BaseModel):
    slug: str
    name: str
    members: int

    model_config = {"from_attributes": True}


class GroupCreate(BaseModel):
    """Seulement un nom : l'identifiant en est dérivé par le serveur (GR2), et un groupe
    créé ici n'a ni thème ni marque (GR4) — tout autre champ est refusé (422)."""

    name: str

    model_config = {"extra": "forbid"}


class InventoryRead(BaseModel):
    accounts: list[AccountEntryRead]
    groups: list[GroupEntryRead]

    model_config = {"from_attributes": True}


class AccountCreate(BaseModel):
    """Pas de champ `is_admin` : un admin ne se crée qu'en CLI, sur le serveur."""

    username: str
    password: str
    display_name: str | None = None
    group: str | None = None

    model_config = {"extra": "forbid"}


class PasswordReset(BaseModel):
    password: str

    model_config = {"extra": "forbid"}


class ProfileCreate(BaseModel):
    display_name: str
    group: str | None = None

    model_config = {"extra": "forbid"}


class OwnerChange(BaseModel):
    profile_id: int

    model_config = {"extra": "forbid"}


class OwnerSummaryRead(BaseModel):
    """Le propriétaire d'une recette, tel que l'affiche l'onglet Réattributions."""

    profile_id: int
    display_name: str
    account_username: str
    is_system: bool


class AdminRecipeRead(BaseModel):
    """Une recette vue par le back-office (J6b-2) : distinct de `RecipeRead` (pas
    d'ingrédients ni d'audience, mais le propriétaire). `owner` peut être None :
    la colonne `owner_id` est nullable (migration additive), même si la prod n'en a plus."""

    id: int
    title: str
    owner: OwnerSummaryRead | None

    @classmethod
    def from_recipe(cls, recipe) -> "AdminRecipeRead":
        owner = recipe.owner
        return cls(
            id=recipe.id,
            title=recipe.title,
            owner=OwnerSummaryRead(
                profile_id=owner.id,
                display_name=owner.display_name,
                account_username=owner.account.username,
                is_system=owner.account.is_system,
            )
            if owner
            else None,
        )


class OwnerRead(BaseModel):
    recipe_id: int
    owner_id: int


class PurgeConfirm(BaseModel):
    """Confirmation vérifiée PAR LE SERVEUR : le nom (profil) ou l'identifiant (compte),
    retapé exactement. Une confirmation qui n'existerait que dans le front serait
    contournée par Swagger, curl ou la CLI (principe 8)."""

    confirm: str

    model_config = {"extra": "forbid"}


class PurgeRead(BaseModel):
    """Résultat d'une purge : des ids seulement, aucun nom."""

    account_id: int
    profile_ids: list[int]
    account_deleted: bool
    recipes_reassigned: int

    model_config = {"from_attributes": True}

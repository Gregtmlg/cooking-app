from typing import TYPE_CHECKING

from pydantic import BaseModel

if TYPE_CHECKING:
    from app.models.group import Group


class LoginRequest(BaseModel):
    username: str
    password: str


class AccountRead(BaseModel):
    username: str
    must_change_password: bool
    is_admin: bool

    model_config = {"from_attributes": True}


class ProfileRead(BaseModel):
    """Un profil vu par SON compte (sélection, session). Construit par `_profile_read`
    (routeur auth), jamais lu directement sur le modèle : les adresses de photo se calculent.

    `avatar_url` (colonne jamais utilisée) a disparu de l'API (Q3 du 11/12/2026) ; la colonne
    reste en base (migrations additives) jusqu'à un nettoyage.
    """

    id: int
    display_name: str
    # Toujours visibles ici : un compte voit les photos de ses propres profils (Q4).
    photo_url: str | None = None
    thumbnail_url: str | None = None


class SelectProfileRequest(BaseModel):
    profile_id: int


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


class ThemeRead(BaseModel):
    slug: str  # le groupe (pour le choix)
    key: str | None  # clé CSS : [data-theme="…"] ; None → palette neutre
    brand: str | None  # libellé de marque ; None → libellé neutre (front)

    @classmethod
    def from_group(cls, group: "Group") -> "ThemeRead":
        return cls(slug=group.slug, key=group.theme, brand=group.brand_name)


class ThemeChoice(BaseModel):
    group: str | None  # slug du groupe choisi ; None → revenir au défaut


class SessionRead(BaseModel):
    account: AccountRead
    profile: ProfileRead | None = None
    theme: ThemeRead | None = None  # thème actif, décidé par theme_for (None = neutre)
    theme_options: list[ThemeRead] = []  # ≥ 2 → le front affiche le sélecteur
    # Décidé par profile_service.can_switch_profile ; défaut FERMÉ (comme can_edit).
    can_switch_profile: bool = False

    model_config = {"from_attributes": True}

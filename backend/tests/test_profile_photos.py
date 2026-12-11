"""Photo de profil (T4d J3, élargie au J4b) : la règle de visibilité, les écritures, la lecture
contrôlée, la fiche « auteur » des recettes, l'admin et le nettoyage.

Le monde `world` : « fam » (Famille), « chu » (ChuTeam), « multi » (les deux), « lambda » et
« auteur » (sans groupe), « admin ». Une photo de « fam » ne doit sortir que vers fam, multi
et l'admin.

Le compte partagé `duo` (J4b, Q4) : « anne » (sans groupe) et « bruno » (ChuTeam) sur le MÊME
compte. Ils voient leurs photos l'un l'autre sans groupe commun ; « chu » voit bruno (ChuTeam),
jamais anne.
"""

import inspect
import io
import re

import pytest
from PIL import Image
from sqlalchemy import event, select

from app.api.v1 import admin as admin_router
from app.api.v1 import profiles as profiles_router
from app.models.recipe import Recipe
from app.services import account_service, media_service, profile_service
from app.services.media_service import MediaKind, Variant, media_path
from app.services.system_service import SystemAccountProtected


def _jpeg(size=(800, 600)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, (40, 120, 200)).save(buffer, "JPEG")
    return buffer.getvalue()


def _files(media_dir) -> list[str]:
    folder = media_dir / "profiles"
    return sorted(p.name for p in folder.iterdir()) if folder.exists() else []


def _login(client, db_session, profile):
    profile.account.must_change_password = False
    db_session.commit()
    response = client.post(
        "/api/v1/auth/login",
        json={"username": profile.account.username, "password": "motdepasse123"},
    )
    assert response.status_code == 200


def _events(app_logs, name):
    return [r for r in app_logs.records if r.getMessage() == name]


def _assert_photo_url(url, profile_id, thumb=False):
    """Adresse contrôlée : l'id du profil, la variante, et `?v=` (empreinte de la photo)."""
    path = f"/api/v1/profiles/{profile_id}/photo" + ("/thumb" if thumb else "")
    assert re.fullmatch(re.escape(path) + r"\?v=[0-9a-f]{8}", url), url


@pytest.fixture
def duo(db_session, world):
    """Un compte partagé par deux personnes (Q4) : anne sans groupe, bruno dans ChuTeam."""
    account = account_service.create_account(
        db_session, username="duo", password="motdepasse123", display_name="anne"
    )
    account.must_change_password = False  # invariant : multi-profils = mot de passe définitif
    db_session.commit()
    account_service.add_profile(
        db_session, username="duo", display_name="bruno", group_slug="chuteam"
    )
    db_session.refresh(account)
    anne, bruno = sorted(account.profiles, key=lambda p: p.id)
    return {"anne": anne, "bruno": bruno}


# --- La règle unique ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("viewer", "target", "allowed"),
    [
        ("fam", "fam", True),  # soi-même
        ("multi", "fam", True),  # Famille en commun
        ("admin", "fam", True),  # tous pouvoirs (P2)
        ("chu", "fam", False),  # aucun groupe en commun
        ("lambda", "fam", False),  # sans groupe
        ("auteur", "lambda", False),  # deux sans-groupe ne partagent RIEN
        ("chu", "multi", True),  # ChuTeam en commun
        ("fam", "multi", True),  # Famille en commun
        ("multi", "admin", False),  # l'admin n'a pas de groupe : sa photo ne sort pas
    ],
)
def test_can_see_photo(world, viewer, target, allowed):
    viewer = world[viewer]
    assert profile_service.can_see_photo(viewer.account, viewer, world[target]) is allowed


@pytest.mark.parametrize(
    ("viewer", "target", "allowed"),
    [
        ("anne", "bruno", True),  # même compte, aucun groupe commun (Q4)
        ("bruno", "anne", True),
        ("chu", "bruno", True),  # ChuTeam en commun
        ("chu", "anne", False),  # anne n'a pas de groupe : le compte ne s'étend pas aux autres
        ("anne", "chu", False),  # ni dans l'autre sens
    ],
)
def test_same_account_sees_each_other(world, duo, viewer, target, allowed):
    profiles = {**world, **duo}
    viewer = profiles[viewer]
    assert profile_service.can_see_photo(viewer.account, viewer, profiles[target]) is allowed


@pytest.mark.parametrize(
    ("account_of", "target", "allowed"),
    [
        ("anne", "anne", True),  # ses propres profils : oui
        ("anne", "bruno", True),
        ("admin", "fam", True),  # l'admin : oui, même sans profil choisi
        ("multi", "fam", False),  # groupe commun… mais aucun profil choisi pour le prouver
    ],
)
def test_without_a_chosen_profile_only_account_rules_apply(world, duo, account_of, target, allowed):
    profiles = {**world, **duo}
    account = profiles[account_of].account
    assert profile_service.can_see_photo(account, None, profiles[target]) is allowed


def test_deactivated_profile_keeps_a_visible_photo(db_session, world):
    # P1 : la désactivation est réversible et garde tout, photo comprise.
    account_service.deactivate_profile(db_session, world["fam"])
    multi = world["multi"]
    assert profile_service.can_see_photo(multi.account, multi, world["fam"])


def test_photo_url_changes_with_the_photo(db_session, world):
    fam = world["fam"]
    assert profile_service.photo_url(fam) is None  # pas de photo, pas d'adresse
    first = profile_service.photo_url(profile_service.set_profile_photo(db_session, fam, _jpeg()))
    second = profile_service.photo_url(profile_service.set_profile_photo(db_session, fam, _jpeg()))
    _assert_photo_url(first, fam.id)
    _assert_photo_url(second, fam.id)
    assert first != second  # nouvelle photo → nouvelle adresse → le navigateur recharge
    assert fam.photo_token not in second  # une empreinte, jamais le jeton


# --- Écritures (service) -------------------------------------------------------------------------


def test_set_replace_and_remove(db_session, world, media_dir):
    fam = world["fam"]
    first = profile_service.set_profile_photo(db_session, fam, _jpeg()).photo_token
    assert _files(media_dir) == [f"{first}.thumb.webp", f"{first}.webp"]
    with Image.open(media_path(MediaKind.PROFILE, first)) as photo:
        assert photo.size == (512, 512)  # carré recadré au centre (M4)

    second = profile_service.set_profile_photo(db_session, fam, _jpeg()).photo_token
    assert _files(media_dir) == [f"{second}.thumb.webp", f"{second}.webp"]  # l'ancienne est partie

    assert profile_service.remove_profile_photo(db_session, fam) is True
    assert fam.photo_token is None
    assert _files(media_dir) == []
    assert profile_service.remove_profile_photo(db_session, fam) is False


def test_system_profile_cannot_have_a_photo(db_session, system_account, media_dir):
    with pytest.raises(SystemAccountProtected):
        profile_service.set_profile_photo(db_session, system_account.profiles[0], _jpeg())
    assert _files(media_dir) == []


def test_failed_commit_removes_the_new_files(db_session, world, media_dir, monkeypatch):
    fam = world["fam"]
    old = profile_service.set_profile_photo(db_session, fam, _jpeg()).photo_token

    def failing_commit():
        raise RuntimeError("base indisponible")

    monkeypatch.setattr(db_session, "commit", failing_commit)
    with pytest.raises(RuntimeError):
        profile_service.set_profile_photo(db_session, fam, _jpeg())
    # (Base non relue : rollback de la transaction englobante des tests, cf. test_recipe_images.)
    assert _files(media_dir) == [f"{old}.thumb.webp", f"{old}.webp"]


def test_deactivation_keeps_the_photo_and_purge_removes_it(
    db_session, world, system_account, media_dir
):
    fam = world["fam"]
    profile_service.set_profile_photo(db_session, fam, _jpeg())
    account_service.deactivate_profile(db_session, fam)
    assert len(_files(media_dir)) == 2  # réversible : on garde

    account_service.purge_profile(db_session, fam, confirm=fam.display_name)
    assert _files(media_dir) == []  # irréversible : on efface


# --- Lecture contrôlée (API) ---------------------------------------------------------------------


def test_image_routes_are_not_async():
    for route in (
        profiles_router.set_my_photo,
        profiles_router.remove_my_photo,
        profiles_router.read_photo,
        profiles_router.read_photo_thumb,
        admin_router.set_profile_photo,
        admin_router.remove_profile_photo,
    ):
        assert not inspect.iscoroutinefunction(route), route.__name__


def test_my_photo_then_read_it(client, db_session, world, app_logs):
    _login(client, db_session, world["fam"])
    response = client.put("/api/v1/profiles/me/photo", files={"file": ("moi.jpg", _jpeg())})
    assert response.status_code == 200
    fam_id = world["fam"].id
    body = response.json()
    _assert_photo_url(body["photo_url"], fam_id)
    _assert_photo_url(body["thumbnail_url"], fam_id, thumb=True)
    assert len(_events(app_logs, "profile.photo_set")) == 1

    full = client.get(body["photo_url"])  # l'adresse reçue, `?v=` compris, fonctionne
    assert full.status_code == 200
    assert full.headers["content-type"] == "image/webp"
    assert full.headers["cache-control"] == "no-store"
    with Image.open(io.BytesIO(client.get(f"/api/v1/profiles/{fam_id}/photo/thumb").content)) as t:
        assert t.size == (128, 128)


@pytest.mark.parametrize(("viewer", "status"), [("multi", 200), ("admin", 200)])
def test_allowed_viewers_get_the_photo(client, db_session, world, viewer, status):
    profile_service.set_profile_photo(db_session, world["fam"], _jpeg())
    _login(client, db_session, world[viewer])
    assert client.get(f"/api/v1/profiles/{world['fam'].id}/photo").status_code == status


@pytest.mark.parametrize("viewer", ["chu", "lambda"])
def test_refusal_looks_exactly_like_absence(client, db_session, world, viewer, app_logs):
    profile_service.set_profile_photo(db_session, world["fam"], _jpeg())
    _login(client, db_session, world[viewer])

    refused = client.get(f"/api/v1/profiles/{world['fam'].id}/photo")
    absent = client.get(f"/api/v1/profiles/{world['multi'].id}/photo")  # multi n'a pas de photo
    unknown = client.get("/api/v1/profiles/9999/photo")
    assert refused.status_code == absent.status_code == unknown.status_code == 404
    assert refused.json() == absent.json() == unknown.json()

    # Seul le vrai refus est journalisé (une absence n'est pas suspecte).
    (forbidden,) = _events(app_logs, "profile.photo_forbidden")
    assert forbidden.target_profile_id == world["fam"].id


def test_anonymous_cannot_read_a_photo(client, db_session, world):
    profile_service.set_profile_photo(db_session, world["fam"], _jpeg())
    assert client.get(f"/api/v1/profiles/{world['fam'].id}/photo").status_code == 401


def test_photos_readable_before_choosing_a_profile(client, db_session, world, duo):
    """Écran « Qui cuisine ? » : session ouverte, AUCUN profil choisi (compte multi-profils)."""
    for name in ("anne", "bruno"):
        profile_service.set_profile_photo(db_session, duo[name], _jpeg())
    profile_service.set_profile_photo(db_session, world["chu"], _jpeg())
    _login(client, db_session, duo["anne"])  # deux profils actifs : pas d'auto-sélection

    for name in ("anne", "bruno"):
        assert client.get(f"/api/v1/profiles/{duo[name].id}/photo/thumb").status_code == 200
    # Hors du compte : refusé, même si bruno partage ChuTeam avec chu (aucun profil choisi).
    assert client.get(f"/api/v1/profiles/{world['chu'].id}/photo").status_code == 404


def test_my_photo_still_requires_a_chosen_profile(client, db_session, duo, media_dir):
    _login(client, db_session, duo["anne"])  # aucun profil choisi
    response = client.put("/api/v1/profiles/me/photo", files={"file": ("moi.jpg", _jpeg())})
    assert response.status_code == 403
    assert response.json()["detail"]["code"] == "PROFILE_REQUIRED"
    assert client.delete("/api/v1/profiles/me/photo").status_code == 403
    assert _files(media_dir) == []


def test_same_account_reads_after_choosing_a_profile(client, db_session, world, duo):
    profile_service.set_profile_photo(db_session, duo["bruno"], _jpeg())
    _login(client, db_session, duo["anne"])
    client.post("/api/v1/auth/select-profile", json={"profile_id": duo["anne"].id})
    assert client.get(f"/api/v1/profiles/{duo['bruno'].id}/photo").status_code == 200


# --- Les profils vus par leur compte (sélection, session) : photo_url remplace avatar_url (Q3) --


def test_profile_list_and_session_carry_photo_addresses(client, db_session, duo):
    profile_service.set_profile_photo(db_session, duo["bruno"], _jpeg())
    _login(client, db_session, duo["anne"])

    listed = {p["display_name"]: p for p in client.get("/api/v1/auth/profiles").json()}
    assert set(listed["anne"]) == {"id", "display_name", "photo_url", "thumbnail_url"}
    assert listed["anne"]["photo_url"] is None  # pas de photo → l'initiale, côté front
    _assert_photo_url(listed["bruno"]["photo_url"], duo["bruno"].id)
    _assert_photo_url(listed["bruno"]["thumbnail_url"], duo["bruno"].id, thumb=True)

    selected = client.post("/api/v1/auth/select-profile", json={"profile_id": duo["bruno"].id})
    assert selected.json() == listed["bruno"]
    assert client.get("/api/v1/auth/me").json()["profile"] == listed["bruno"]


def test_my_photo_rejected(client, db_session, world, app_logs, media_dir):
    _login(client, db_session, world["fam"])
    response = client.put(
        "/api/v1/profiles/me/photo", files={"file": ("x.svg", b"<svg/>", "image/svg+xml")}
    )
    assert response.status_code == 422
    (rejected,) = _events(app_logs, "profile.photo_rejected")
    assert rejected.reason == "unsupported"
    assert _files(media_dir) == []


def test_remove_my_photo(client, db_session, world, app_logs, media_dir):
    profile_service.set_profile_photo(db_session, world["fam"], _jpeg())
    _login(client, db_session, world["fam"])
    assert client.delete("/api/v1/profiles/me/photo").status_code == 204
    assert client.delete("/api/v1/profiles/me/photo").status_code == 204  # rien à retirer
    assert len(_events(app_logs, "profile.photo_removed")) == 1
    assert _files(media_dir) == []


# --- Fiche « auteur » des recettes ---------------------------------------------------------------


@pytest.fixture
def fam_recipe(db_session, world):
    """Une recette « Tous » écrite par fam, qui a une photo."""
    profile_service.set_profile_photo(db_session, world["fam"], _jpeg())
    recipe = Recipe(title="Far breton", instructions="…", owner_id=world["fam"].id)
    recipe.visible_to_all = True
    db_session.add(recipe)
    db_session.commit()
    return recipe


@pytest.mark.parametrize(
    ("viewer", "with_photo"), [("multi", True), ("admin", True), ("chu", False), ("lambda", False)]
)
def test_author_photo_only_for_those_allowed(
    client, db_session, world, fam_recipe, viewer, with_photo
):
    _login(client, db_session, world[viewer])
    author = client.get(f"/api/v1/recipes/{fam_recipe.id}").json()["author"]
    fam_id = world["fam"].id
    assert author["id"] == fam_id
    assert author["display_name"] == world["fam"].display_name  # le nom : TOUJOURS
    if with_photo:
        _assert_photo_url(author["photo_url"], fam_id)
        _assert_photo_url(author["thumbnail_url"], fam_id, thumb=True)
    else:
        assert author["photo_url"] is None
        assert author["thumbnail_url"] is None


def test_author_photo_for_the_same_account(client, db_session, duo):
    """Q4 côté fiche auteur : la même règle, donc le même élargissement."""
    profile_service.set_profile_photo(db_session, duo["bruno"], _jpeg())
    recipe = Recipe(title="Kouign", instructions="…", owner_id=duo["bruno"].id, visible_to_all=True)
    db_session.add(recipe)
    db_session.commit()
    _login(client, db_session, duo["anne"])
    client.post("/api/v1/auth/select-profile", json={"profile_id": duo["anne"].id})
    author = client.get(f"/api/v1/recipes/{recipe.id}").json()["author"]
    _assert_photo_url(author["photo_url"], duo["bruno"].id)  # anne n'a aucun groupe


def test_author_without_photo(client, db_session, world):
    _login(client, db_session, world["auteur"])
    tous = db_session.scalar(select(Recipe).where(Recipe.title == "tous"))
    author = client.get(f"/api/v1/recipes/{tous.id}").json()["author"]
    assert author == {
        "id": world["auteur"].id,
        "display_name": world["auteur"].display_name,
        "photo_url": None,
        "thumbnail_url": None,
    }


def test_recipe_list_does_not_query_once_per_recipe(client, db_session, world):
    """Piège « N+1 » : les requêtes sur les AUTEURS (profils, groupes) ne doivent pas grandir
    avec le nombre d'auteurs. (Ingrédients et audience, eux, sont encore chargés recette par
    recette : dette antérieure à 4d, notée, sans effet à l'échelle familiale.)"""
    _login(client, db_session, world["multi"])

    def count_queries():
        db_session.expire_all()  # sinon la session des tests a déjà tout en mémoire
        statements = []
        listener = lambda *args: statements.append(args[2])  # noqa: E731
        connection = db_session.get_bind()  # la connexion partagée par les tests et l'API
        event.listen(connection, "before_cursor_execute", listener)
        try:
            assert client.get("/api/v1/recipes/").status_code == 200
        finally:
            event.remove(connection, "before_cursor_execute", listener)
        return sum(1 for sql in statements if "profiles" in sql or "profile_groups" in sql)

    before = count_queries()
    # Quatre recettes « Tous » de plus, quatre AUTEURS différents, tous avec une photo :
    # sans chargement anticipé, chaque auteur et ses groupes coûteraient des requêtes en plus.
    for name in ("fam", "chu", "lambda", "auteur"):
        profile_service.set_profile_photo(db_session, world[name], _jpeg((64, 64)))
        db_session.add(
            Recipe(title=name, instructions="…", owner_id=world[name].id, visible_to_all=True)
        )
    db_session.commit()
    assert count_queries() == before


# --- Admin --------------------------------------------------------------------------------------


def test_admin_sets_and_removes_a_photo(client, db_session, world, app_logs, media_dir):
    _login(client, db_session, world["admin"])
    fam_id = world["fam"].id

    response = client.put(
        f"/api/v1/admin/profiles/{fam_id}/photo", files={"file": ("p.jpg", _jpeg())}
    )
    assert response.status_code == 200
    _assert_photo_url(response.json()["photo_url"], fam_id)
    _assert_photo_url(response.json()["thumbnail_url"], fam_id, thumb=True)
    (audit,) = _events(app_logs, "admin.profile_photo_set")
    assert audit.target_profile_id == fam_id
    assert audit.actor_account_id == world["admin"].account_id

    inventory = client.get("/api/v1/admin/inventory").json()
    entries = {p["id"]: p for a in inventory["accounts"] for p in a["profiles"]}
    _assert_photo_url(entries[fam_id]["photo_url"], fam_id)
    _assert_photo_url(entries[fam_id]["thumbnail_url"], fam_id, thumb=True)
    assert entries[world["chu"].id]["photo_url"] is None
    assert entries[world["chu"].id]["thumbnail_url"] is None

    response = client.delete(f"/api/v1/admin/profiles/{fam_id}/photo")
    assert response.status_code == 200
    assert response.json()["photo_url"] is None
    assert response.json()["thumbnail_url"] is None
    assert len(_events(app_logs, "admin.profile_photo_removed")) == 1
    assert _files(media_dir) == []


def test_admin_cannot_give_a_photo_to_system(client, db_session, world, system_account, app_logs):
    _login(client, db_session, world["admin"])
    system_id = system_account.profiles[0].id
    response = client.put(
        f"/api/v1/admin/profiles/{system_id}/photo", files={"file": ("p.jpg", _jpeg())}
    )
    assert response.status_code == 409
    (refused,) = _events(app_logs, "admin.action_refused")
    assert refused.action == "profile_photo_set"


def test_admin_photo_too_large_is_413(client, db_session, world, monkeypatch):
    _login(client, db_session, world["admin"])
    monkeypatch.setattr(media_service, "MAX_UPLOAD_BYTES", 1000)
    response = client.put(
        f"/api/v1/admin/profiles/{world['fam'].id}/photo",
        files={"file": ("p.jpg", _jpeg((1200, 900)))},
    )
    assert response.status_code == 413


def test_public_address_never_exists_for_a_profile_photo(db_session, world):
    token = profile_service.set_profile_photo(db_session, world["fam"], _jpeg()).photo_token
    with pytest.raises(ValueError):
        media_service.public_url(MediaKind.PROFILE, token)
    assert media_path(MediaKind.PROFILE, token, Variant.THUMB).exists()

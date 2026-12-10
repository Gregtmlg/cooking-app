"""Image de couverture des recettes (T4d J2) : droits, cycle de vie des fichiers, API, journal.

Deux niveaux, comme ailleurs : le SERVICE (monde `world` : droits et fichiers) puis l'API
(client connecté : envoi multipart, codes HTTP, réponses, événements journalisés).
"""

import inspect
import io

import pytest
from PIL import Image
from sqlalchemy import select

from app.api.v1 import recipes as recipes_router
from app.models.recipe import Recipe
from app.services import media_service, recipe_service
from app.services.media_service import MediaKind, UnsupportedImage, Variant, media_path
from app.services.recipe_service import RecipeEditForbidden


def _jpeg(size=(640, 480), color=(200, 40, 40)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, "JPEG")
    return buffer.getvalue()


def _recipe(db_session, title) -> Recipe:
    return db_session.scalar(select(Recipe).where(Recipe.title == title))


def _files(media_dir) -> list[str]:
    folder = media_dir / "recipes"
    return sorted(p.name for p in folder.iterdir()) if folder.exists() else []


def _both_files_exist(token) -> bool:
    return all(media_path(MediaKind.RECIPE, token, v).exists() for v in Variant)


# --- Service : qui peut, et ce qui arrive aux fichiers ---------------------------------------


@pytest.mark.parametrize("who", ["auteur", "admin"])
def test_owner_or_admin_sets_an_image(db_session, world, who):
    famille = _recipe(db_session, "famille")
    recipe = recipe_service.set_recipe_image(db_session, world[who], famille.id, _jpeg())
    assert recipe.image_token
    assert _both_files_exist(recipe.image_token)


def test_member_who_can_only_read_is_refused_and_nothing_is_written(db_session, world, media_dir):
    famille = _recipe(db_session, "famille")
    with pytest.raises(RecipeEditForbidden):
        recipe_service.set_recipe_image(db_session, world["fam"], famille.id, _jpeg())
    assert famille.image_token is None
    assert _files(media_dir) == []


def test_invisible_recipe_is_not_found_and_nothing_is_written(db_session, world, media_dir):
    famille = _recipe(db_session, "famille")
    assert recipe_service.set_recipe_image(db_session, world["lambda"], famille.id, _jpeg()) is None
    assert _files(media_dir) == []


def test_rights_are_checked_before_the_image_is_processed(db_session, world, monkeypatch):
    # Un profil sans droit ne doit coûter ni mémoire ni disque : le traitement n'est jamais appelé.
    called = []
    monkeypatch.setattr(media_service, "save_image", lambda *a: called.append(a))
    famille = _recipe(db_session, "famille")
    with pytest.raises(RecipeEditForbidden):
        recipe_service.set_recipe_image(db_session, world["fam"], famille.id, b"...")
    assert recipe_service.set_recipe_image(db_session, world["lambda"], famille.id, b"...") is None
    assert called == []


def test_replacing_deletes_the_old_files_after_commit(db_session, world):
    tous = _recipe(db_session, "tous")
    old = recipe_service.set_recipe_image(db_session, world["auteur"], tous.id, _jpeg()).image_token
    new = recipe_service.set_recipe_image(db_session, world["auteur"], tous.id, _jpeg()).image_token
    assert new != old
    assert _both_files_exist(new)
    assert not media_path(MediaKind.RECIPE, old).exists()
    assert not media_path(MediaKind.RECIPE, old, Variant.THUMB).exists()


def test_refused_image_changes_nothing(db_session, world, media_dir):
    tous = _recipe(db_session, "tous")
    token = recipe_service.set_recipe_image(
        db_session, world["auteur"], tous.id, _jpeg()
    ).image_token
    with pytest.raises(UnsupportedImage):
        recipe_service.set_recipe_image(db_session, world["auteur"], tous.id, b"<svg/>")
    db_session.refresh(tous)
    assert tous.image_token == token  # l'ancienne image est intacte…
    assert len(_files(media_dir)) == 2  # …et rien n'a été ajouté


def test_failed_commit_removes_the_new_files_and_keeps_the_old_image(
    db_session, world, media_dir, monkeypatch
):
    tous = _recipe(db_session, "tous")
    old = recipe_service.set_recipe_image(db_session, world["auteur"], tous.id, _jpeg()).image_token

    def failing_commit():
        raise RuntimeError("base indisponible")

    monkeypatch.setattr(db_session, "commit", failing_commit)
    with pytest.raises(RuntimeError):
        recipe_service.set_recipe_image(db_session, world["auteur"], tous.id, _jpeg())

    # Sur le disque : les fichiers de l'ancienne image, et eux seuls (les nouveaux sont partis).
    # (On ne relit pas la base : dans les tests, la session vit dans une transaction englobante
    # que le rollback du service annule tout entière, fixtures comprises.)
    assert _files(media_dir) == sorted([f"{old}.thumb.webp", f"{old}.webp"])


def test_remove_image(db_session, world, media_dir):
    tous = _recipe(db_session, "tous")
    recipe_service.set_recipe_image(db_session, world["auteur"], tous.id, _jpeg())
    assert recipe_service.remove_recipe_image(db_session, world["auteur"], tous.id) is True
    assert tous.image_token is None
    assert _files(media_dir) == []
    # Une seconde fois : rien à retirer, ce n'est pas une erreur.
    assert recipe_service.remove_recipe_image(db_session, world["auteur"], tous.id) is False


def test_remove_image_rights(db_session, world):
    famille = _recipe(db_session, "famille")
    with pytest.raises(RecipeEditForbidden):
        recipe_service.remove_recipe_image(db_session, world["fam"], famille.id)
    assert recipe_service.remove_recipe_image(db_session, world["lambda"], famille.id) is None


def test_deleting_the_recipe_deletes_its_image(db_session, world, media_dir):
    tous = _recipe(db_session, "tous")
    recipe_service.set_recipe_image(db_session, world["auteur"], tous.id, _jpeg())
    recipe_service.delete_recipe(db_session, world["auteur"], tous.id)
    assert _files(media_dir) == []


def test_cleanup_failure_does_not_fail_the_request(db_session, world, monkeypatch, app_logs):
    tous = _recipe(db_session, "tous")
    recipe_service.set_recipe_image(db_session, world["auteur"], tous.id, _jpeg())

    def failing_delete(kind, token):
        raise OSError("permission refusée")

    monkeypatch.setattr(media_service, "delete_image", failing_delete)
    assert recipe_service.remove_recipe_image(db_session, world["auteur"], tous.id) is True
    assert tous.image_token is None  # la base est à jour ; il reste un fichier orphelin
    assert [r for r in app_logs.records if r.getMessage() == "media.cleanup_failed"]


def test_public_url_exists_only_for_recipe_images():
    token = "A" * 22
    assert media_service.public_url(MediaKind.RECIPE, token) == f"/media/recipes/{token}.webp"
    assert (
        media_service.public_url(MediaKind.RECIPE, token, Variant.THUMB)
        == f"/media/recipes/{token}.thumb.webp"
    )
    with pytest.raises(ValueError):
        media_service.public_url(MediaKind.PROFILE, token)


# --- API --------------------------------------------------------------------------------------


@pytest.fixture
def own_recipe_id(auth_client):
    response = auth_client.post("/api/v1/recipes/", json={"title": "Tarte", "instructions": "…"})
    assert response.status_code == 201
    return response.json()["id"]


def _put(client, recipe_id, content=None, filename="photo.jpg", content_type="image/jpeg"):
    content = _jpeg() if content is None else content
    return client.put(
        f"/api/v1/recipes/{recipe_id}/image",
        files={"file": (filename, content, content_type)},
    )


def _events(app_logs, name):
    return [r for r in app_logs.records if r.getMessage() == name]


def test_image_routes_are_not_async():
    # Garde-fou : en `async def`, un traitement d'image bloquerait TOUT le site (cf. routeur).
    assert not inspect.iscoroutinefunction(recipes_router.set_recipe_image)
    assert not inspect.iscoroutinefunction(recipes_router.remove_recipe_image)


def test_api_upload_then_read(auth_client, own_recipe_id, app_logs):
    response = _put(auth_client, own_recipe_id)
    assert response.status_code == 200
    image = response.json()["image"]
    token = image["url"].removeprefix("/media/recipes/").removesuffix(".webp")
    assert image == {
        "url": f"/media/recipes/{token}.webp",
        "thumbnail_url": f"/media/recipes/{token}.thumb.webp",
    }
    assert _both_files_exist(token)

    # La liste et le détail renvoient les mêmes adresses.
    assert auth_client.get(f"/api/v1/recipes/{own_recipe_id}").json()["image"] == image
    listed = auth_client.get("/api/v1/recipes/").json()
    assert [r["image"] for r in listed if r["id"] == own_recipe_id] == [image]

    (event,) = _events(app_logs, "recipe.image_set")
    assert event.recipe_id == own_recipe_id
    assert event.size > 0


def test_api_recipe_without_image(auth_client, own_recipe_id):
    assert auth_client.get(f"/api/v1/recipes/{own_recipe_id}").json()["image"] is None


def test_api_unsupported_file_is_422_and_logged(auth_client, own_recipe_id, app_logs, media_dir):
    response = _put(auth_client, own_recipe_id, b"<svg/>", "dessin.svg", "image/svg+xml")
    assert response.status_code == 422
    (event,) = _events(app_logs, "recipe.image_rejected")
    assert event.reason == "unsupported"
    assert event.content_type == "image/svg+xml"
    assert _files(media_dir) == []


def test_api_too_large_is_413_and_logged(auth_client, own_recipe_id, app_logs, monkeypatch):
    monkeypatch.setattr(media_service, "MAX_UPLOAD_BYTES", 1000)
    response = _put(auth_client, own_recipe_id, _jpeg(size=(1200, 900)))
    assert response.status_code == 413
    (event,) = _events(app_logs, "recipe.image_rejected")
    assert event.reason == "too_large"
    assert event.size == 1001  # lecture bornée : jamais plus d'un octet au-delà de la limite


def test_api_unknown_recipe_is_404(auth_client):
    assert _put(auth_client, 9999).status_code == 404
    assert auth_client.delete("/api/v1/recipes/9999/image").status_code == 404


def test_api_someone_elses_recipe_is_403(
    client, db_session, account, another_account, own_recipe_id, app_logs
):
    db_session.get(Recipe, own_recipe_id).visible_to_all = True
    another_account.must_change_password = False
    db_session.commit()
    client.post("/api/v1/auth/login", json={"username": "Autre", "password": "motdepasse123"})

    assert _put(client, own_recipe_id).status_code == 403
    assert client.delete(f"/api/v1/recipes/{own_recipe_id}/image").status_code == 403
    assert len(_events(app_logs, "recipe.edit_forbidden")) == 2


def test_api_remove_image(auth_client, own_recipe_id, app_logs, media_dir):
    _put(auth_client, own_recipe_id)
    assert auth_client.delete(f"/api/v1/recipes/{own_recipe_id}/image").status_code == 204
    assert auth_client.get(f"/api/v1/recipes/{own_recipe_id}").json()["image"] is None
    assert _files(media_dir) == []
    # Deuxième retrait : 204 aussi, mais rien de journalisé (il n'y avait plus rien).
    assert auth_client.delete(f"/api/v1/recipes/{own_recipe_id}/image").status_code == 204
    assert len(_events(app_logs, "recipe.image_removed")) == 1


def test_api_requires_a_file(auth_client, own_recipe_id):
    assert auth_client.put(f"/api/v1/recipes/{own_recipe_id}/image").status_code == 422

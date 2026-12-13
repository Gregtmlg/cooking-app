"""Journal des actions sur les recettes (13/12/2026, décisions JR1–JR4).

Création, modification, suppression : des identifiants, l'audience après l'action, et le
titre seulement à la création et à la suppression. Jamais le contenu de la recette.
Les noms d'événements sont lus par le dashboard d'audit (homelab-infra) : figés.
"""

import json

from app.core.logging import JsonFormatter
from app.models.recipe import Recipe

RECIPES = "/api/v1/recipes"
CONTENT = {"description", "instructions", "ingredients", "prep_time", "cook_time", "servings"}


def _events(app_logs, name):
    return [r for r in app_logs.records if r.getMessage() == name]


def _create(client, **overrides):
    body = {
        "title": "Far breton",
        "description": "Secret de famille",
        "instructions": "Mélanger.\nCuire.",
        "visible_to_all": False,
        "audience": ["chuteam"],
        "ingredients": [{"ingredient_name": "farine", "quantity": 250, "unit": "g"}],
        **overrides,
    }
    response = client.post(f"{RECIPES}/", json=body)
    assert response.status_code == 201
    return response.json()


def test_created_is_logged_with_ids_title_and_audience(auth_client, account, app_logs):
    recipe = _create(auth_client)

    [event] = _events(app_logs, "recipe.created")
    profile_id = account.profiles[0].id
    assert event.recipe_id == recipe["id"]
    assert event.profile_id == profile_id
    assert event.owner_id == profile_id
    assert event.title == "Far breton"
    assert event.visible_to_all is False
    assert event.audience == ["chuteam"]
    assert event.levelname == "INFO"
    assert not CONTENT & set(vars(event))  # jamais le contenu de la recette


def test_updated_is_logged_with_new_audience_and_no_title(auth_client, account, app_logs):
    recipe = _create(auth_client)
    response = auth_client.patch(
        f"{RECIPES}/{recipe['id']}",
        json={"title": "Far aux pruneaux", "visible_to_all": True, "audience": []},
    )
    assert response.status_code == 200

    [event] = _events(app_logs, "recipe.updated")
    assert event.recipe_id == recipe["id"]
    assert event.profile_id == account.profiles[0].id
    assert event.visible_to_all is True
    assert event.audience == []
    assert not hasattr(event, "title")  # JR2 bis : titre à la création et à la suppression
    assert not CONTENT & set(vars(event))


def test_deleted_is_logged_with_title(auth_client, account, app_logs):
    recipe = _create(auth_client)
    assert auth_client.delete(f"{RECIPES}/{recipe['id']}").status_code == 204

    [event] = _events(app_logs, "recipe.deleted")
    assert event.recipe_id == recipe["id"]
    assert event.profile_id == account.profiles[0].id
    assert event.owner_id == account.profiles[0].id
    assert event.title == "Far breton"  # seule trace lisible : l'id ne renvoie plus à rien


def test_admin_moderation_shows_actor_different_from_owner(
    admin_client, db_session, account, app_logs
):
    """L'admin modifie la recette d'autrui : `profile_id` ≠ `owner_id` dans le journal."""
    owner = account.profiles[0]
    recipe = Recipe(title="De Louise", instructions="…", owner_id=owner.id)
    db_session.add(recipe)
    db_session.commit()

    response = admin_client.patch(f"{RECIPES}/{recipe.id}", json={"title": "Corrigé"})
    assert response.status_code == 200
    assert admin_client.delete(f"{RECIPES}/{recipe.id}").status_code == 204

    for name in ("recipe.updated", "recipe.deleted"):
        [event] = _events(app_logs, name)
        assert event.owner_id == owner.id
        assert event.profile_id != owner.id


def test_refused_or_missing_actions_log_no_success(auth_client, db_session, app_logs):
    """Un refus garde son propre événement (`*_forbidden`) ; jamais un faux succès."""
    from app.services.account_service import create_account

    other = create_account(db_session, username="Autre", password="motdepasse123")
    recipe = Recipe(title="D'un autre", instructions="…", owner_id=other.profiles[0].id)
    recipe.visible_to_all = True
    db_session.add(recipe)
    db_session.commit()

    assert auth_client.patch(f"{RECIPES}/{recipe.id}", json={"title": "x"}).status_code == 403
    assert auth_client.delete(f"{RECIPES}/{recipe.id}").status_code == 403
    assert auth_client.delete(f"{RECIPES}/9999").status_code == 404
    response = auth_client.post(
        f"{RECIPES}/", json={"title": "x", "instructions": "…", "audience": ["famille"]}
    )
    assert response.status_code in (403, 422)  # groupe dont Louise n'est pas membre

    for name in ("recipe.created", "recipe.updated", "recipe.deleted"):
        assert _events(app_logs, name) == []
    assert len(_events(app_logs, "recipe.edit_forbidden")) == 2


def test_event_line_is_valid_json(auth_client, app_logs):
    """L'audience est une LISTE : la ligne envoyée à Loki doit rester du JSON valide."""
    _create(auth_client)
    [event] = _events(app_logs, "recipe.created")
    line = json.loads(JsonFormatter().format(event))
    assert line["event"] == "recipe.created"
    assert line["audience"] == ["chuteam"]
    assert line["visible_to_all"] is False

"""Création de groupes depuis le back-office (13/12/2026, décisions GR1–GR7).

Un groupe créé suit les MÊMES règles que les autres (appartenance, audience, droits),
mais n'a ni thème ni marque : il ne change jamais le thème d'un profil.
"""

import pytest
from sqlalchemy import select
from typer.testing import CliRunner

from app import cli as cli_module
from app.models.group import Group
from app.models.recipe import Recipe
from app.services import group_service
from app.services.group_service import (
    GroupAlreadyExists,
    InvalidGroupName,
    NotInGroup,
    create_group,
    group_slug,
)
from app.services.recipe_service import get_recipes

ADMIN = "/api/v1/admin"

# ⚠️ Même table que frontend/src/pages/admin/format.test.js (aperçu de l'identifiant) :
# une règle modifiée d'un côté doit l'être de l'autre.
SLUG_CASES = [
    ("Cousins Bretons", "cousins-bretons"),
    ("Œufs & Cie", "oeufs-cie"),
    ("  Les   Copains  ", "les-copains"),
    ("Équipe n°2", "equipe-n-2"),
    ("Straße", "strasse"),
    ("Cousîns", "cousins"),
    ("!!!", ""),
]


def _events(app_logs, name):
    return [r for r in app_logs.records if r.getMessage() == name]


# --- Identifiant dérivé du nom (GR2) ---------------------------------------------------


@pytest.mark.parametrize(("name", "slug"), SLUG_CASES)
def test_group_slug(name, slug):
    assert group_slug(name) == slug


def test_create_group_has_no_theme_and_no_member(db_session):
    group = create_group(db_session, "  Cousins   Bretons ")
    assert (group.name, group.slug) == ("Cousins Bretons", "cousins-bretons")
    assert group.theme is None and group.brand_name is None
    assert group.profiles == []


# --- Refus (GR2, GR3) -------------------------------------------------------------------


@pytest.mark.parametrize("name", ["cousins", "COUSINS", "Cousîns", " Cousins "])
def test_same_slug_is_a_duplicate(db_session, name):
    create_group(db_session, "Cousins")
    with pytest.raises(GroupAlreadyExists):
        create_group(db_session, name)
    assert len(db_session.scalars(select(Group)).all()) == 1


@pytest.mark.parametrize("name", ["All", "private", "  PRIVATE "])
def test_reserved_slugs_are_refused(db_session, name):
    """« all » et « private » sont les clés de « Tous » et « Moi uniquement » dans le
    sélecteur d'audience du front : un groupe ne peut pas les porter."""
    with pytest.raises(InvalidGroupName):
        create_group(db_session, name)


@pytest.mark.parametrize("name", ["", "   ", "!!!", "x" * 51])
def test_invalid_names_are_refused(db_session, name):
    with pytest.raises(InvalidGroupName):
        create_group(db_session, name)


def test_name_of_maximal_length_is_accepted(db_session):
    assert create_group(db_session, "x" * 50).slug == "x" * 50


# --- Thème (GR4) : un groupe sans thème n'en donne jamais -------------------------------


def test_themeless_group_is_never_a_theme_option(db_session, world):
    cousins = create_group(db_session, "Cousins")
    world["fam"].groups.append(cousins)
    db_session.commit()

    assert [g.slug for g in group_service.theme_options(world["fam"])] == ["famille"]
    assert group_service.theme_for(world["fam"]).slug == "famille"
    with pytest.raises(NotInGroup):  # pas un thème possible, même pour un membre
        group_service.set_theme(db_session, world["fam"], "cousins")


def test_member_of_themeless_groups_only_stays_neutral(db_session, world):
    cousins = create_group(db_session, "Cousins")
    world["lambda"].groups.append(cousins)
    db_session.commit()

    assert group_service.theme_options(world["lambda"]) == []
    assert group_service.theme_for(world["lambda"]) is None


def test_session_shows_no_theme_picker_for_one_themed_group(auth_client, db_session, account):
    """Louise (chuteam) entre dans un groupe sans thème : un seul thème possible, donc
    pas de sélecteur (le front ne l'affiche qu'à partir de deux)."""
    cousins = create_group(db_session, "Cousins")
    account.profiles[0].groups.append(cousins)
    db_session.commit()

    data = auth_client.get("/api/v1/auth/me").json()
    assert data["theme"]["slug"] == "chuteam"
    assert [t["slug"] for t in data["theme_options"]] == ["chuteam"]


# --- Mêmes règles que les autres groupes (audience, appartenance) -----------------------


def test_new_group_works_as_an_audience(db_session, world):
    cousins = create_group(db_session, "Cousins")
    world["chu"].groups.append(cousins)
    db_session.commit()
    db_session.add(
        Recipe(title="cousins", instructions="…", owner_id=world["auteur"].id, audience=[cousins])
    )
    db_session.commit()

    def titles(who):
        return {r.title for r in get_recipes(db_session, world[who])}

    assert "cousins" in titles("chu")  # membre du nouveau groupe
    assert "cousins" not in titles("fam")  # pas membre
    assert "cousins" not in titles("lambda")
    assert "cousins" in titles("admin")  # l'admin voit tout


# --- Route admin (GR6, GR7) -------------------------------------------------------------


def test_admin_creates_group(admin_client, app_logs):
    r = admin_client.post(f"{ADMIN}/groups", json={"name": "Cousins Bretons"})
    assert r.status_code == 201
    assert r.json() == {"slug": "cousins-bretons", "name": "Cousins Bretons", "members": 0}

    events = _events(app_logs, "admin.group_created")
    assert len(events) == 1
    assert events[0].actor_username == "Admin"
    assert events[0].group == "cousins-bretons"
    assert events[0].group_name == "Cousins Bretons"
    assert isinstance(events[0].group_id, int)

    inventory = admin_client.get(f"{ADMIN}/inventory").json()
    assert "cousins-bretons" in [g["slug"] for g in inventory["groups"]]


def test_new_group_member_added_by_existing_route(admin_client, account):
    admin_client.post(f"{ADMIN}/groups", json={"name": "Cousins"})
    profile_id = account.profiles[0].id
    r = admin_client.put(f"{ADMIN}/profiles/{profile_id}/groups/cousins")
    assert r.status_code == 200
    assert r.json()["groups"] == ["chuteam", "cousins"]
    assert r.json()["theme"] == "chuteam"  # le thème ne change pas


def test_duplicate_is_409_and_logged(admin_client, app_logs):
    admin_client.post(f"{ADMIN}/groups", json={"name": "Cousins"})
    r = admin_client.post(f"{ADMIN}/groups", json={"name": "cousîns"})
    assert r.status_code == 409

    refused = _events(app_logs, "admin.action_refused")
    assert len(refused) == 1
    assert refused[0].action == "group_created"
    assert refused[0].group_name == "cousîns"
    assert len(_events(app_logs, "admin.group_created")) == 1  # le premier seulement


def test_reserved_name_is_422(admin_client):
    assert admin_client.post(f"{ADMIN}/groups", json={"name": "All"}).status_code == 422


def test_theme_cannot_be_set_from_the_web(admin_client, db_session):
    """Le contrat n'a qu'un nom : un thème envoyé en plus est refusé, pas ignoré."""
    r = admin_client.post(f"{ADMIN}/groups", json={"name": "Cousins", "theme": "famille"})
    assert r.status_code == 422
    assert db_session.scalar(select(Group).where(Group.slug == "cousins")) is None


# --- CLI (même service, principe 1) ---------------------------------------------------


def test_cli_create_group(db_session, monkeypatch):
    monkeypatch.setattr(cli_module, "SessionLocal", lambda: db_session)
    runner = CliRunner()

    result = runner.invoke(cli_module.cli, ["create-group", "--name", "Cousins Bretons"])
    assert result.exit_code == 0
    assert "« Cousins Bretons » créé (identifiant « cousins-bretons »)" in result.output
    group = db_session.scalar(select(Group).where(Group.slug == "cousins-bretons"))
    assert (group.name, group.theme) == ("Cousins Bretons", None)

    result = runner.invoke(cli_module.cli, ["create-group", "--name", "cousins bretons"])
    assert result.exit_code == 1
    assert "existe déjà" in result.output

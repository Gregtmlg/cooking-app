"""Accès aux visuels d'accueil par thème : règle (service) et verdict HTTP (route pour Nginx)."""

import pytest

from app.services import group_service

URL = "/api/v1/themes/{}/access"


# --- Règle unique ------------------------------------------------------------------


@pytest.mark.parametrize(
    ("who", "slug", "allowed"),
    [
        ("fam", "famille", True),
        ("fam", "chuteam", False),  # frontière de groupe
        ("chu", "chuteam", True),
        ("chu", "famille", False),
        ("multi", "famille", True),
        ("multi", "chuteam", True),
        ("lambda", "famille", False),  # sans groupe : aucun visuel de groupe
        ("admin", "famille", True),  # admin : tous pouvoirs
        ("admin", "chuteam", True),
        ("fam", "inconnu", False),  # slug inconnu : simple refus
    ],
)
def test_can_view_theme_assets(world, who, slug, allowed):
    assert group_service.can_view_theme_assets(world[who], slug) is allowed


# --- Verdict HTTP (ce que lit Nginx) -----------------------------------------------


def test_no_session_is_401(client):
    assert client.get(URL.format("chuteam")).status_code == 401


def test_member_gets_204_without_body(auth_client):
    # Louise (fixture `account`) est dans chuteam.
    response = auth_client.get(URL.format("chuteam"))
    assert response.status_code == 204
    assert response.content == b""


@pytest.mark.parametrize("slug", ["famille", "inconnu"])
def test_non_member_and_unknown_group_are_403(auth_client, slug):
    # Jamais 404 : Nginx transformerait tout code autre que 2xx/401/403 en erreur 500.
    assert auth_client.get(URL.format(slug)).status_code == 403


def test_provisional_password_is_403(client, account):
    client.post("/api/v1/auth/login", json={"username": "Louise", "password": "motdepasse123"})
    assert client.get(URL.format("chuteam")).status_code == 403


def test_refusal_is_logged(auth_client, app_logs):
    auth_client.get(URL.format("famille"))
    records = [r for r in app_logs.records if r.getMessage() == "theme.asset_forbidden"]
    assert len(records) == 1
    assert records[0].group_slug == "famille"


def test_access_granted_is_not_logged(auth_client, app_logs):
    auth_client.get(URL.format("chuteam"))
    assert not [r for r in app_logs.records if r.getMessage() == "theme.asset_forbidden"]

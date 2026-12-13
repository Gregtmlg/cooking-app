"""Durées de préparation et de cuisson (décision D5, 13/12/2026).

La base ne stocke que des MINUTES (le front affiche heures et minutes, et convertit avant
l'envoi). Le serveur refuse une durée négative à l'entrée ; il ne l'impose pas à la lecture.
"""

import pytest

from app.models.recipe import Recipe

PAYLOAD = {"title": "Bœuf bourguignon", "instructions": "Mijoter."}


@pytest.mark.parametrize("field", ["prep_time", "cook_time"])
def test_create_refuses_negative_duration(auth_client, field):
    response = auth_client.post("/api/v1/recipes/", json={**PAYLOAD, field: -1})
    assert response.status_code == 422


@pytest.mark.parametrize("field", ["prep_time", "cook_time"])
def test_update_refuses_negative_duration(auth_client, field):
    recipe_id = auth_client.post("/api/v1/recipes/", json=PAYLOAD).json()["id"]
    response = auth_client.patch(f"/api/v1/recipes/{recipe_id}", json={field: -30})
    assert response.status_code == 422


def test_zero_long_and_absent_durations_are_accepted(auth_client):
    # 0 = « pas de durée » côté front ; 180 = 3 h (au-delà de 90 min, affiché en heures).
    payload = {**PAYLOAD, "prep_time": 0, "cook_time": 180}
    response = auth_client.post("/api/v1/recipes/", json=payload)
    assert response.status_code == 201
    assert (response.json()["prep_time"], response.json()["cook_time"]) == (0, 180)
    response = auth_client.post("/api/v1/recipes/", json=PAYLOAD)
    assert (response.json()["prep_time"], response.json()["cook_time"]) == (None, None)


def test_legacy_negative_duration_stays_readable(auth_client, db_session):
    """La règle porte sur l'entrée : une recette ancienne déjà en base reste lisible."""
    recipe_id = auth_client.post("/api/v1/recipes/", json=PAYLOAD).json()["id"]
    db_session.get(Recipe, recipe_id).prep_time = -5
    db_session.commit()
    response = auth_client.get(f"/api/v1/recipes/{recipe_id}")
    assert response.status_code == 200
    assert response.json()["prep_time"] == -5

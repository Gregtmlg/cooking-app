"""Contrôle d'accès aux visuels d'accueil par thème.

Cette route n'est pas appelée par le front : c'est Nginx qui l'interroge (`auth_request`)
avant de servir un fichier de /themes/<slug>/. Elle ne renvoie aucun contenu, seulement
un verdict : 204 (servir), 401 (pas de session), 403 (refusé).

⚠️ Nginx n'accepte que 2xx, 401 et 403 d'une sous-requête : tout autre code (404, 422…)
devient une erreur 500 côté visiteur. D'où un 403 aussi pour un groupe inconnu.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.api.deps import CurrentProfile, get_current_profile, require_password_changed
from app.services import group_service

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/themes",
    tags=["themes"],
    # Mêmes portes que les routes métier : session, mot de passe définitif, profil choisi.
    dependencies=[Depends(require_password_changed), Depends(get_current_profile)],
)


@router.get("/{group_slug}/access", status_code=status.HTTP_204_NO_CONTENT)
def check_theme_access(group_slug: str, profile: CurrentProfile) -> Response:
    if not group_service.can_view_theme_assets(profile, group_slug):
        # Rare et jamais provoqué par l'interface (elle ne demande que le thème du profil) :
        # on le journalise, comme les autres refus d'audience.
        logger.warning(
            "theme.asset_forbidden",
            extra={"profile_id": profile.id, "group_slug": group_slug},
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Accès refusé.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Dossier `backend/` en dev, `/app` dans le conteneur : indépendant du dossier courant.
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "Cooking App"
    debug: bool = False
    database_url: str = "sqlite:///./cooking.db"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")
    # Cookie de session transmis uniquement sur HTTPS.
    # True par défaut (prod) ; surchargé à False en dev via .env si le cookie
    # ne se pose pas sur http://localhost.
    session_cookie_secure: bool = True
    log_level: str = "INFO"
    # Images envoyées (T4d) : DONNÉES de l'installation, jamais dans Git ni dans l'image.
    # Prod : /app/data/media = /srv/data/cooking/media (volume déjà monté).
    # Dev : backend/data/media (ignoré par Git).
    media_dir: Path = BACKEND_DIR / "data" / "media"


settings = Settings()

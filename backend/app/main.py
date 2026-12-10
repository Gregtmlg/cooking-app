from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin as admin_router
from app.api.v1 import auth as auth_router
from app.api.v1 import ingredients as ingredients_router
from app.api.v1 import profiles as profiles_router
from app.api.v1 import recipes as recipes_router
from app.api.v1 import themes as themes_router
from app.core.config import settings
from app.core.logging import configure_logging

configure_logging(settings.log_level)

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    debug=settings.debug,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],  # port par défaut de Vite
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok", "app": settings.app_name}


app.include_router(
    recipes_router.router,
    prefix="/api/v1",
)

app.include_router(
    ingredients_router.router,
    prefix="/api/v1",
)

app.include_router(
    auth_router.router,
    prefix="/api/v1",
)

app.include_router(admin_router.router, prefix="/api/v1")
app.include_router(themes_router.router, prefix="/api/v1")
app.include_router(profiles_router.router, prefix="/api/v1")

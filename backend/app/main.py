from fastapi import FastAPI

from app.config import Settings, settings as default_settings
from app.routers import health


def create_app(settings: Settings = default_settings) -> FastAPI:
    production = settings.is_production
    app = FastAPI(
        docs_url=None if production else "/docs",
        redoc_url=None if production else "/redoc",
        openapi_url=None if production else "/openapi.json",
    )
    app.include_router(health.router, prefix="/api")
    return app


app = create_app()

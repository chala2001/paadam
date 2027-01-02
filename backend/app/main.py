from fastapi import FastAPI

from app.config import Settings, settings as default_settings
from app.errors import add_error_handlers
from app.middleware import add_request_guards
from app.routers import auth, config, health, marks, me, notes, phone, presets, progress, push, sessions, setup, subjects, tasks, timetable, today, units


def create_app(settings: Settings = default_settings) -> FastAPI:
    production = settings.is_production
    app = FastAPI(
        docs_url=None if production else "/docs",
        redoc_url=None if production else "/redoc",
        openapi_url=None if production else "/openapi.json",
    )
    app.state.settings = settings
    add_error_handlers(app)
    add_request_guards(app)
    for module in (health, config, auth, marks, me, notes, phone, presets, progress, push, sessions, setup, subjects, tasks, timetable, today, units):
        app.include_router(module.router, prefix="/api")
    return app


app = create_app()

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import create_app
from tests.conftest import STRONG_SECRET, make_settings


def test_health_returns_ok(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True}


def test_health_works_with_unreachable_database():
    settings = make_settings(database_url="postgresql+psycopg://u:p@unreachable.invalid:5432/db")
    response = TestClient(create_app(settings)).get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True}


def test_docs_enabled_locally(client):
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200


def test_docs_disabled_in_production():
    settings = make_settings(env="production", session_secret=STRONG_SECRET)
    client = TestClient(create_app(settings))
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404
    assert client.get("/api/health").status_code == 200


def test_production_refuses_short_secret():
    with pytest.raises(ValidationError):
        make_settings(env="production", session_secret="short")

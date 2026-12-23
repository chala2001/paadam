import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

STRONG_SECRET = "x" * 48


def make_settings(**values) -> Settings:
    return Settings(_env_file=None, **values)


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(make_settings()))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.config import Settings, settings
from app.main import create_app
from app.models import Base
from app.ratelimit import reset_rate_limit

STRONG_SECRET = "x" * 48


def make_settings(**values) -> Settings:
    return Settings(_env_file=None, **values)


@pytest.fixture(autouse=True)
def clean_rate_limit():
    reset_rate_limit()
    yield
    reset_rate_limit()


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(make_settings()))


@pytest.fixture(scope="session")
def db_engine():
    test_url = settings.test_database_url
    if not test_url:
        pytest.fail("TEST_DATABASE_URL is not set")
    test = make_url(test_url)
    main = make_url(settings.database_url) if settings.database_url else None
    if main and (test.host, test.database) == (main.host, main.database):
        pytest.exit("TEST_DATABASE_URL points at the main database", returncode=2)
    engine = create_engine(test)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def db(db_engine):
    with Session(db_engine) as session:
        yield session
        session.rollback()
    tables = ", ".join(table.name for table in reversed(Base.metadata.sorted_tables))
    with db_engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))

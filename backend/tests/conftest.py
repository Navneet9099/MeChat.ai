import os
from collections.abc import AsyncIterator, Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401
import app.services.chat as chat_service
from app.config import settings
from app.database import Base, get_db
from app.dependencies import get_llm_provider
from app.llm.base import ChatTurn, LLMProvider
from app.main import app


def _resolve_test_database_url() -> str:
    """Resolve TEST_DATABASE_URL (or append _test to DATABASE_URL) and refuse non-_test DBs."""
    raw_url = os.environ.get("TEST_DATABASE_URL")
    if raw_url:
        url = make_url(raw_url)
    else:
        dev_url = make_url(settings.DATABASE_URL)
        if not dev_url.database:
            raise RuntimeError("DATABASE_URL must include a database name")
        url = dev_url.set(database=f"{dev_url.database}_test")

    if not url.database or not url.database.endswith("_test"):
        raise RuntimeError(
            f"Refusing to run tests against non-test database {url.database!r}; "
            "database name must end with '_test'."
        )
    return url.render_as_string(hide_password=False)


def _ensure_test_database_exists(test_db_url: str) -> None:
    """Create the *_test database automatically if it does not exist yet."""
    url = make_url(test_db_url)
    db_name = url.database
    assert db_name and db_name.endswith("_test")
    admin_url = url.set(database="postgres")
    admin_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    try:
        with admin_engine.connect() as conn:
            exists = conn.scalar(
                text("SELECT 1 FROM pg_database WHERE datname = :name"),
                {"name": db_name},
            )
            if not exists:
                conn.execute(text(f'CREATE DATABASE "{db_name}"'))
    finally:
        admin_engine.dispose()


TEST_DATABASE_URL = _resolve_test_database_url()
_ensure_test_database_exists(TEST_DATABASE_URL)

test_engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


class FakeSuccessProvider(LLMProvider):
    """Predictable fake LLM provider for offline streaming tests."""

    @property
    def model_name(self) -> str:
        return "fake-gemini-test"

    async def stream_chat(
        self,
        system_prompt: str,
        messages: list[ChatTurn],
    ) -> AsyncIterator[str]:
        yield "Hello "
        yield "from fake AI!"

    async def generate_title(self, user_message: str, assistant_reply: str) -> str:
        return "Fake Test Chat"


class FakeFailingProvider(LLMProvider):
    """Fake LLM provider that raises mid-stream to test SSE error handling."""

    @property
    def model_name(self) -> str:
        return "fake-gemini-failing"

    async def stream_chat(
        self,
        system_prompt: str,
        messages: list[ChatTurn],
    ) -> AsyncIterator[str]:
        yield "Partial "
        raise RuntimeError("Simulated 429 rate limit error")

    async def generate_title(self, user_message: str, assistant_reply: str) -> str:
        return "Should Not Be Used"


@pytest.fixture(scope="session", autouse=True)
def setup_test_schema() -> Generator[None, None, None]:
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


@pytest.fixture(autouse=True)
def clean_tables(monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    # Point the streaming service's SessionLocal at the test DB so nothing touches dev data.
    monkeypatch.setattr(chat_service, "SessionLocal", TestingSessionLocal)
    yield
    with test_engine.begin() as conn:
        conn.execute(text("TRUNCATE TABLE messages, conversations, users RESTART IDENTITY CASCADE"))


@pytest.fixture
def db_session() -> Generator[Session, None, None]:
    with TestingSessionLocal() as db:
        yield db


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        with TestingSessionLocal() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_llm_provider] = lambda: FakeSuccessProvider()
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def register_and_login(client: TestClient, email: str, password: str = "Password123!") -> str:
    reg = client.post("/auth/register", json={"email": email, "password": password})
    assert reg.status_code == 201
    login = client.post("/auth/login", data={"username": email, "password": password})
    assert login.status_code == 200
    return login.json()["access_token"]

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Resolve backend/.env relative to this file so settings load consistently
# regardless of which directory uvicorn or alembic is invoked from.
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    """Application configuration loaded from environment variables and backend/.env."""

    # Required database connection string (e.g. postgresql+psycopg://user:pass@host:5432/db)
    DATABASE_URL: str
    APP_NAME: str = "MeChat"

    # Required secret used to sign and verify JWTs; never hardcode a real key in source code.
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Gemini LLM configuration; GEMINI_API_KEY defaults to empty so unit tests run without a key.
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    MAX_CONTEXT_CHARS: int = 24000

    # Comma-separated frontend origins allowed to call the API from a browser.
    CORS_ORIGINS: str = "http://localhost:3000"

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )


# Single shared settings instance imported across the backend.
settings = Settings()

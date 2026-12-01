from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    """Request body for registering a new user account."""

    email: EmailStr
    # Enforce a reasonable length range to prevent empty passwords or DoS via huge inputs.
    password: str = Field(min_length=8, max_length=128)


class UserRead(BaseModel):
    """Public user representation returned by the API (never exposes password_hash)."""

    # Allow Pydantic to read attributes directly from SQLAlchemy ORM model instances.
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    created_at: datetime


class Token(BaseModel):
    """OAuth2 bearer token response returned on successful login."""

    access_token: str
    token_type: str

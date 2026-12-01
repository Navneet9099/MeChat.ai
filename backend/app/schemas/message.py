from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints


class MessageCreate(BaseModel):
    """Request body for sending a user message in a conversation."""

    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8000)]


class MessageRead(BaseModel):
    """Public message representation returned when reading a conversation's history."""

    # Allow Pydantic to read attributes directly from SQLAlchemy ORM model instances.
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: str
    content: str
    model: str | None
    created_at: datetime

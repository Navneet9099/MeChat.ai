from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator

# Single source of truth for supported conversation modes; DB stores this as a plain string.
ConversationMode = Literal["general", "english_corrector", "interview_coach"]

# Reusable title constraint: trims surrounding whitespace first, then enforces 1..100 chars.
TitleStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class ConversationCreate(BaseModel):
    """Request body for creating a new conversation owned by the current user."""

    title: TitleStr = "New chat"
    mode: ConversationMode = "general"


class ConversationUpdate(BaseModel):
    """Request body for updating a conversation's title, mode, or both."""

    title: TitleStr | None = None
    mode: ConversationMode | None = None

    @model_validator(mode="after")
    def validate_at_least_one_field(self) -> ConversationUpdate:
        """Ensure PATCH updates at least one field and never nulls out non-nullable columns."""
        if "title" in self.model_fields_set and self.title is None:
            raise ValueError("title cannot be null")
        if "mode" in self.model_fields_set and self.mode is None:
            raise ValueError("mode cannot be null")
        if self.title is None and self.mode is None:
            raise ValueError("At least one of 'title' or 'mode' must be provided")
        return self


class ConversationRead(BaseModel):
    """Public conversation representation returned by the API (never exposes user_id or messages)."""

    # Allow Pydantic to read attributes directly from SQLAlchemy ORM model instances.
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    mode: ConversationMode
    created_at: datetime
    updated_at: datetime

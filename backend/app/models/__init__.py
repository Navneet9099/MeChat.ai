# Import all ORM models here so Base.metadata registers every table for Alembic autogenerate.
from app.models.conversation import Conversation
from app.models.message import Message
from app.models.user import User

__all__ = ["User", "Conversation", "Message"]

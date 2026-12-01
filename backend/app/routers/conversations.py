from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, get_owned_conversation
from app.models.conversation import Conversation
from app.models.message import Message
from app.models.user import User
from app.schemas.conversation import ConversationCreate, ConversationRead, ConversationUpdate
from app.schemas.message import MessageRead

router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.post("", response_model=ConversationRead, status_code=status.HTTP_201_CREATED)
def create_conversation(
    conversation_in: ConversationCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Conversation:
    """Create a new conversation always owned by the authenticated user."""
    # Owner comes strictly from the verified JWT user, never from the request body.
    conversation = Conversation(
        user_id=current_user.id,
        title=conversation_in.title,
        mode=conversation_in.mode,
    )
    db.add(conversation)
    try:
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create conversation",
        ) from exc

    db.refresh(conversation)
    return conversation


@router.get("", response_model=list[ConversationRead])
def list_conversations(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Conversation]:
    """List the current user's conversations, newest-updated first, without loading messages."""
    # Query only Conversation rows for this user; id desc breaks ties when timestamps match.
    stmt = (
        select(Conversation)
        .where(Conversation.user_id == current_user.id)
        .order_by(Conversation.updated_at.desc(), Conversation.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(db.scalars(stmt).all())


@router.get("/{conversation_id}", response_model=ConversationRead)
def get_conversation(
    conversation: Annotated[Conversation, Depends(get_owned_conversation)],
) -> Conversation:
    """Return a single conversation if it belongs to the authenticated user."""
    return conversation


@router.patch("/{conversation_id}", response_model=ConversationRead)
def update_conversation(
    conversation_in: ConversationUpdate,
    conversation: Annotated[Conversation, Depends(get_owned_conversation)],
    db: Annotated[Session, Depends(get_db)],
) -> Conversation:
    """Rename or change the mode of a conversation owned by the authenticated user."""
    # Apply only fields explicitly included in the PATCH payload so omitted fields stay untouched.
    updates = conversation_in.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(conversation, field, value)

    try:
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update conversation",
        ) from exc

    db.refresh(conversation)
    return conversation


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation: Annotated[Conversation, Depends(get_owned_conversation)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    """Delete an owned conversation through the ORM so its messages cascade-delete."""
    # Using db.delete() invokes SQLAlchemy's delete-orphan cascade in addition to DB FK cascade.
    db.delete(conversation)
    try:
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not delete conversation",
        ) from exc


@router.get("/{conversation_id}/messages", response_model=list[MessageRead])
def list_conversation_messages(
    conversation: Annotated[Conversation, Depends(get_owned_conversation)],
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Message]:
    """Return paginated messages for an owned conversation in oldest-first chronological order."""
    # Query Message directly so SQL limit/offset apply without lazy-loading the full collection.
    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .limit(limit)
        .offset(offset)
    )
    return list(db.scalars(stmt).all())

import asyncio
import json
import logging
from collections.abc import AsyncIterator

from google.genai.errors import APIError
from sqlalchemy import func, select

from app.config import settings
from app.database import SessionLocal
from app.llm.base import ChatTurn, LLMProvider
from app.llm.history import build_conversation_history
from app.llm.prompts import SYSTEM_PROMPTS
from app.models.conversation import Conversation
from app.models.message import Message
from app.schemas.conversation import ConversationMode

logger = logging.getLogger(__name__)


def format_sse(event: str, data: dict[str, object]) -> str:
    """Format a single Server-Sent Event frame with single-line JSON data."""
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


def _friendly_error_message(exc: Exception) -> str:
    """Map technical provider exceptions to safe, user-facing error messages."""
    if isinstance(exc, APIError):
        code = getattr(exc, "code", None)
        if code == 429:
            return "The AI service is busy, please try again in a minute."
        if code in (401, 403):
            return "The AI service is currently unavailable due to a configuration error."
        if code == 400:
            return "The AI service could not process that request."
        return "The AI service encountered an error. Please try again."

    message = str(exc).lower()
    if "429" in message or "rate" in message or "quota" in message:
        return "The AI service is busy, please try again in a minute."
    if "api_key" in message or "not configured" in message or "permission" in message:
        return "The AI service is currently unavailable due to a configuration error."
    if "safety" in message or "blocked" in message:
        return "The response was blocked by safety filters."
    return "Failed to generate a response. Please try again."


def _save_user_message_and_prepare(
    conversation_id: int,
    user_content: str,
    max_chars: int,
) -> tuple[int, list[ChatTurn], bool]:
    """Persist the user message, bump updated_at, and build trimmed model history."""
    with SessionLocal() as db:
        user_msg = Message(
            conversation_id=conversation_id,
            role="user",
            content=user_content,
            model=None,
        )
        db.add(user_msg)

        # Explicitly bump updated_at because ORM onupdate only fires when Conversation itself changes.
        conversation = db.get(Conversation, conversation_id)
        should_generate_title = False
        if conversation is not None:
            conversation.updated_at = func.now()
            msg_count = len(
                list(
                    db.scalars(
                        select(Message.id)
                        .where(Message.conversation_id == conversation_id)
                        .limit(2)
                    ).all()
                )
            )
            # Only auto-title on the first exchange when the title is still the default.
            should_generate_title = conversation.title == "New chat" and msg_count == 0

        db.commit()
        db.refresh(user_msg)

        history = build_conversation_history(
            db=db,
            conversation_id=conversation_id,
            max_chars=max_chars,
        )
        return user_msg.id, history, should_generate_title


def _save_assistant_message(
    conversation_id: int,
    content: str,
    model: str,
    new_title: str | None = None,
) -> int:
    """Persist the assistant reply (and optional generated title) and bump updated_at."""
    with SessionLocal() as db:
        assistant_msg = Message(
            conversation_id=conversation_id,
            role="assistant",
            content=content,
            model=model,
        )
        db.add(assistant_msg)

        conversation = db.get(Conversation, conversation_id)
        if conversation is not None:
            conversation.updated_at = func.now()
            if new_title and conversation.title == "New chat":
                conversation.title = new_title

        db.commit()
        db.refresh(assistant_msg)
        return assistant_msg.id


async def stream_chat_events(
    conversation_id: int,
    mode: ConversationMode,
    user_content: str,
    provider: LLMProvider,
) -> AsyncIterator[str]:
    """Run the chat turn and yield SSE frames.

    Uses short-lived SessionLocal sessions via asyncio.to_thread inside the async
    generator because request-scoped get_db() sessions can close before streaming ends
    and synchronous SQLAlchemy calls would otherwise block the event loop.
    """
    user_msg_id, history, should_generate_title = await asyncio.to_thread(
        _save_user_message_and_prepare,
        conversation_id,
        user_content,
        settings.MAX_CONTEXT_CHARS,
    )
    system_prompt = SYSTEM_PROMPTS[mode]

    yield format_sse("start", {"user_message_id": user_msg_id})

    collected_chunks: list[str] = []
    try:
        async for chunk in provider.stream_chat(system_prompt=system_prompt, messages=history):
            collected_chunks.append(chunk)
            yield format_sse("token", {"text": chunk})
    except asyncio.CancelledError:
        # Client disconnected or clicked Stop: save any partial text gathered so far.
        partial = "".join(collected_chunks).strip()
        if partial:
            # Save synchronously in this cleanup path so cancellation does not abort the DB write.
            _save_assistant_message(
                conversation_id=conversation_id,
                content=partial,
                model=provider.model_name,
            )
        raise
    except Exception as exc:
        # Log only the exception type/status without secrets or message content.
        logger.warning(
            "LLM stream failed for conversation_id=%s (%s)",
            conversation_id,
            type(exc).__name__,
        )
        partial = "".join(collected_chunks).strip()
        if partial:
            await asyncio.to_thread(
                _save_assistant_message,
                conversation_id,
                partial,
                provider.model_name,
            )
        yield format_sse("error", {"message": _friendly_error_message(exc)})
        return

    full_reply = "".join(collected_chunks)
    generated_title: str | None = None
    if should_generate_title:
        try:
            candidate = await provider.generate_title(user_content, full_reply)
            generated_title = candidate or user_content[:40].strip()
        except Exception:
            # Never fail the chat response if title generation fails; fall back to a short prefix.
            generated_title = user_content[:40].strip()

    assistant_msg_id = await asyncio.to_thread(
        _save_assistant_message,
        conversation_id,
        full_reply,
        provider.model_name,
        generated_title,
    )

    if generated_title:
        yield format_sse("title", {"title": generated_title})

    yield format_sse(
        "done",
        {"message_id": assistant_msg_id, "model": provider.model_name},
    )

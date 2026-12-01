from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.llm.base import ChatTurn
from app.models.message import Message

# Cap how many rows we fetch from PostgreSQL so huge conversations never load the full table.
DEFAULT_DB_HISTORY_LIMIT = 200


def trim_and_normalize_history(
    turns: Sequence[ChatTurn],
    max_chars: int,
) -> list[ChatTurn]:
    """Trim oldest-first turns to fit max_chars while keeping the latest user turn and valid alternation."""
    if not turns:
        return []

    # Walk newest-to-oldest so recent context is preserved; always keep the latest message.
    kept_reversed: list[ChatTurn] = []
    used_chars = 0
    for idx, turn in enumerate(reversed(turns)):
        turn_len = len(turn.content)
        if idx == 0:
            kept_reversed.append(turn)
            used_chars += turn_len
            continue
        if used_chars + turn_len > max_chars:
            break
        kept_reversed.append(turn)
        used_chars += turn_len

    kept = list(reversed(kept_reversed))

    # Drop any leading assistant turn so the model always sees a user turn first.
    while kept and kept[0].role != "user":
        kept.pop(0)

    if not kept:
        return []

    # Merge consecutive turns with the same role (e.g., if a previous reply failed and left two user turns).
    merged: list[ChatTurn] = []
    for turn in kept:
        if merged and merged[-1].role == turn.role:
            merged[-1] = ChatTurn(
                role=turn.role,
                content=f"{merged[-1].content}\n\n{turn.content}",
            )
        else:
            merged.append(turn)

    return merged


def build_conversation_history(
    db: Session,
    conversation_id: int,
    max_chars: int,
    db_limit: int = DEFAULT_DB_HISTORY_LIMIT,
) -> list[ChatTurn]:
    """Load recent DB messages for a conversation and return trimmed, normalized ChatTurns."""
    # Fetch newest-first with LIMIT, then reverse so the model receives chronological order.
    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(db_limit)
    )
    recent_rows = list(db.scalars(stmt).all())
    recent_rows.reverse()

    raw_turns = [
        ChatTurn(
            role="assistant" if row.role == "assistant" else "user",
            content=row.content,
        )
        for row in recent_rows
    ]
    return trim_and_normalize_history(raw_turns, max_chars=max_chars)

from typing import get_args

from app.llm.base import ChatTurn
from app.llm.history import trim_and_normalize_history
from app.llm.prompts import SYSTEM_PROMPTS
from app.schemas.conversation import ConversationMode


def test_every_mode_has_non_empty_system_prompt() -> None:
    modes = set(get_args(ConversationMode))
    assert set(SYSTEM_PROMPTS.keys()) == modes
    for mode in modes:
        assert SYSTEM_PROMPTS[mode].strip()


def test_history_trimming_keeps_latest_user_turn_even_if_over_budget() -> None:
    turns = [
        ChatTurn(role="user", content="old message " + ("x" * 100)),
        ChatTurn(role="assistant", content="old reply " + ("y" * 100)),
        ChatTurn(role="user", content="latest " + ("z" * 400)),
    ]
    trimmed = trim_and_normalize_history(turns, max_chars=200)
    assert len(trimmed) == 1
    assert trimmed[0].role == "user"
    assert trimmed[0].content.startswith("latest ")


def test_history_drops_leading_assistant_and_merges_same_role() -> None:
    turns = [
        ChatTurn(role="assistant", content="orphan assistant"),
        ChatTurn(role="user", content="first"),
        ChatTurn(role="user", content="second"),
        ChatTurn(role="assistant", content="reply"),
    ]
    normalized = trim_and_normalize_history(turns, max_chars=10_000)
    assert [t.role for t in normalized] == ["user", "assistant"]
    assert "first" in normalized[0].content
    assert "second" in normalized[0].content

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True, slots=True)
class ChatTurn:
    """Normalized conversation turn passed to any LLM provider."""

    role: Literal["user", "assistant"]
    content: str


class LLMProvider(ABC):
    """Abstract interface for streaming chat completions and generating short titles."""

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Identifier of the underlying model (saved on assistant messages)."""

    @abstractmethod
    async def stream_chat(
        self,
        system_prompt: str,
        messages: list[ChatTurn],
    ) -> AsyncIterator[str]:
        """Yield assistant response text chunks for the given system prompt and history."""

    @abstractmethod
    async def generate_title(self, user_message: str, assistant_reply: str) -> str:
        """Generate a short conversation title (max 6 words, no quotes)."""

from collections.abc import AsyncIterator

from google import genai
from google.genai import types

from app.config import settings
from app.llm.base import ChatTurn, LLMProvider


class GeminiProvider(LLMProvider):
    """LLMProvider backed by the official Google Gen AI SDK (google-genai)."""

    def __init__(self, api_key: str | None = None, model: str | None = None) -> None:
        self._api_key = (api_key if api_key is not None else settings.GEMINI_API_KEY).strip()
        self._model = model or settings.GEMINI_MODEL
        # Reuse a single SDK client across requests instead of recreating HTTP pools per turn.
        self._client = genai.Client(api_key=self._api_key) if self._api_key else None

    @property
    def model_name(self) -> str:
        return self._model

    def _require_client(self) -> genai.Client:
        if self._client is None:
            raise RuntimeError("GEMINI_API_KEY is not configured")
        return self._client

    async def stream_chat(
        self,
        system_prompt: str,
        messages: list[ChatTurn],
    ) -> AsyncIterator[str]:
        """Stream assistant text chunks from Gemini using the async generate_content_stream API."""
        client = self._require_client()

        # Gemini expects role "model" for assistant turns and "user" for user turns.
        contents = [
            types.Content(
                role="model" if turn.role == "assistant" else "user",
                parts=[types.Part.from_text(text=turn.content)],
            )
            for turn in messages
        ]

        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
        )

        response_stream = await client.aio.models.generate_content_stream(
            model=self._model,
            contents=contents,
            config=config,
        )
        async for chunk in response_stream:
            if chunk.text:
                yield chunk.text

    async def generate_title(self, user_message: str, assistant_reply: str) -> str:
        """Generate a short conversation title (max 6 words, no quotes)."""
        client = self._require_client()
        prompt = (
            "Write a short, descriptive chat title (maximum 6 words, no quotes, no trailing punctuation) "
            "for this exchange.\n\n"
            f"User: {user_message[:500]}\n"
            f"Assistant: {assistant_reply[:500]}"
        )
        response = await client.aio.models.generate_content(
            model=self._model,
            contents=prompt,
        )
        raw_title = (response.text or "").strip().strip("\"'`")
        # Enforce at most 6 words and fit within the 100-character Conversation.title limit.
        words = raw_title.split()[:6]
        title = " ".join(words).strip()
        return title[:100]

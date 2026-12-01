from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.dependencies import get_llm_provider, get_owned_conversation
from app.llm.base import LLMProvider
from app.models.conversation import Conversation
from app.schemas.conversation import ConversationMode
from app.schemas.message import MessageCreate
from app.services.chat import stream_chat_events

router = APIRouter(prefix="/conversations", tags=["chat"])


@router.post("/{conversation_id}/messages")
async def send_message(
    body: MessageCreate,
    conversation: Annotated[Conversation, Depends(get_owned_conversation)],
    provider: Annotated[LLMProvider, Depends(get_llm_provider)],
) -> StreamingResponse:
    """Save the user message and stream the assistant reply over Server-Sent Events."""
    # Extract primitive values before returning StreamingResponse so the generator does not
    # depend on the request-scoped ORM session staying open.
    conversation_id = conversation.id
    mode: ConversationMode = conversation.mode  # type: ignore[assignment]

    return StreamingResponse(
        stream_chat_events(
            conversation_id=conversation_id,
            mode=mode,
            user_content=body.content,
            provider=provider,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )

# How MeChat Works (Architecture Walkthrough)

This guide explains how every layer of MeChat works together, written as a clear reference for code reviews and technical interviews.

---

## 1. Docker & PostgreSQL Networking

- In `docker-compose.yml`, three containers run on the same Docker bridge network: `postgres`, `backend`, and `frontend`.
- Inside Docker, `backend` reaches the database at hostname `postgres` (`postgresql+psycopg://...@postgres:5432/...`), overridden in `docker-compose.yml`'s `environment` section so `backend/.env` can still keep `localhost` for local development.
- The `frontend` container serves the Next.js app, **but the JavaScript runs in the user's browser on the host machine**. Therefore `NEXT_PUBLIC_API_URL` is passed as a Docker build `ARG` (`http://localhost:8000`) and baked into the client bundle at build time (`frontend/Dockerfile`).
- Database files live in the named volume `postgres_data`, so `docker compose restart` or `docker compose down && docker compose up -d` preserves all users, conversations, and messages.

## 2. Database Models & Alembic Migrations

- `backend/app/database.py` creates a synchronous SQLAlchemy 2.0 `engine` (`pool_pre_ping=True`), a `SessionLocal` factory, `Base` (`DeclarativeBase`), and `get_db()` which yields a session per request and closes it in `finally`.
- `backend/app/models/` defines three tables:
  - `users` (`User`): `id`, unique indexed `email`, `password_hash`, `created_at`.
  - `conversations` (`Conversation`): `id`, `user_id` FK (`ON DELETE CASCADE`), `title`, `mode`, `created_at`, `updated_at`.
  - `messages` (`Message`): `id`, `conversation_id` FK (`ON DELETE CASCADE`), `role` (with SQL `CHECK (role IN ('user', 'assistant'))`), `content`, `model`, `created_at`.
- `backend/alembic/env.py` imports `settings.DATABASE_URL` and `Base.metadata` (with `app.models` imported) so `alembic upgrade head` and `alembic check` stay in sync with the ORM models.

## 3. Authentication (`POST /auth/register`, `POST /auth/login`, `GET /auth/me`)

- `backend/app/security.py` uses `pwdlib` (`PasswordHash.recommended()`, Argon2id) to hash and verify passwords, and `PyJWT` to sign/verify HS256 JWTs containing `sub` (string user ID), `iat`, and `exp`.
- `backend/app/routers/auth.py`:
  - Normalizes emails (`strip().lower()`) before lookup/save and handles concurrent duplicate registrations via `IntegrityError` → `409 Conflict`.
  - Returns the exact same `401 Incorrect email or password` message for unknown emails and wrong passwords to prevent account enumeration.
- `backend/app/dependencies.py` defines `get_current_user`, which reads the `Authorization: Bearer <token>` header, decodes the JWT, loads the `User` row, and raises `401` if invalid or missing.

## 4. Ownership & Conversations API

- Every `/conversations` route depends on `get_current_user` (and routes with `{conversation_id}` depend on `get_owned_conversation` in `backend/app/dependencies.py`).
- `get_owned_conversation` queries `WHERE id = :conversation_id AND user_id = :current_user_id` in a single SQL statement. If no row matches, it returns `404 Conversation not found` (never `403`, so callers cannot probe whether another user's ID exists).
- `GET /conversations` queries only `Conversation` rows (no `messages` join/lazy-load), avoiding N+1 queries.

## 5. Streaming Flow: Gemini SDK → FastAPI SSE → React UI

1. **Request & Pre-Stream Validation (`backend/app/routers/chat.py`):**
   - `POST /conversations/{conversation_id}/messages` validates auth, ownership (`get_owned_conversation`), and `MessageCreate` (`1–8000` chars) *before* returning `StreamingResponse`. Invalid requests return standard HTTP `401`/`404`/`422` JSON errors.
2. **Short-Lived DB Sessions (`backend/app/services/chat.py`):**
   - Inside the `stream_chat_events` async generator, we do **not** reuse `get_db()` because FastAPI may close request-scoped dependencies before a long stream finishes. Instead, we open short-lived `SessionLocal()` contexts inside `asyncio.to_thread(...)` so synchronous psycopg calls do not block the async event loop.
3. **History Building (`backend/app/llm/history.py`):**
   - Fetches at most the latest 200 messages, trims from newest to oldest against `MAX_CONTEXT_CHARS` (always keeping the newest user message), drops any leading `assistant` turn, and merges consecutive same-role turns.
4. **Gemini Call (`backend/app/llm/gemini.py`):**
   - `GeminiProvider` reuses a single `google.genai.Client`, maps `"assistant"` → `"model"`, passes the mode's `SYSTEM_PROMPTS[mode]` via `GenerateContentConfig(system_instruction=...)`, and streams chunks with `client.aio.models.generate_content_stream(...)`.
5. **SSE Events & Abort/Error Handling:**
   - Emits `start`, `token` chunks, optional `title` (on the first exchange when title is `"New chat"`), and `done` (or `error` with a safe message).
   - If the user clicks **Stop** (`AbortController.abort()`), `asyncio.CancelledError` triggers saving any partial assistant text collected so far.

## 6. Frontend State & Continuity (`frontend/src/`)

- `AuthProvider.tsx` restores the session via `GET /auth/me` on mount using the JWT in `localStorage` (`src/lib/auth.ts`).
- `ChatProvider.tsx` lives in `app/chat/layout.tsx` (above both `/chat` and `/chat/[id]`). When a user sends the first message on `/chat`, `startNewChatAndSend` creates the conversation, starts the `fetch` + `ReadableStream` (`src/lib/stream.ts` + `src/lib/sse.ts`), and navigates to `/chat/[id]` without unmounting `ChatProvider`—so the stream continues uninterrupted.
- `MarkdownRenderer.tsx` renders assistant replies with `react-markdown`, `remark-gfm`, and `rehype-highlight`, with raw HTML disabled (no `dangerouslySetInnerHTML`) to prevent XSS.

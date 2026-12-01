# MeChat

MeChat is a full-stack AI chat application built with **FastAPI**, **PostgreSQL 16**, **Next.js (App Router + TypeScript + Tailwind)**, and the **Google Gen AI SDK (`google-genai`)**. Users can register, sign in with JWT authentication, organize conversations across multiple assistant modes, and receive live-streamed Markdown responses over Server-Sent Events (SSE).

## Features
- **Authentication:** Email/password registration and OAuth2 password login with Argon2id hashing (`pwdlib`) and HS256 JWTs (`PyJWT`).
- **Per-User Conversations:** Create, list, view, rename, mode-switch, and cascade-delete conversations scoped strictly to the authenticated owner (`404` on unowned IDs).
- **Live SSE Streaming:** Real-time token streaming from Gemini (`gemini-3.5-flash-lite`) with automatic first-exchange title generation, mid-stream abort persistence (`Stop` button), and safe error events.
- **Assistant Modes:** `general`, `english_corrector`, and `interview_coach`, each backed by a dedicated system prompt.
- **Modern Chat UI:** Responsive sidebar with mobile drawer, lazy conversation creation without interrupting active streams, syntax-highlighted Markdown code blocks with Copy buttons, and light/dark system theme support.
- **Containerized & Tested:** Multi-service Docker Compose stack (PostgreSQL + FastAPI + Next.js standalone), automated `pytest` suite against an isolated `*_test` database, `ruff`, and GitHub Actions CI.

## Tech Stack
- **Backend:** Python 3.14, FastAPI, Uvicorn, SQLAlchemy 2.0 (sync), Alembic, psycopg (v3), pydantic-settings, PyJWT, pwdlib[argon2], google-genai
- **Database:** PostgreSQL 16
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, react-markdown, remark-gfm, rehype-highlight
- **Tooling:** Docker & Docker Compose, pytest, ruff, ESLint, GitHub Actions

## Architecture

```mermaid
flowchart LR
    B["Browser (React / Next.js Client)"] -->|"HTTP / SSE (Bearer JWT)"| F["Next.js Frontend (:3000)"]
    B -->|"REST + SSE POST /conversations/:id/messages"| A["FastAPI Backend (:8000)"]
    A -->|"SQLAlchemy 2.0 / psycopg"| P[("PostgreSQL 16 (:5432)")]
    A -->|"Async streaming (google-genai)"| G["Google Gemini API"]
```

## Message Streaming & SSE Flow

1. The browser sends `POST /conversations/{conversation_id}/messages` with `Authorization: Bearer <token>` and `{"content": "..."}` using `fetch` + `ReadableStream` (not `EventSource`, which only supports `GET` without custom headers).
2. FastAPI validates authentication, ownership (`get_owned_conversation`), and payload length (`1–8000` chars) before opening the stream.
3. The server saves the user message, bumps `conversations.updated_at`, trims recent history to `MAX_CONTEXT_CHARS`, and emits:
   - `event: start` → `{"user_message_id": 12}`
   - `event: token` → `{"text": "..."}` (zero or more chunks)
   - `event: title` → `{"title": "..."}` (first exchange only, when title is `"New chat"`)
   - `event: done` → `{"message_id": 13, "model": "gemini-3.5-flash-lite"}`
   - `event: error` → `{"message": "..."}` (safe user-facing message on provider failure)

## Quick Start

### Option A: Run Everything with Docker Compose

1. **Copy environment templates and add your secrets:**
   ```powershell
   Copy-Item .env.example .env
   Copy-Item backend\.env.example backend\.env
   Copy-Item frontend\.env.example frontend\.env.local
   ```
   - Generate a `SECRET_KEY` and place it in `backend\.env`:
     ```powershell
     python -c "import secrets; print(secrets.token_hex(32))"
     ```
   - Add your `GEMINI_API_KEY=...` in `backend\.env`.

2. **Build and start all services:**
   ```powershell
   docker compose up --build -d
   docker compose ps
   ```

3. **Open the app:**
   - Frontend: `http://localhost:3000`
   - Backend API docs: `http://localhost:8000/docs`

### Option B: Local Development (Postgres in Docker, Backend & Frontend Locally)

1. **Copy environment templates** (same as Option A) and set `SECRET_KEY` and `GEMINI_API_KEY` in `backend\.env`.
2. **Start PostgreSQL:**
   ```powershell
   docker compose up -d postgres
   ```
3. **Run the backend:**
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   alembic upgrade head
   uvicorn app.main:app --reload
   ```
4. **Run the frontend (in a second terminal):**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

## Running Tests & Linting

### Backend (`backend\`)
```powershell
pip install -r requirements-dev.txt
ruff check .
pytest -v
```
Tests automatically target `<db>_test` (or `TEST_DATABASE_URL`) and refuse to run unless the database name ends with `_test`.

### Frontend (`frontend\`)
```powershell
npm run lint
npx tsc --noEmit
npm run build
```

## Environment Variables

| File | Variable | Purpose | Default / Example |
| :--- | :--- | :--- | :--- |
| `.env` | `POSTGRES_USER` | PostgreSQL username for Docker Compose | `mechat` |
| `.env` | `POSTGRES_PASSWORD` | PostgreSQL password for Docker Compose | `mechat_dev_password` |
| `.env` | `POSTGRES_DB` | PostgreSQL database name | `mechat` |
| `backend/.env` | `DATABASE_URL` | SQLAlchemy psycopg v3 connection string | `postgresql+psycopg://mechat:...@localhost:5432/mechat` |
| `backend/.env` | `APP_NAME` | FastAPI OpenAPI title | `MeChat` |
| `backend/.env` | `SECRET_KEY` | HS256 JWT signing secret *(required)* | *(64-char hex)* |
| `backend/.env` | `ALGORITHM` | JWT signing algorithm | `HS256` |
| `backend/.env` | `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT lifetime in minutes | `60` |
| `backend/.env` | `GEMINI_API_KEY` | Google AI Studio API key | *(empty in tests)* |
| `backend/.env` | `GEMINI_MODEL` | Gemini model ID | `gemini-3.5-flash-lite` |
| `backend/.env` | `MAX_CONTEXT_CHARS` | History character budget sent to Gemini | `24000` |
| `backend/.env` | `CORS_ORIGINS` | Comma-separated allowed browser origins | `http://localhost:3000` |
| `frontend/.env.local` | `NEXT_PUBLIC_API_URL` | Backend base URL baked into client bundle | `http://localhost:8000` |

## API Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | No | Liveness check (`{"status": "ok"}`) |
| `GET` | `/health/db` | No | Database connectivity check (`503` if unreachable) |
| `POST` | `/auth/register` | No | Register account (`201` / `409` on duplicate email) |
| `POST` | `/auth/login` | No | OAuth2 form login returning Bearer JWT (`401` generic error) |
| `GET` | `/auth/me` | Yes | Return current user profile |
| `POST` | `/conversations` | Yes | Create conversation (`201`) |
| `GET` | `/conversations` | Yes | List user's conversations (`updated_at` desc, paginated) |
| `GET` | `/conversations/{id}` | Yes | Fetch owned conversation (`404` if missing/unowned) |
| `PATCH` | `/conversations/{id}` | Yes | Rename or change mode (`422` if empty) |
| `DELETE` | `/conversations/{id}` | Yes | Delete owned conversation and cascade messages (`204`) |
| `GET` | `/conversations/{id}/messages` | Yes | List messages oldest-first (`limit` 1–500) |
| `POST` | `/conversations/{id}/messages` | Yes | Save user prompt & stream Gemini reply via SSE |

## Project Structure

```text
MeChat/
├── .github/workflows/ci.yml
├── .env.example
├── docker-compose.yml
├── README.md
├── docs/
│   ├── HOW_IT_WORKS.md
│   └── screenshots/
├── backend/
│   ├── Dockerfile
│   ├── pyproject.toml
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   ├── alembic/
│   ├── app/
│   │   ├── llm/
│   │   ├── models/
│   │   ├── routers/
│   │   ├── schemas/
│   │   └── services/
│   └── tests/
└── frontend/
    ├── Dockerfile
    ├── next.config.ts
    └── src/
        ├── app/
        ├── components/
        └── lib/
```

## Design Decisions & Trade-offs
- **Synchronous SQLAlchemy 2.0 + `asyncio.to_thread`:** Keeps ORM queries straightforward and predictable while offloading short DB writes inside the async SSE generator so other requests are not blocked.
- **SSE over WebSockets:** Chat replies are unidirectional server-to-client streams per request; SSE over `fetch` works cleanly with standard HTTP auth headers, proxies, and `AbortController` without WebSocket state management.
- **Direct `google-genai` SDK (no LangChain):** Avoids abstraction overhead and breaking wrapper updates while giving direct control over `system_instruction`, role mapping, and async streaming.
- **`localStorage` JWT vs. `httpOnly` Cookies:** Simplifies cross-origin API calls between `:3000` and `:8000` with `allow_credentials=False`, at the cost of requiring strict XSS hygiene (no raw HTML in Markdown).
- **Short-lived JWTs without Refresh Tokens:** Keeps Phase 2 auth simple and stateless; users re-authenticate after `ACCESS_TOKEN_EXPIRE_MINUTES`.
- **Character-budget History Trimming:** Avoids tokenizer dependencies by estimating context size in characters (`MAX_CONTEXT_CHARS`), always preserving the latest user turn and valid role alternation.

## Known Limitations & Future Work
- No refresh tokens, password reset, or email verification yet.
- No rate limiting on auth or streaming endpoints.
- No file uploads, image inputs, or multi-provider model switcher.

## Screenshots

- Login & Registration: `docs/screenshots/auth.png` *(add screenshot after running locally)*
- Chat Streaming UI: `docs/screenshots/chat.png` *(add screenshot after running locally)*

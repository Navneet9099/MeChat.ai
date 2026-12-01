from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.routers.auth import router as auth_router
from app.routers.chat import router as chat_router
from app.routers.conversations import router as conversations_router

app = FastAPI(title=settings.APP_NAME)

# Allow the Next.js frontend origin(s) to send Bearer tokens; credentials=False because we do not use cookies.
allowed_origins = [origin.strip() for origin in settings.CORS_ORIGINS.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth_router)
app.include_router(conversations_router)
app.include_router(chat_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Basic liveness endpoint confirming the API process is running."""
    return {"status": "ok"}


@app.get("/health/db")
def database_health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    """Readiness endpoint that verifies PostgreSQL connectivity via a lightweight query."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        # Return 503 Service Unavailable when the database cannot be reached.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is unreachable",
        ) from exc

    return {"status": "ok", "database": "connected"}

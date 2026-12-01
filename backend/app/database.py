from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

# pool_pre_ping tests connections before use so stale DB connections are recycled automatically.
engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)

# Session factory bound to the synchronous engine; each request gets its own Session.
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base class that all SQLAlchemy 2.0 ORM models inherit from."""


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and always close it afterward."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

import os
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base

# 1. Clean your DATABASE_URL if it contains '?sslmode=require'
DATABASE_URL = os.getenv("DATABASE_URL")

if DATABASE_URL:
    DATABASE_URL = DATABASE_URL.strip().strip('"').strip("'")
    # Accept Neon's plain postgresql:// / postgres:// URLs; asyncio needs the asyncpg driver
    for prefix in ("postgresql://", "postgres://"):
        if DATABASE_URL.startswith(prefix):
            DATABASE_URL = "postgresql+asyncpg://" + DATABASE_URL[len(prefix):]
    # asyncpg rejects sslmode / channel_binding query params; SSL is set via connect_args below
    DATABASE_URL = DATABASE_URL.split("?")[0]

# 2. Configure the async engine properly
engine = create_async_engine(
    DATABASE_URL,
    echo=True,
    connect_args={
        "ssl": "require"  # <-- This is how asyncpg prefers SSL handles!
    }
)

# 3. Session and Base boilerplate remain identical
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False
)

Base = declarative_base()

async def get_db_context():
    """Asynchronous context manager yielding scoped database connection loops."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
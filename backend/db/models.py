from __future__ import annotations

import datetime as dt
import uuid

from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class LevelRecord(Base):
    __tablename__ = "levels"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    difficulty_tier: Mapped[str] = mapped_column(String(32), default="medium")
    capacity: Mapped[int] = mapped_column(Integer, default=4)
    tubes_json: Mapped[str] = mapped_column(Text, nullable=False)
    mystery_json: Mapped[str] = mapped_column(Text, nullable=False)
    optimal_moves: Mapped[int] = mapped_column(Integer, default=0)
    ai_difficulty_score: Mapped[float] = mapped_column(Float, default=50.0)
    is_custom: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    owner_player_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime, default=lambda: dt.datetime.now(dt.timezone.utc)
    )


class PlaySessionRecord(Base):
    __tablename__ = "play_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    player_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    level_id: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    source: Mapped[str] = mapped_column(String(16), default="human", index=True)
    won: Mapped[bool] = mapped_column(Boolean, default=False)
    gave_up: Mapped[bool] = mapped_column(Boolean, default=False)
    deadlock_hit: Mapped[bool] = mapped_column(Boolean, default=False)
    moves_count: Mapped[int] = mapped_column(Integer, default=0)
    optimal_moves: Mapped[int] = mapped_column(Integer, default=0)
    duration_sec: Mapped[float] = mapped_column(Float, default=0.0)
    undo_count: Mapped[int] = mapped_column(Integer, default=0)
    restart_count: Mapped[int] = mapped_column(Integer, default=0)
    hint_count: Mapped[int] = mapped_column(Integer, default=0)
    extra_tube_used: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime, default=lambda: dt.datetime.now(dt.timezone.utc), index=True
    )

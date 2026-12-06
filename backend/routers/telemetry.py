from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.db.models import PlaySessionRecord
from backend.db.session import get_db

router = APIRouter(prefix="/api/telemetry", tags=["telemetry"])


class SessionTelemetryRequest(BaseModel):
    player_id: str = Field(..., min_length=1, max_length=64)
    level_id: int = Field(..., ge=1)
    won: bool
    gave_up: bool = False
    deadlock_hit: bool = False
    moves_count: int = Field(0, ge=0)
    optimal_moves: int = Field(0, ge=0)
    duration_sec: float = Field(0.0, ge=0.0)
    undo_count: int = Field(0, ge=0)
    restart_count: int = Field(0, ge=0)
    hint_count: int = Field(0, ge=0)
    extra_tube_used: int = Field(0, ge=0, le=5)


@router.post("/session")
def record_play_session(body: SessionTelemetryRequest, db: Session = Depends(get_db)) -> dict:
    rec = PlaySessionRecord(
        player_id=body.player_id,
        level_id=body.level_id,
        source="human",
        won=body.won,
        gave_up=body.gave_up,
        deadlock_hit=body.deadlock_hit,
        moves_count=body.moves_count,
        optimal_moves=body.optimal_moves,
        duration_sec=round(body.duration_sec, 1),
        undo_count=body.undo_count,
        restart_count=body.restart_count,
        hint_count=body.hint_count,
        extra_tube_used=body.extra_tube_used,
    )
    db.add(rec)
    db.commit()
    return {"recorded": True, "id": rec.id}

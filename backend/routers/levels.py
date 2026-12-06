from __future__ import annotations

import json
import random
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.ai.bots import compute_difficulty_score, run_bot_episode
from backend.ai.level_gen import auto_balance_level, generate_level
from backend.ai.solver import solve_astar
from backend.auth import require_admin
from backend.db.models import LevelRecord
from backend.db.session import get_db
from backend.engine.features import extract_structural_features
from backend.engine.watersort import CAPACITY, WaterSortState, validate_level

router = APIRouter(prefix="/api/levels", tags=["levels"])
MAX_CUSTOM_LEVELS_PER_PLAYER = 20


def serialize_level(rec: LevelRecord) -> dict[str, Any]:
    return {
        "id": rec.id,
        "name": rec.name,
        "difficulty_tier": rec.difficulty_tier,
        "capacity": rec.capacity,
        "tubes": json.loads(rec.tubes_json),
        "mystery_counts": json.loads(rec.mystery_json),
        "optimal_moves": rec.optimal_moves,
        "ai_difficulty_score": rec.ai_difficulty_score,
        "is_custom": rec.is_custom,
        "owner_player_id": rec.owner_player_id,
    }


class SaveLevelRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    difficulty_tier: str = "custom"
    capacity: int = CAPACITY
    tubes: list[list[int]]
    mystery_counts: list[int] | None = None
    owner_player_id: str = Field(..., min_length=1, max_length=64)


class GenerateLevelRequest(BaseModel):
    num_colors: int = Field(5, ge=3, le=10)
    empty_tubes: int = Field(2, ge=2, le=3)
    target_difficulty: Literal["easy", "medium", "hard", "expert"] = "medium"
    mystery_enabled: bool = False
    seed: int | None = None


class BoardPayload(BaseModel):
    tubes: list[list[int]]
    mystery_counts: list[int] | None = None
    capacity: int = CAPACITY


class BalanceLevelRequest(BoardPayload):
    target_score: float = Field(55.0, ge=10.0, le=95.0)
    max_iterations: int = Field(18, ge=5, le=40)


@router.get("")
def list_levels(
    player_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    query = db.query(LevelRecord)
    if player_id:
        query = query.filter(
            (LevelRecord.is_custom == False) | (LevelRecord.owner_player_id == player_id)  # noqa: E712
        )
    else:
        query = query.filter(LevelRecord.is_custom == False)  # noqa: E712
    records = query.order_by(LevelRecord.is_custom.asc(), LevelRecord.id.asc()).all()
    return [serialize_level(r) for r in records]


@router.get("/{level_id}")
def get_level(
    level_id: int,
    player_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rec = db.query(LevelRecord).filter_by(id=level_id).first()
    if rec is None or (rec.is_custom and rec.owner_player_id != player_id):
        raise HTTPException(status_code=404, detail="Level not found.")
    return serialize_level(rec)


@router.post("", dependencies=[Depends(require_admin)])
def save_custom_level(body: SaveLevelRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    errs = validate_level(body.tubes, body.mystery_counts, body.capacity)
    if errs:
        raise HTTPException(status_code=422, detail="; ".join(errs))

    existing_count = (
        db.query(LevelRecord)
        .filter_by(is_custom=True, owner_player_id=body.owner_player_id)
        .count()
    )
    if existing_count >= MAX_CUSTOM_LEVELS_PER_PLAYER:
        raise HTTPException(
            status_code=400,
            detail=f"Custom level limit reached ({MAX_CUSTOM_LEVELS_PER_PLAYER} per visitor).",
        )

    state = WaterSortState.from_lists(body.tubes, body.mystery_counts, body.capacity)
    res = solve_astar(state, max_nodes=25000, weighted_fallback=True)
    opt = len(res.moves) if res.solvable else 0
    rng = random.Random(42)
    eps = [run_bot_episode(state, "casual", rng) for _ in range(5)]
    c_win = sum(1 for e in eps if e.won) / len(eps)
    c_dead = sum(1 for e in eps if e.deadlock) / len(eps)
    feats = extract_structural_features(state)
    score = compute_difficulty_score(opt, c_win, c_dead, feats["mystery_ratio"], int(feats["num_colors"]))

    t_list, m_list = state.to_lists()
    rec = LevelRecord(
        name=body.name.strip(),
        difficulty_tier=body.difficulty_tier,
        capacity=body.capacity,
        tubes_json=json.dumps(t_list),
        mystery_json=json.dumps(m_list),
        optimal_moves=opt,
        ai_difficulty_score=score,
        is_custom=True,
        owner_player_id=body.owner_player_id,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return serialize_level(rec)


@router.delete("/{level_id}", dependencies=[Depends(require_admin)])
def delete_custom_level(
    level_id: int,
    player_id: str = Query(...),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rec = db.query(LevelRecord).filter_by(id=level_id, is_custom=True, owner_player_id=player_id).first()
    if rec is None:
        raise HTTPException(status_code=404, detail="Custom level not found for this player.")
    db.delete(rec)
    db.commit()
    return {"deleted": True, "id": level_id}


@router.post("/generate", dependencies=[Depends(require_admin)])
def api_generate_level(body: GenerateLevelRequest) -> dict[str, Any]:
    return generate_level(
        num_colors=body.num_colors,
        empty_tubes=body.empty_tubes,
        target_difficulty=body.target_difficulty,
        mystery_enabled=body.mystery_enabled,
        seed=body.seed,
    )


@router.post("/analyze", dependencies=[Depends(require_admin)])
def api_analyze_level(body: BoardPayload, request: Request) -> dict[str, Any]:
    errs = validate_level(body.tubes, body.mystery_counts, body.capacity)
    if errs:
        raise HTTPException(status_code=422, detail="; ".join(errs))

    state = WaterSortState.from_lists(body.tubes, body.mystery_counts, body.capacity)
    res = solve_astar(state, max_nodes=30000, weighted_fallback=True)
    feats = extract_structural_features(state)
    rng = random.Random(42)
    eps = [run_bot_episode(state, "casual", rng) for _ in range(6)]
    c_win = sum(1 for e in eps if e.won) / len(eps)
    c_dead = sum(1 for e in eps if e.deadlock) / len(eps)
    opt = len(res.moves) if res.solvable else 0
    score = (
        compute_difficulty_score(opt, c_win, c_dead, feats["mystery_ratio"], int(feats["num_colors"]))
        if res.solvable
        else 100.0
    )

    ml_pred = None
    level_predictor = getattr(request.app.state, "level_predictor", None)
    if level_predictor is not None:
        ml_pred = level_predictor.predict(
            state,
            bot_stats={
                "optimal_moves": opt if res.solvable else 35,
                "casual_win_rate": c_win,
                "casual_deadlock_rate": c_dead,
            },
        )

    return {
        "solvable": res.solvable,
        "solver_method": res.method,
        "solver_ms": res.elapsed_ms,
        "optimal_moves": opt,
        "difficulty_score": score,
        "casual_win_rate": round(c_win, 3),
        "casual_deadlock_rate": round(c_dead, 3),
        "structural_features": feats,
        "ml_prediction": ml_pred,
    }


@router.post("/balance", dependencies=[Depends(require_admin)])
def api_balance_level(body: BalanceLevelRequest) -> dict[str, Any]:
    errs = validate_level(body.tubes, body.mystery_counts, body.capacity)
    if errs:
        raise HTTPException(status_code=422, detail="; ".join(errs))
    state = WaterSortState.from_lists(body.tubes, body.mystery_counts, body.capacity)
    return auto_balance_level(state, target_score=body.target_score, max_iterations=body.max_iterations)

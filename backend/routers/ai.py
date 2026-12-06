from __future__ import annotations

import json
import random
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.ai.bots import (
    detect_difficulty_spikes,
    format_qa_report,
    run_bot_episode,
    run_playtest,
)
from backend.ai.solver import get_hint, solve_astar
from backend.auth import require_admin
from backend.config import ARTIFACTS_DIR
from backend.db.models import LevelRecord
from backend.db.session import get_db
from backend.engine.watersort import CAPACITY, WaterSortState, validate_level

router = APIRouter(prefix="/api/ai", tags=["ai"])


class BoardRequest(BaseModel):
    tubes: list[list[int]]
    mystery_counts: list[int] | None = None
    capacity: int = CAPACITY


class SolveRequest(BoardRequest):
    agent: Literal["astar", "ppo", "newbie", "casual", "pro"] = "astar"


class PlaytestRequest(BoardRequest):
    episodes_per_bot: int = Field(8, ge=1, le=50)
    seed: int = 42


class BatchQARequest(BaseModel):
    episodes_per_bot: int = Field(4, ge=1, le=20)
    include_ppo: bool = True


class ExportReportRequest(BaseModel):
    batch_result: dict[str, Any]
    format: Literal["csv", "json", "markdown"] = "markdown"


@router.post("/hint")
def api_hint(body: BoardRequest) -> dict[str, Any]:
    errs = validate_level(body.tubes, body.mystery_counts, body.capacity)
    if errs:
        raise HTTPException(status_code=422, detail="; ".join(errs))
    state = WaterSortState.from_lists(body.tubes, body.mystery_counts, body.capacity)
    if state.is_won():
        return {"move": None, "reason": "already_won"}
    move = get_hint(state)
    if move is None:
        return {"move": None, "reason": "deadlock"}
    return {"move": list(move), "reason": "optimal"}


@router.post("/solve", dependencies=[Depends(require_admin)])
def api_solve(body: SolveRequest, request: Request) -> dict[str, Any]:
    errs = validate_level(body.tubes, body.mystery_counts, body.capacity)
    if errs:
        raise HTTPException(status_code=422, detail="; ".join(errs))
    state = WaterSortState.from_lists(body.tubes, body.mystery_counts, body.capacity)
    if body.agent == "astar":
        res = solve_astar(state, max_nodes=40000, weighted_fallback=True)
        return {
            "agent": "astar",
            "solvable": res.solvable,
            "won": res.solvable,
            "moves": [list(m) for m in res.moves],
            "elapsed_ms": res.elapsed_ms,
            "method": res.method,
        }
    if body.agent == "ppo":
        ppo_agent = getattr(request.app.state, "ppo_agent", None)
        if ppo_agent is None:
            raise HTTPException(status_code=503, detail="PPO agent is not loaded.")
        res = ppo_agent.solve(state, max_steps=120, deterministic=True)
        return {
            "agent": "ppo",
            "solvable": res["won"],
            "won": res["won"],
            "deadlock": res["deadlock"],
            "moves": [list(m) for m in res["moves"]],
            "elapsed_ms": res["elapsed_ms"],
            "is_trained": res["is_trained"],
        }

    ep = run_bot_episode(state, body.agent, random.Random(42))
    return {
        "agent": body.agent,
        "solvable": ep.won,
        "won": ep.won,
        "deadlock": ep.deadlock,
        "moves": [list(m) for m in ep.moves],
        "elapsed_ms": 1.0,
    }


@router.post("/playtest", dependencies=[Depends(require_admin)])
def api_playtest(body: PlaytestRequest, request: Request) -> dict[str, Any]:
    errs = validate_level(body.tubes, body.mystery_counts, body.capacity)
    if errs:
        raise HTTPException(status_code=422, detail="; ".join(errs))
    state = WaterSortState.from_lists(body.tubes, body.mystery_counts, body.capacity)
    ppo_agent = getattr(request.app.state, "ppo_agent", None)
    return run_playtest(
        state,
        episodes_per_bot=body.episodes_per_bot,
        seed=body.seed,
        ppo_agent=ppo_agent,
    )


@router.post("/batch-qa", dependencies=[Depends(require_admin)])
def api_batch_qa(
    body: BatchQARequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    campaign = (
        db.query(LevelRecord)
        .filter_by(is_custom=False)
        .order_by(LevelRecord.id.asc())
        .all()
    )
    ppo_agent = getattr(request.app.state, "ppo_agent", None) if body.include_ppo else None
    summaries: list[dict[str, Any]] = []

    for lvl in campaign:
        state = WaterSortState.from_lists(
            json.loads(lvl.tubes_json),
            json.loads(lvl.mystery_json),
            lvl.capacity,
        )
        pt = run_playtest(
            state,
            episodes_per_bot=body.episodes_per_bot,
            seed=1000 + lvl.id,
            ppo_agent=ppo_agent,
        )
        summaries.append(
            {
                "level_id": lvl.id,
                "name": lvl.name,
                "difficulty_tier": lvl.difficulty_tier,
                "solvable": pt["solvable"],
                "optimal_moves": pt["optimal_moves"],
                "difficulty_score": pt["difficulty_score"],
                "newbie_win_rate": pt["bots"]["newbie"]["win_rate"],
                "casual_win_rate": pt["bots"]["casual"]["win_rate"],
                "pro_win_rate": pt["bots"]["pro"]["win_rate"],
                "ppo_win_rate": pt["bots"]["ppo"]["win_rate"] if "ppo" in pt["bots"] else None,
                "casual_deadlock_rate": pt["bots"]["casual"]["deadlock_rate"],
            }
        )

    spikes = detect_difficulty_spikes(summaries)
    return {
        "total_levels": len(summaries),
        "solvable_count": sum(1 for s in summaries if s["solvable"]),
        "avg_difficulty": round(sum(s["difficulty_score"] for s in summaries) / max(1, len(summaries)), 1),
        "spikes": spikes,
        "levels": summaries,
    }


@router.get("/ppo-metrics", dependencies=[Depends(require_admin)])
def api_ppo_metrics() -> dict[str, Any]:
    path = ARTIFACTS_DIR / "ppo_training_metrics.json"
    if not path.exists():
        return {"loaded": False, "history": []}
    return json.loads(path.read_text(encoding="utf-8"))


@router.post("/export-report", dependencies=[Depends(require_admin)])
def api_export_report(body: ExportReportRequest) -> PlainTextResponse:
    content = format_qa_report(body.batch_result, body.format)
    media_map = {"csv": "text/csv", "json": "application/json", "markdown": "text/markdown"}
    return PlainTextResponse(content=content, media_type=media_map[body.format])

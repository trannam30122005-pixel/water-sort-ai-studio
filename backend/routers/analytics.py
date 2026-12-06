from __future__ import annotations

from collections import defaultdict
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.auth import require_admin
from backend.db.models import LevelRecord, PlaySessionRecord
from backend.db.session import get_db

router = APIRouter(prefix="/api/analytics", tags=["analytics"], dependencies=[Depends(require_admin)])


@router.get("/overview")
def analytics_overview(
    source: Literal["all", "human", "synthetic"] = Query(default="all"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    campaign = (
        db.query(LevelRecord)
        .filter_by(is_custom=False)
        .order_by(LevelRecord.id.asc())
        .all()
    )
    lvl_map = {lvl.id: lvl for lvl in campaign}

    q = db.query(PlaySessionRecord)
    if source != "all":
        q = q.filter(PlaySessionRecord.source == source)
    sessions = q.all()

    total = len(sessions)
    if total == 0:
        return {
            "source": source,
            "summary": {
                "total_sessions": 0,
                "human_sessions": 0,
                "overall_win_rate": 0.0,
                "avg_moves_ratio": 0.0,
                "booster_trigger_rate": 0.0,
                "high_churn_risk_pct": 0.0,
                "ai_actual_r2": 0.0,
            },
            "level_funnel": [],
            "ai_vs_actual": [],
        }

    wins = sum(1 for s in sessions if s.won)
    human_cnt = sum(1 for s in sessions if s.source == "human")
    booster_cnt = sum(1 for s in sessions if s.extra_tube_used > 0)
    ratios = [s.moves_count / max(1, s.optimal_moves) for s in sessions if s.optimal_moves > 0]

    # Player-level simple risk estimate for KPI card
    player_stats: dict[str, list[bool]] = defaultdict(list)
    by_level: dict[int, list[PlaySessionRecord]] = defaultdict(list)
    for s in sessions:
        player_stats[s.player_id].append(s.won)
        by_level[s.level_id].append(s)

    at_risk_players = sum(
        1 for hist in player_stats.values() if len(hist) >= 2 and (sum(hist) / len(hist)) < 0.45
    )
    churn_risk_pct = round(at_risk_players / max(1, len(player_stats)), 3)

    funnel: list[dict[str, Any]] = []
    ai_vs_actual: list[dict[str, Any]] = []
    max_sessions = max((len(by_level[lid]) for lid in lvl_map), default=1) or 1

    prev_sessions: int | None = None
    for lvl in campaign:
        rows = by_level.get(lvl.id, [])
        if not rows:
            continue
        n = len(rows)
        l_win = sum(1 for r in rows if r.won) / n
        l_fail = 1.0 - l_win
        l_boost = sum(1 for r in rows if r.extra_tube_used > 0) / n
        l_dead = sum(1 for r in rows if r.deadlock_hit) / n
        drop_off = (
            round(max(0.0, (prev_sessions - n) / prev_sessions), 3)
            if (prev_sessions is not None and prev_sessions > 0)
            else 0.0
        )
        prev_sessions = n

        funnel.append(
            {
                "level_id": lvl.id,
                "name": lvl.name,
                "sessions": n,
                "reach_pct": round(n / max_sessions, 3),
                "drop_off_rate": drop_off,
                "win_rate": round(l_win, 3),
                "fail_rate": round(l_fail, 3),
                "booster_rate": round(l_boost, 3),
                "deadlock_rate": round(l_dead, 3),
                "ai_difficulty_score": lvl.ai_difficulty_score,
            }
        )
        ai_vs_actual.append(
            {
                "level_id": lvl.id,
                "name": lvl.name,
                "ai_difficulty_score": lvl.ai_difficulty_score,
                "actual_fail_rate": round(l_fail, 3),
                "booster_rate": round(l_boost, 3),
            }
        )

    r2 = 0.0
    if len(ai_vs_actual) >= 3:
        xs = np.array([d["ai_difficulty_score"] for d in ai_vs_actual], dtype=float)
        ys = np.array([d["actual_fail_rate"] for d in ai_vs_actual], dtype=float)
        if np.std(xs) > 1e-6 and np.std(ys) > 1e-6:
            corr = float(np.corrcoef(xs, ys)[0, 1])
            r2 = round(corr * corr, 3)

    return {
        "source": source,
        "summary": {
            "total_sessions": total,
            "human_sessions": human_cnt,
            "overall_win_rate": round(wins / total, 3),
            "avg_moves_ratio": round(sum(ratios) / max(1, len(ratios)), 2),
            "booster_trigger_rate": round(booster_cnt / total, 3),
            "high_churn_risk_pct": churn_risk_pct,
            "ai_actual_r2": r2,
        },
        "level_funnel": funnel,
        "ai_vs_actual": ai_vs_actual,
    }

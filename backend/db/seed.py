from __future__ import annotations

import datetime as dt
import json
import math
import random
import uuid

from sqlalchemy.orm import Session

from backend.config import ARTIFACTS_DIR
from backend.db.models import LevelRecord, PlaySessionRecord


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-20.0, min(20.0, x))))


def seed_if_empty(db: Session, synthetic_sessions: int = 5000) -> dict[str, int]:
    existing_levels = db.query(LevelRecord).filter_by(is_custom=False).count()
    levels_data: list[dict] = []

    levels_file = ARTIFACTS_DIR / "levels_30.json"
    if levels_file.exists():
        levels_data = json.loads(levels_file.read_text(encoding="utf-8"))

    if existing_levels == 0 and levels_data:
        for item in levels_data:
            db.add(
                LevelRecord(
                    id=item["id"],
                    name=item["name"],
                    difficulty_tier=item["difficulty_tier"],
                    capacity=item.get("capacity", 4),
                    tubes_json=json.dumps(item["tubes"]),
                    mystery_json=json.dumps(item["mystery_counts"]),
                    optimal_moves=int(item.get("optimal_moves", 8)),
                    ai_difficulty_score=float(item.get("ai_difficulty_score", 40.0)),
                    is_custom=False,
                    owner_player_id=None,
                )
            )
        db.commit()

    existing_sessions = db.query(PlaySessionRecord).filter_by(source="synthetic").count()
    if existing_sessions == 0:
        campaign = (
            db.query(LevelRecord)
            .filter_by(is_custom=False)
            .order_by(LevelRecord.id.asc())
            .all()
        )
        if campaign:
            rng = random.Random(20261206)
            # Realistic player funnel weights across 30 levels (more sessions early, drops after spike levels)
            weights: list[float] = []
            reach = 1.0
            for lvl in campaign:
                weights.append(reach)
                # Natural attrition + steeper drop after hard spike levels
                drop = 0.045 + (0.09 if lvl.ai_difficulty_score >= 75 else 0.015)
                reach = max(0.08, reach * (1.0 - drop))

            player_pool = [f"sim-player-{i:04d}" for i in range(1, 901)]
            now = dt.datetime.now(dt.timezone.utc)
            records: list[PlaySessionRecord] = []

            for _ in range(synthetic_sessions):
                lvl = rng.choices(campaign, weights=weights, k=1)[0]
                pid = rng.choice(player_pool)
                player_skill = (hash(pid) % 100) / 100.0 - 0.5  # [-0.5, +0.5]

                # Calibrated fail probability grounded in AI difficulty score
                diff_norm = (lvl.ai_difficulty_score - 52.0) / 16.0
                base_fail_prob = _sigmoid(diff_norm - 0.85 * player_skill + rng.gauss(0.0, 0.25))
                if lvl.id in (12, 22):
                    base_fail_prob = min(0.92, base_fail_prob + 0.12)

                failed = rng.random() < base_fail_prob
                deadlock_hit = failed and (rng.random() < 0.72)
                # Some players rescue a deadlock by triggering "+1 Empty Tube" booster
                extra_tube_used = 0
                if deadlock_hit or (lvl.ai_difficulty_score > 60 and rng.random() < 0.22):
                    booster_prob = _sigmoid((lvl.ai_difficulty_score - 58.0) / 14.0)
                    if rng.random() < booster_prob:
                        extra_tube_used = 1 if rng.random() < 0.82 else 2
                        if failed and rng.random() < 0.58:
                            failed = False  # Booster saved the run!

                won = not failed
                gave_up = failed and not deadlock_hit
                opt = max(3, lvl.optimal_moves)
                moves_ratio = rng.uniform(1.05, 1.45) if won else rng.uniform(0.75, 1.75)
                moves_count = max(2, int(round(opt * moves_ratio)))
                duration_sec = round(moves_count * rng.uniform(1.6, 3.8) + rng.uniform(3.0, 12.0), 1)
                undo_count = int(max(0, rng.gauss(1.2 + lvl.ai_difficulty_score / 32.0, 1.2)))
                restart_count = int(max(0, rng.gauss(0.4 + (1.2 if failed else 0.0), 0.7)))
                hint_count = 1 if rng.random() < (0.08 + lvl.ai_difficulty_score / 280.0) else 0
                ts = now - dt.timedelta(minutes=rng.randint(1, 60 * 24 * 14))

                records.append(
                    PlaySessionRecord(
                        id=str(uuid.uuid4()),
                        player_id=pid,
                        level_id=lvl.id,
                        source="synthetic",
                        won=won,
                        gave_up=gave_up,
                        deadlock_hit=deadlock_hit,
                        moves_count=moves_count,
                        optimal_moves=opt,
                        duration_sec=duration_sec,
                        undo_count=undo_count,
                        restart_count=restart_count,
                        hint_count=hint_count,
                        extra_tube_used=extra_tube_used,
                        created_at=ts,
                    )
                )

            db.bulk_save_objects(records)
            db.commit()

    return {
        "levels": db.query(LevelRecord).filter_by(is_custom=False).count(),
        "sessions": db.query(PlaySessionRecord).count(),
    }

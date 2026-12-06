from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from backend.ai.bots import run_bot_episode
from backend.ai.solver import solve_astar
from backend.config import ARTIFACTS_DIR
from backend.engine.features import extract_structural_features
from backend.engine.watersort import WaterSortState


class LevelDifficultyMLPredictor:
    def __init__(self, bundle: dict[str, Any]) -> None:
        self.fail_model = bundle["fail_model"]
        self.booster_model = bundle["booster_model"]
        self.feature_names: list[str] = bundle["feature_names"]
        self.feature_importances: list[dict[str, Any]] = bundle["feature_importances"]

    @classmethod
    def load(cls, path: Path) -> LevelDifficultyMLPredictor:
        return cls(joblib.load(path))

    @classmethod
    def load_default(cls) -> LevelDifficultyMLPredictor:
        return cls.load(ARTIFACTS_DIR / "level_predictor.joblib")

    def predict(self, state: WaterSortState, bot_stats: dict[str, Any] | None = None) -> dict[str, Any]:
        feats = extract_structural_features(state)
        if bot_stats is not None:
            opt = float(bot_stats.get("optimal_moves", 0))
            c_win = float(bot_stats.get("casual_win_rate", 0.5))
            c_dead = float(bot_stats.get("casual_deadlock_rate", 0.3))
        else:
            res = solve_astar(state, max_nodes=20000, weighted_fallback=True)
            opt = float(len(res.moves)) if res.solvable else 35.0
            rng = random.Random(42)
            eps = [run_bot_episode(state, "casual", rng) for _ in range(5)]
            c_win = sum(1 for e in eps if e.won) / len(eps)
            c_dead = sum(1 for e in eps if e.deadlock) / len(eps)

        vec = np.array(
            [
                [
                    feats["num_colors"],
                    feats["num_tubes"],
                    feats["empty_tubes"],
                    feats["color_entropy"],
                    feats["buried_depth_mean"],
                    feats["mystery_ratio"],
                    opt,
                    c_win,
                    c_dead,
                ]
            ],
            dtype=np.float32,
        )
        fail_rate = float(np.clip(self.fail_model.predict(vec)[0], 0.01, 0.99))
        booster_rate = float(np.clip(self.booster_model.predict(vec)[0], 0.01, 0.95))

        if fail_rate >= 0.70:
            tier = "critical_spike"
        elif fail_rate >= 0.48:
            tier = "challenging"
        elif fail_rate >= 0.25:
            tier = "balanced"
        else:
            tier = "breezy"

        return {
            "expected_fail_rate": round(fail_rate, 3),
            "expected_extra_tube_rate": round(booster_rate, 3),
            "risk_tier": tier,
            "input_features": {
                **feats,
                "optimal_moves": opt,
                "casual_win_rate": round(c_win, 3),
                "casual_deadlock_rate": round(c_dead, 3),
            },
            "feature_importances": self.feature_importances,
        }


class ChurnMLPredictor:
    def __init__(self, bundle: dict[str, Any]) -> None:
        self.model = bundle["model"]
        self.feature_names: list[str] = bundle["feature_names"]
        self.feature_importances: list[dict[str, Any]] = bundle["feature_importances"]

    @classmethod
    def load(cls, path: Path) -> ChurnMLPredictor:
        return cls(joblib.load(path))

    @classmethod
    def load_default(cls) -> ChurnMLPredictor:
        return cls.load(ARTIFACTS_DIR / "churn_predictor.joblib")

    def predict(self, profile: dict[str, float]) -> dict[str, Any]:
        vec = np.array(
            [[float(profile.get(name, 0.0)) for name in self.feature_names]],
            dtype=np.float32,
        )
        prob = float(np.clip(self.model.predict_proba(vec)[0, 1], 0.01, 0.99))

        if prob >= 0.70:
            risk = "high"
            action = "Trigger immediate rescue offer: grant 1 free '+1 Empty Tube' booster + soften next level difficulty."
        elif prob >= 0.42:
            risk = "medium"
            action = "Show proactive AI Hint prompt after 2nd consecutive fail and offer discounted Undo pack."
        else:
            risk = "low"
            action = "Player is healthy & engaged — maintain standard difficulty curve and offer cosmetic theme rewards."

        # Rank personalized drivers by combining model importance with high-risk profile values
        driver_signals = {
            "recent_loss_streak": min(1.0, float(profile.get("recent_loss_streak", 0)) / 6.0),
            "recent_win_rate": 1.0 - min(1.0, float(profile.get("recent_win_rate", 0.5))),
            "deadlock_rate": min(1.0, float(profile.get("deadlock_rate", 0.0))),
            "restart_per_level": min(1.0, float(profile.get("restart_per_level", 0.0)) / 4.0),
            "avg_moves_over_optimal": min(1.0, max(0.0, float(profile.get("avg_moves_over_optimal", 1.0)) - 1.0)),
            "undo_per_level": min(1.0, float(profile.get("undo_per_level", 0.0)) / 5.0),
            "extra_tube_used_rate": 1.0 - min(1.0, float(profile.get("extra_tube_used_rate", 0.2))),
            "avg_duration_sec": min(1.0, float(profile.get("avg_duration_sec", 40.0)) / 150.0),
            "highest_level_reached": 1.0 - min(1.0, float(profile.get("highest_level_reached", 10.0)) / 30.0),
        }
        top_factors = sorted(
            [
                {
                    "feature": item["feature"],
                    "importance": item["importance"],
                    "player_risk_signal": round(driver_signals.get(item["feature"], 0.0), 3),
                }
                for item in self.feature_importances
            ],
            key=lambda x: x["importance"] * (0.4 + x["player_risk_signal"]),
            reverse=True,
        )[:5]

        return {
            "churn_probability": round(prob, 3),
            "risk_level": risk,
            "recommended_action": action,
            "top_factors": top_factors,
            "feature_importances": self.feature_importances,
        }


def get_ml_model_info() -> dict[str, Any]:
    path = ARTIFACTS_DIR / "ml_model_metrics.json"
    if not path.exists():
        return {"loaded": False}
    return json.loads(path.read_text(encoding="utf-8"))

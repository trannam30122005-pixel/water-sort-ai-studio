from __future__ import annotations

import json
import random

from backend.ai.bots import compute_difficulty_score, run_bot_episode
from backend.ai.level_gen import _make_random_board, generate_level
from backend.ai.solver import solve_astar
from backend.config import ARTIFACTS_DIR
from backend.engine.features import extract_structural_features
from backend.engine.watersort import CAPACITY

LEVEL_SPECS = [
    # (id, name, colors, empty, tier, mystery, intensity)
    (1, "Level 1 — First Pour", 3, 2, "easy", False, 0.35),
    (2, "Level 2 — Pastel Trio", 3, 2, "easy", False, 0.55),
    (3, "Level 3 — Fourfold Flow", 4, 2, "easy", False, 0.45),
    (4, "Level 4 — Prism Mix", 4, 2, "easy", False, 0.65),
    (5, "Level 5 — Citrus Twist", 4, 2, "medium", False, 0.85),
    (6, "Level 6 — Five Shades", 5, 2, "medium", False, 0.60),
    (7, "Level 7 — Coral Stack", 5, 2, "medium", False, 0.78),
    (8, "Level 8 — Glass Harmony", 5, 2, "medium", False, 0.90),
    (9, "Level 9 — Sixfold Swirl", 6, 2, "medium", False, 0.72),
    (10, "Level 10 — Amber Cascade", 6, 2, "medium", False, 0.85),
    (11, "Level 11 — Velvet Layers", 6, 2, "medium", False, 0.92),
    # Intentional Difficulty Spike #1 (great for QA Spike Detector & Funnel Analytics!)
    (12, "Level 12 — Crimson Bottleneck", 8, 2, "expert", True, 1.0),
    (13, "Level 13 — Breather Basin", 6, 2, "medium", False, 0.78),
    (14, "Level 14 — Sapphire Shift", 7, 2, "hard", False, 0.88),
    (15, "Level 15 — Spectrum Gate", 7, 2, "hard", False, 0.95),
    # Mystery Mode progression (Levels 16-30)
    (16, "Level 16 — Fog Awakens", 5, 2, "medium", True, 0.75),
    (17, "Level 17 — Hidden Depths", 5, 2, "medium", True, 0.90),
    (18, "Level 18 — Blind Pour", 6, 2, "hard", True, 0.85),
    (19, "Level 19 — Mirage Flasks", 6, 2, "hard", True, 0.92),
    (20, "Level 20 — Phantom Core", 6, 2, "hard", True, 1.0),
    (21, "Level 21 — Twilight Blend", 7, 2, "hard", True, 0.88),
    # Intentional Difficulty Spike #2
    (22, "Level 22 — Abyssal Mystery", 9, 2, "expert", True, 1.0),
    (23, "Level 23 — Obsidian Mist", 7, 2, "hard", True, 0.85),
    (24, "Level 24 — Crystal Maze", 7, 2, "hard", True, 0.95),
    (25, "Level 25 — Alchemy Trial", 8, 2, "hard", True, 0.90),
    (26, "Level 26 — Aurora Vault", 8, 2, "hard", True, 0.95),
    (27, "Level 27 — Shadow Vessels", 8, 2, "expert", True, 1.0),
    (28, "Level 28 — Prismatic Chaos", 9, 3, "hard", True, 0.95),
    (29, "Level 29 — Grand Alchemist", 9, 2, "expert", True, 1.0),
    (30, "Level 30 — Singularity Sort", 9, 2, "expert", True, 1.0),
]


def build_curated_levels() -> list[dict]:
    levels: list[dict] = []
    for lid, name, colors, empty, tier, mystery, intensity in LEVEL_SPECS:
        rng = random.Random(202600 + lid * 97)
        chosen = None
        # For intentional spike levels 12 & 22, seek genuinely high-difficulty solvable boards
        is_spike = lid in (12, 22)
        best_score = -1.0 if is_spike else 1e9
        target_hint = {"easy": 25.0, "medium": 48.0, "hard": 68.0, "expert": 86.0}[tier]

        for attempt in range(25 if is_spike else 14):
            cand = _make_random_board(colors, empty, mystery, rng, shuffle_intensity=intensity)
            if is_spike:
                tubes_l, _ = cand.to_lists()
                # Deeper mystery for spike levels
                m_counts = [2 if len(t) == CAPACITY else 0 for t in tubes_l]
                cand = cand.__class__.from_lists(tubes_l, m_counts)
            res = solve_astar(cand, max_nodes=35000, weighted_fallback=True)
            if not res.solvable or len(res.moves) < max(3, colors):
                continue
            bot_rng = random.Random(lid * 131 + attempt)
            eps = [run_bot_episode(cand, "casual", bot_rng) for _ in range(8)]
            win_rate = sum(1 for e in eps if e.won) / len(eps)
            dead_rate = sum(1 for e in eps if e.deadlock) / len(eps)
            feats = extract_structural_features(cand)
            score = compute_difficulty_score(
                optimal_moves=len(res.moves),
                casual_win_rate=win_rate,
                casual_deadlock_rate=dead_rate,
                mystery_ratio=feats["mystery_ratio"],
                num_colors=int(feats["num_colors"]),
            )
            if is_spike:
                if score > best_score:
                    best_score = score
                    chosen = (cand, len(res.moves), score)
            else:
                gap = abs(score - target_hint)
                if gap < best_score:
                    best_score = gap
                    chosen = (cand, len(res.moves), score)
                    if gap < 5.0:
                        break

        if chosen is None:
            fallback = generate_level(colors, empty, tier, mystery, seed=lid * 33)
            tubes_l, m_counts = fallback["tubes"], fallback["mystery_counts"]
            opt, score = fallback["optimal_moves"], fallback["ai_difficulty_score"]
        else:
            cand, opt, score = chosen
            tubes_l, m_counts = cand.to_lists()

        levels.append(
            {
                "id": lid,
                "name": name,
                "difficulty_tier": tier,
                "capacity": CAPACITY,
                "tubes": tubes_l,
                "mystery_counts": m_counts,
                "optimal_moves": int(opt),
                "ai_difficulty_score": float(score),
                "is_custom": False,
            }
        )

    out_path = ARTIFACTS_DIR / "levels_30.json"
    out_path.write_text(json.dumps(levels, indent=2), encoding="utf-8")
    print(f"Saved {len(levels)} curated solvable levels to {out_path}")
    return levels


if __name__ == "__main__":
    build_curated_levels()

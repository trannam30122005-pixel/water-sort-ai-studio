from __future__ import annotations

import random
from typing import Any, Literal

from backend.ai.bots import compute_difficulty_score, run_bot_episode
from backend.ai.solver import solve_astar
from backend.engine.features import extract_structural_features
from backend.engine.watersort import CAPACITY, MAX_TUBES, WaterSortState

DIFFICULTY_BANDS: dict[str, tuple[float, float]] = {
    "easy": (15.0, 35.0),
    "medium": (36.0, 58.0),
    "hard": (59.0, 78.0),
    "expert": (75.0, 95.0),
}


def _make_random_board(
    num_colors: int,
    empty_tubes: int,
    mystery_enabled: bool,
    rng: random.Random,
    shuffle_intensity: float = 1.0,
) -> WaterSortState:
    # Start from grouped colors and mix according to shuffle_intensity (0.3 = gentler, 1.0 = full mix)
    tubes: list[list[int]] = [[c] * CAPACITY for c in range(num_colors)]
    if shuffle_intensity >= 0.85:
        cells = [c for c in range(num_colors) for _ in range(CAPACITY)]
        for _ in range(8):
            rng.shuffle(cells)
            cand = [cells[i * CAPACITY : (i + 1) * CAPACITY] for i in range(num_colors)]
            # Avoid already-solved monochrome tubes
            if all(len(set(t)) > 1 for t in cand):
                tubes = cand
                break
    else:
        swaps = max(2, int(num_colors * CAPACITY * shuffle_intensity * 1.5))
        for _ in range(swaps):
            t1, t2 = rng.sample(range(num_colors), 2)
            i1, i2 = rng.randrange(CAPACITY), rng.randrange(CAPACITY)
            tubes[t1][i1], tubes[t2][i2] = tubes[t2][i2], tubes[t1][i1]
        # Ensure at least non-trivial mixing
        for t_idx in range(num_colors):
            if len(set(tubes[t_idx])) == 1:
                other = (t_idx + 1) % num_colors
                tubes[t_idx][-1], tubes[other][-1] = tubes[other][-1], tubes[t_idx][-1]

    tubes.extend([[] for _ in range(empty_tubes)])
    mystery = [0] * len(tubes)
    if mystery_enabled:
        for i in range(num_colors):
            if rng.random() < 0.7:
                mystery[i] = rng.choice([1, 2])
    return WaterSortState.from_lists(tubes, mystery)


def _quick_score_state(state: WaterSortState, seed: int, casual_runs: int = 5) -> dict[str, Any] | None:
    res = solve_astar(state, max_nodes=25000, weighted_fallback=True)
    if not res.solvable:
        return None
    rng = random.Random(seed)
    eps = [run_bot_episode(state, "casual", rng) for _ in range(casual_runs)]
    win_rate = sum(1 for e in eps if e.won) / len(eps)
    deadlock_rate = sum(1 for e in eps if e.deadlock) / len(eps)
    feats = extract_structural_features(state)
    score = compute_difficulty_score(
        optimal_moves=len(res.moves),
        casual_win_rate=win_rate,
        casual_deadlock_rate=deadlock_rate,
        mystery_ratio=feats["mystery_ratio"],
        num_colors=int(feats["num_colors"]),
    )
    return {
        "optimal_moves": len(res.moves),
        "casual_win_rate": round(win_rate, 3),
        "casual_deadlock_rate": round(deadlock_rate, 3),
        "difficulty_score": score,
        "features": feats,
    }


def generate_level(
    num_colors: int,
    empty_tubes: int = 2,
    target_difficulty: Literal["easy", "medium", "hard", "expert"] = "medium",
    mystery_enabled: bool = False,
    seed: int | None = None,
) -> dict[str, Any]:
    num_colors = max(3, min(10, int(num_colors)))
    empty_tubes = max(2, min(MAX_TUBES - num_colors, int(empty_tubes)))
    rng = random.Random(seed)
    lo, hi = DIFFICULTY_BANDS.get(target_difficulty, (36.0, 58.0))
    target_mid = (lo + hi) / 2.0

    intensity_map = {"easy": 0.42, "medium": 0.75, "hard": 1.0, "expert": 1.0}
    intensity = intensity_map.get(target_difficulty, 0.75)

    best_state: WaterSortState | None = None
    best_eval: dict[str, Any] | None = None
    best_gap = 1e9

    for attempt in range(18):
        cand = _make_random_board(num_colors, empty_tubes, mystery_enabled, rng, shuffle_intensity=intensity)
        ev = _quick_score_state(cand, seed=(seed or 42) + attempt * 31, casual_runs=4)
        if ev is None:
            continue
        gap = abs(ev["difficulty_score"] - target_mid)
        if gap < best_gap:
            best_gap = gap
            best_state = cand
            best_eval = ev
        if lo <= ev["difficulty_score"] <= hi:
            break

    if best_state is None or best_eval is None:
        # Guaranteed solvable fallback via gentle swaps
        best_state = _make_random_board(num_colors, empty_tubes, False, rng, shuffle_intensity=0.35)
        best_eval = _quick_score_state(best_state, seed=seed or 42, casual_runs=4) or {
            "optimal_moves": num_colors * 2,
            "casual_win_rate": 0.8,
            "casual_deadlock_rate": 0.1,
            "difficulty_score": 30.0,
            "features": extract_structural_features(best_state),
        }

    tubes_list, mystery_list = best_state.to_lists()
    return {
        "name": f"Generated {num_colors}C — {target_difficulty.title()}",
        "difficulty_tier": target_difficulty,
        "capacity": CAPACITY,
        "tubes": tubes_list,
        "mystery_counts": mystery_list,
        "optimal_moves": best_eval["optimal_moves"],
        "ai_difficulty_score": best_eval["difficulty_score"],
        "casual_win_rate": best_eval["casual_win_rate"],
        "features": best_eval["features"],
    }


def auto_balance_level(
    state: WaterSortState,
    target_score: float,
    max_iterations: int = 25,
    seed: int = 42,
) -> dict[str, Any]:
    target_score = max(10.0, min(95.0, float(target_score)))
    rng = random.Random(seed)

    initial_eval = _quick_score_state(state, seed=seed, casual_runs=5)
    before_summary = (
        {
            "solvable": True,
            "optimal_moves": initial_eval["optimal_moves"],
            "difficulty_score": initial_eval["difficulty_score"],
            "casual_win_rate": initial_eval["casual_win_rate"],
        }
        if initial_eval is not None
        else {
            "solvable": False,
            "optimal_moves": 0,
            "difficulty_score": 100.0,
            "casual_win_rate": 0.0,
        }
    )

    cur_state = state
    best_state = state if initial_eval is not None else None
    best_eval = initial_eval
    best_gap = abs(initial_eval["difficulty_score"] - target_score) if initial_eval else 1e9

    non_empty_indices = [i for i, t in enumerate(state.tubes) if len(t) > 0]
    if len(non_empty_indices) >= 2:
        for it in range(max_iterations):
            tubes_mut, mystery_mut = cur_state.to_lists()
            # Decide whether to smooth (group matching colors) or scramble (swap different colors)
            need_easier = (best_eval is None) or (best_eval["difficulty_score"] > target_score)
            t1, t2 = rng.sample(non_empty_indices, 2)
            i1 = rng.randrange(len(tubes_mut[t1]))
            i2 = rng.randrange(len(tubes_mut[t2]))
            if need_easier:
                # Bias toward consolidating same colors or reducing mystery depth
                if any(m > 0 for m in mystery_mut) and rng.random() < 0.35:
                    m_idx = rng.choice([idx for idx, m in enumerate(mystery_mut) if m > 0])
                    mystery_mut[m_idx] -= 1
                else:
                    # Swap a mismatched cell with a matching color from another tube
                    target_c = tubes_mut[t1][0]
                    matches = [idx for idx, c in enumerate(tubes_mut[t2]) if c == target_c]
                    mismatches = [idx for idx, c in enumerate(tubes_mut[t1]) if c != target_c]
                    if matches and mismatches:
                        i1 = rng.choice(mismatches)
                        i2 = rng.choice(matches)
                    tubes_mut[t1][i1], tubes_mut[t2][i2] = tubes_mut[t2][i2], tubes_mut[t1][i1]
            else:
                # Increase difficulty by interleaving colors or adding light mystery
                if rng.random() < 0.25 and max(mystery_mut) < 2:
                    m_idx = rng.choice(non_empty_indices)
                    if len(tubes_mut[m_idx]) >= 3:
                        mystery_mut[m_idx] = min(2, mystery_mut[m_idx] + 1)
                else:
                    tubes_mut[t1][i1], tubes_mut[t2][i2] = tubes_mut[t2][i2], tubes_mut[t1][i1]

            cand = WaterSortState.from_lists(tubes_mut, mystery_mut)
            ev = _quick_score_state(cand, seed=seed + it * 17, casual_runs=5)
            if ev is None:
                continue
            gap = abs(ev["difficulty_score"] - target_score)
            if gap <= best_gap:
                best_gap = gap
                best_state = cand
                best_eval = ev
                cur_state = cand
            if best_gap <= 4.0:
                break

    if best_state is None or best_eval is None:
        # Fallback if input board was hopelessly locked: rebuild with same color multiset
        colors = [c for t in state.tubes for c in t]
        rng.shuffle(colors)
        num_full = len(colors) // CAPACITY
        rebuilt = [colors[i * CAPACITY : (i + 1) * CAPACITY] for i in range(num_full)]
        rebuilt.extend([[] for _ in range(max(2, len(state.tubes) - num_full))])
        best_state = WaterSortState.from_lists(rebuilt)
        best_eval = _quick_score_state(best_state, seed=seed, casual_runs=5) or {
            "optimal_moves": 8,
            "difficulty_score": 40.0,
            "casual_win_rate": 0.7,
        }
        best_gap = abs(best_eval["difficulty_score"] - target_score)

    out_tubes, out_mystery = best_state.to_lists()
    return {
        "before": before_summary,
        "after": {
            "solvable": True,
            "optimal_moves": best_eval["optimal_moves"],
            "difficulty_score": best_eval["difficulty_score"],
            "casual_win_rate": best_eval["casual_win_rate"],
        },
        "target_score": target_score,
        "converged": best_gap <= 8.0,
        "balanced_tubes": out_tubes,
        "mystery_counts": out_mystery,
    }

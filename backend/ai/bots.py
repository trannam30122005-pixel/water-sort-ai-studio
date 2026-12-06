from __future__ import annotations

import csv
import io
import json
import random
import time
from dataclasses import dataclass
from typing import Any, Literal

from backend.ai.solver import solve_astar
from backend.engine.features import extract_structural_features
from backend.engine.watersort import WaterSortState


@dataclass
class BotEpisodeResult:
    won: bool
    deadlock: bool
    moves: list[tuple[int, int]]
    steps: int
    dead_end_depth: int | None


def _visible_board_score(state: WaterSortState) -> float:
    vis = state.visible_tubes()
    score = 0.0
    for tube in vis:
        if not tube:
            score += 2.2
            continue
        if len(tube) == state.capacity and tube[0] != -1 and all(c == tube[0] for c in tube):
            score += 10.0
            continue
        # Reward contiguous visible blocks and penalize hidden cells / transitions
        hidden = sum(1 for c in tube if c == -1)
        score -= 1.1 * hidden
        for i in range(1, len(tube)):
            if tube[i] != -1 and tube[i - 1] != -1:
                if tube[i] == tube[i - 1]:
                    score += 1.4
                else:
                    score -= 1.2
    return score


def _visible_move_score(
    state: WaterSortState,
    move: tuple[int, int],
    last_move: tuple[int, int] | None,
) -> float:
    src, dst = move
    vis = state.visible_tubes()
    src_v = vis[src]
    dst_v = vis[dst]
    top_color = src_v[-1]

    # Count visible top block only (fog-of-war)
    vis_block = 0
    for c in reversed(src_v):
        if c == top_color:
            vis_block += 1
        else:
            break
    poured = min(vis_block, state.capacity - len(dst_v))

    score = 0.0
    if last_move is not None and (dst, src) == last_move:
        score -= 8.0

    # Pouring a purely visible monochrome tube into an empty tube is wasteful
    all_same_src = all(c == top_color for c in src_v)
    if not dst_v:
        if all_same_src:
            score -= 6.0
        elif len(src_v) > vis_block:
            # Exposing a different color or '?' cell underneath!
            underneath = src_v[len(src_v) - vis_block - 1]
            score += 2.5 if underneath == -1 else 1.2
    else:
        # Merging onto matching color
        score += 2.0 * poured
        dst_monochrome = all(c == top_color for c in dst_v)
        if dst_monochrome and len(dst_v) + poured == state.capacity:
            score += 12.0
        elif dst_monochrome:
            score += 3.0
        if len(src_v) == poured:
            score += 4.0  # frees an empty tube
        elif len(src_v) > poured and src_v[len(src_v) - poured - 1] == -1:
            score += 2.8  # reveals mystery cell

    return score


def _choose_bot_move(
    state: WaterSortState,
    persona: Literal["newbie", "casual", "pro"],
    rng: random.Random,
    last_move: tuple[int, int] | None,
) -> tuple[int, int]:
    moves = state.legal_moves(prune_redundant=True) or state.legal_moves(prune_redundant=False)
    if len(moves) == 1:
        return moves[0]

    non_reverse = [m for m in moves if last_move is None or (m[1], m[0]) != last_move]
    candidates = non_reverse if non_reverse else moves

    if persona == "newbie":
        if rng.random() < 0.85:
            return rng.choice(candidates)
        return max(candidates, key=lambda m: _visible_move_score(state, m, last_move) + rng.uniform(-0.2, 0.2))

    if persona == "casual":
        if rng.random() < 0.20:
            return rng.choice(candidates)
        return max(candidates, key=lambda m: _visible_move_score(state, m, last_move) + rng.uniform(-0.35, 0.35))

    # persona == "pro": 2-ply lookahead strictly on visible info (never peeks hidden cells)
    best_move = candidates[0]
    best_val = -1e9
    for m in candidates:
        base_s = _visible_move_score(state, m, last_move)
        # Check if move exposes a '?' cell (fog-of-war: evaluate before peeking!)
        vis_src = state.visible_tubes()[m[0]]
        top_c = vis_src[-1]
        vis_block = 0
        for c in reversed(vis_src):
            if c == top_c:
                vis_block += 1
            else:
                break
        poured = min(vis_block, state.capacity - len(state.tubes[m[1]]))
        reveals_mystery = len(vis_src) > poured and vis_src[len(vis_src) - poured - 1] == -1

        if reveals_mystery:
            # Don't peek behind '?'; use 1-ply visible heuristic + exploration bonus
            val = base_s + 2.5
        else:
            nxt, _ = state.apply_move(*m)
            if nxt.is_won():
                return m
            if nxt.is_deadlock():
                val = -100.0
            else:
                nxt_moves = nxt.legal_moves(prune_redundant=True) or nxt.legal_moves(prune_redundant=False)
                follow = max(_visible_move_score(nxt, nm, m) for nm in nxt_moves) if nxt_moves else -50.0
                val = base_s + 0.5 * follow + 0.3 * _visible_board_score(nxt)

        val += rng.uniform(-0.05, 0.05)
        if val > best_val:
            best_val = val
            best_move = m
    return best_move


def run_bot_episode(
    state: WaterSortState,
    persona: Literal["newbie", "casual", "pro"],
    rng: random.Random,
    max_steps: int = 120,
) -> BotEpisodeResult:
    cur = state
    moves: list[tuple[int, int]] = []
    last_move: tuple[int, int] | None = None
    for step in range(max_steps):
        if cur.is_won():
            return BotEpisodeResult(won=True, deadlock=False, moves=moves, steps=step, dead_end_depth=None)
        if cur.is_deadlock():
            return BotEpisodeResult(won=False, deadlock=True, moves=moves, steps=step, dead_end_depth=step)
        move = _choose_bot_move(cur, persona, rng, last_move)
        cur, _ = cur.apply_move(*move)
        moves.append(move)
        last_move = move
    won = cur.is_won()
    deadlock = cur.is_deadlock()
    return BotEpisodeResult(
        won=won,
        deadlock=deadlock,
        moves=moves,
        steps=len(moves),
        dead_end_depth=len(moves) if deadlock else None,
    )


def compute_difficulty_score(
    optimal_moves: int,
    casual_win_rate: float,
    casual_deadlock_rate: float,
    mystery_ratio: float,
    num_colors: int,
) -> float:
    move_term = min(35.0, optimal_moves * 1.15)
    fail_term = (1.0 - max(0.0, min(1.0, casual_win_rate))) * 38.0
    deadlock_term = max(0.0, min(1.0, casual_deadlock_rate)) * 14.0
    mystery_term = max(0.0, min(1.0, mystery_ratio)) * 18.0
    color_term = max(0.0, (num_colors - 3) * 1.8)
    raw = move_term + fail_term + deadlock_term + mystery_term + color_term
    return round(max(5.0, min(98.0, raw)), 1)


def run_playtest(
    state: WaterSortState,
    episodes_per_bot: int = 10,
    seed: int = 42,
    ppo_agent: Any = None,
) -> dict[str, Any]:
    solver_res = solve_astar(state, max_nodes=35000, weighted_fallback=True)
    feats = extract_structural_features(state)
    optimal = len(solver_res.moves) if solver_res.solvable else 0

    bots_summary: dict[str, Any] = {
        "astar": {
            "win_rate": 1.0 if solver_res.solvable else 0.0,
            "deadlock_rate": 0.0 if solver_res.solvable else 1.0,
            "avg_moves": float(optimal),
            "avg_moves_vs_optimal": 1.0 if optimal > 0 else 0.0,
            "avg_dead_end_depth": None,
            "avg_ms": solver_res.elapsed_ms,
            "method": solver_res.method,
        }
    }

    personas: tuple[Literal["newbie", "casual", "pro"], ...] = ("newbie", "casual", "pro")
    for idx, persona in enumerate(personas):
        rng = random.Random(seed + idx * 1009)
        t0 = time.perf_counter()
        results = [run_bot_episode(state, persona, rng) for _ in range(episodes_per_bot)]
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        wins = sum(1 for r in results if r.won)
        deadlocks = sum(1 for r in results if r.deadlock)
        avg_moves = sum(r.steps for r in results) / len(results)
        dead_depths = [r.dead_end_depth for r in results if r.dead_end_depth is not None]
        bots_summary[persona] = {
            "win_rate": round(wins / len(results), 3),
            "deadlock_rate": round(deadlocks / len(results), 3),
            "avg_moves": round(avg_moves, 2),
            "avg_moves_vs_optimal": round(avg_moves / optimal, 2) if optimal > 0 else 0.0,
            "avg_dead_end_depth": round(sum(dead_depths) / len(dead_depths), 2) if dead_depths else None,
            "avg_ms": round(elapsed_ms / len(results), 2),
        }

    if ppo_agent is not None:
        ppo_runs = max(1, min(episodes_per_bot, 5))
        t0 = time.perf_counter()
        ppo_results = [ppo_agent.solve(state, deterministic=(i == 0)) for i in range(ppo_runs)]
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        wins = sum(1 for r in ppo_results if r["won"])
        deadlocks = sum(1 for r in ppo_results if r["deadlock"])
        avg_moves = sum(len(r["moves"]) for r in ppo_results) / ppo_runs
        bots_summary["ppo"] = {
            "win_rate": round(wins / ppo_runs, 3),
            "deadlock_rate": round(deadlocks / ppo_runs, 3),
            "avg_moves": round(avg_moves, 2),
            "avg_moves_vs_optimal": round(avg_moves / optimal, 2) if optimal > 0 else 0.0,
            "avg_dead_end_depth": None,
            "avg_ms": round(elapsed_ms / ppo_runs, 2),
            "is_trained": bool(getattr(ppo_agent, "is_trained", False)),
        }

    diff_score = compute_difficulty_score(
        optimal_moves=optimal,
        casual_win_rate=bots_summary["casual"]["win_rate"],
        casual_deadlock_rate=bots_summary["casual"]["deadlock_rate"],
        mystery_ratio=feats["mystery_ratio"],
        num_colors=int(feats["num_colors"]),
    )

    return {
        "solvable": solver_res.solvable,
        "optimal_moves": optimal,
        "difficulty_score": diff_score,
        "features": feats,
        "bots": bots_summary,
    }


def detect_difficulty_spikes(level_summaries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    spikes: list[dict[str, Any]] = []
    for i in range(1, len(level_summaries)):
        prev = level_summaries[i - 1]
        cur = level_summaries[i]
        delta_score = round(cur["difficulty_score"] - prev["difficulty_score"], 1)
        win_drop = round(prev["casual_win_rate"] - cur["casual_win_rate"], 3)
        if delta_score > 18.0 or win_drop > 0.25:
            severity = "critical" if (delta_score > 26.0 or win_drop > 0.35) else "warning"
            suggestion = (
                "Add 1 empty tube, reduce mystery depth, or run Auto-Balance to smooth progression."
                if severity == "critical"
                else "Consider reducing color interleaving or softening hidden layers."
            )
            spikes.append(
                {
                    "level_id": cur["level_id"],
                    "name": cur.get("name", f"Level {cur['level_id']}"),
                    "prev_level_id": prev["level_id"],
                    "delta_score": delta_score,
                    "casual_win_drop": win_drop,
                    "severity": severity,
                    "suggestion": suggestion,
                }
            )
    return spikes


def format_qa_report(batch_result: dict[str, Any], fmt: Literal["csv", "json", "markdown"]) -> str:
    levels = batch_result.get("levels", [])
    spikes = batch_result.get("spikes", [])
    if fmt == "json":
        return json.dumps(batch_result, indent=2)

    if fmt == "csv":
        buf = io.StringIO()
        fieldnames = [
            "level_id",
            "name",
            "difficulty_tier",
            "solvable",
            "optimal_moves",
            "difficulty_score",
            "newbie_win_rate",
            "casual_win_rate",
            "pro_win_rate",
            "ppo_win_rate",
            "casual_deadlock_rate",
        ]
        writer = csv.DictWriter(buf, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for row in levels:
            writer.writerow(row)
        return buf.getvalue()

    # markdown
    lines = [
        "# Water Sort AI Studio — Automated Level QA Report",
        "",
        f"- **Total Levels Tested:** {len(levels)}",
        f"- **Difficulty Spikes Flagged:** {len(spikes)}",
        "",
        "## Level Progression Summary",
        "",
        "| Level | Name | Solvable | Optimal | Difficulty | Casual Win | Pro Win | Deadlock |",
        "|---:|---|---:|---:|---:|---:|---:|---:|",
    ]
    for row in levels:
        lines.append(
            f"| {row.get('level_id', '')} | {row.get('name', '')} | "
            f"{'Yes' if row.get('solvable', True) else 'No'} | "
            f"{row.get('optimal_moves', 0)} | {row.get('difficulty_score', 0):.1f} | "
            f"{row.get('casual_win_rate', 0)*100:.0f}% | {row.get('pro_win_rate', 0)*100:.0f}% | "
            f"{row.get('casual_deadlock_rate', 0)*100:.0f}% |"
        )
    if spikes:
        lines.extend(["", "## Flagged Difficulty Spikes", ""])
        for sp in spikes:
            lines.append(
                f"- **Level {sp['level_id']} ({sp['name']})** [{sp['severity'].upper()}]: "
                f"+{sp['delta_score']} difficulty jump, {sp['casual_win_drop']*100:.0f}% casual win drop — {sp['suggestion']}"
            )
    return "\n".join(lines)

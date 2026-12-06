from __future__ import annotations

import heapq
import time
from collections import Counter
from dataclasses import dataclass

from backend.engine.watersort import WaterSortState


@dataclass
class SolveResult:
    solvable: bool
    moves: list[tuple[int, int]]
    nodes_expanded: int
    elapsed_ms: float
    method: str


def _heuristic(state: WaterSortState) -> int:
    transitions = 0
    color_tubes: Counter[int] = Counter()
    for tube in state.tubes:
        if not tube:
            continue
        seen_in_tube: set[int] = set()
        prev = tube[0]
        seen_in_tube.add(prev)
        for c in tube[1:]:
            if c != prev:
                transitions += 1
                prev = c
            seen_in_tube.add(c)
        for c in seen_in_tube:
            color_tubes[c] += 1
    splits = sum(max(0, cnt - 1) for cnt in color_tubes.values())
    return transitions + splits


def _astar_search(
    start: WaterSortState,
    max_nodes: int,
    weight: float,
) -> tuple[bool, list[tuple[int, int]], int]:
    if start.is_won():
        return True, [], 0
    if start.is_deadlock():
        return False, [], 1

    start_key = start.canonical_key()
    h0 = _heuristic(start)
    # Heap entries: (f, g, tie_breaker, state)
    heap: list[tuple[float, int, int, WaterSortState]] = [(weight * h0, 0, 0, start)]
    g_scores: dict[tuple, int] = {start_key: 0}
    parents: dict[tuple, tuple[tuple | None, tuple[int, int] | None]] = {start_key: (None, None)}
    counter = 1
    expanded = 0

    while heap and expanded < max_nodes:
        _, g, _, cur = heapq.heappop(heap)
        cur_key = cur.canonical_key()
        if g > g_scores.get(cur_key, 10**9):
            continue
        if cur.is_won():
            path: list[tuple[int, int]] = []
            node_key: tuple | None = cur_key
            while node_key is not None:
                prev_key, move = parents[node_key]
                if move is not None:
                    path.append(move)
                node_key = prev_key
            path.reverse()
            return True, path, expanded

        expanded += 1
        for src, dst in cur.legal_moves(prune_redundant=True):
            nxt, _ = cur.apply_move(src, dst)
            nxt_key = nxt.canonical_key()
            ng = g + 1
            if ng < g_scores.get(nxt_key, 10**9):
                g_scores[nxt_key] = ng
                parents[nxt_key] = (cur_key, (src, dst))
                nf = ng + weight * _heuristic(nxt)
                heapq.heappush(heap, (nf, ng, counter, nxt))
                counter += 1

    return False, [], expanded


def solve_astar(
    state: WaterSortState,
    max_nodes: int = 40000,
    weighted_fallback: bool = True,
) -> SolveResult:
    t0 = time.perf_counter()
    if not weighted_fallback:
        ok, moves, nodes = _astar_search(state, max_nodes=max_nodes, weight=1.0)
        return SolveResult(
            solvable=ok,
            moves=moves,
            nodes_expanded=nodes,
            elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            method="astar",
        )

    exact_budget = max(1000, max_nodes // 3)
    ok, moves, nodes1 = _astar_search(state, max_nodes=exact_budget, weight=1.0)
    if ok or nodes1 < exact_budget:
        return SolveResult(
            solvable=ok,
            moves=moves,
            nodes_expanded=nodes1,
            elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            method="astar",
        )

    rem_budget = max(1000, max_nodes - nodes1)
    ok2, moves2, nodes2 = _astar_search(state, max_nodes=rem_budget, weight=1.6)
    return SolveResult(
        solvable=ok2,
        moves=moves2,
        nodes_expanded=nodes1 + nodes2,
        elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
        method="weighted_astar",
    )


def get_hint(state: WaterSortState, max_nodes: int = 25000) -> tuple[int, int] | None:
    res = solve_astar(state, max_nodes=max_nodes, weighted_fallback=True)
    if res.solvable and res.moves:
        return res.moves[0]
    moves = state.legal_moves(prune_redundant=True) or state.legal_moves(prune_redundant=False)
    return moves[0] if moves else None

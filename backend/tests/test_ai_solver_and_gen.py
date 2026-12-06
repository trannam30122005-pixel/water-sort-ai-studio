import random

from backend.ai.bots import detect_difficulty_spikes, format_qa_report, run_bot_episode, run_playtest
from backend.ai.level_gen import auto_balance_level, generate_level
from backend.ai.solver import get_hint, solve_astar
from backend.engine.watersort import WaterSortState


def test_astar_solves_and_handles_unsolvable_fast():
    solvable = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []])
    res = solve_astar(solvable)
    assert res.solvable and len(res.moves) > 0 and res.elapsed_ms < 300
    assert get_hint(solvable) == res.moves[0]

    # Verify move sequence actually reaches win
    cur = solvable
    for src, dst in res.moves:
        cur, _ = cur.apply_move(src, dst)
    assert cur.is_won()

    unsolvable = WaterSortState.from_lists([[0, 1, 0, 1], [1, 0, 1, 0], [2, 2, 2, 2], [3, 3, 3, 3]])
    res_bad = solve_astar(unsolvable)
    assert not res_bad.solvable and res_bad.elapsed_ms < 300


def test_fog_of_war_bot_runs_on_mystery_levels():
    s = WaterSortState.from_lists(
        [[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []],
        mystery_counts=[2, 2, 2, 0, 0],
    )
    ep = run_bot_episode(s, "casual", random.Random(7))
    assert ep.steps > 0 and isinstance(ep.won, bool)
    pt = run_playtest(s, episodes_per_bot=4, seed=42)
    assert "casual" in pt["bots"] and "newbie" in pt["bots"] and "pro" in pt["bots"]


def test_generator_produces_solvable_levels_and_balancer_adjusts():
    lvl = generate_level(
        num_colors=5,
        empty_tubes=2,
        target_difficulty="medium",
        mystery_enabled=False,
        seed=101,
    )
    s = WaterSortState.from_lists(lvl["tubes"], lvl["mystery_counts"])
    assert solve_astar(s).solvable
    bal = auto_balance_level(s, target_score=70.0, max_iterations=12, seed=101)
    balanced_state = WaterSortState.from_lists(bal["balanced_tubes"], bal["mystery_counts"])
    assert solve_astar(balanced_state).solvable
    assert "before" in bal and "after" in bal


def test_spike_detector_and_report_export():
    summaries = [
        {"level_id": 1, "name": "L1", "difficulty_score": 20.0, "casual_win_rate": 0.95},
        {"level_id": 2, "name": "L2", "difficulty_score": 55.0, "casual_win_rate": 0.45},
    ]
    spikes = detect_difficulty_spikes(summaries)
    assert len(spikes) == 1 and spikes[0]["level_id"] == 2
    assert "level_id" in format_qa_report({"levels": summaries, "spikes": spikes}, "csv")
    assert "L2" in format_qa_report({"levels": summaries, "spikes": spikes}, "markdown")

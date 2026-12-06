# Water Sort AI Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify **Water Sort AI Studio**, a deployable public web game and Game Studio AI Workbench spanning Play Mode, Level Lab, AI/RL Tester, Game Analytics + ML Predictors, and GenAI/Video-Ad Automation.

**Architecture:** React (Vite + TypeScript + Tailwind CSS) SPA frontend communicating via typed REST calls (`VITE_API_BASE_URL`) with a Python FastAPI backend powered by SQLAlchemy (SQLite/PostgreSQL), custom canonical A\* + PyTorch Maskable PPO + fog-of-war Persona Bots, scikit-learn ML predictors, and Pillow + PyAV 9:16 video rendering. Pre-trained RL and ML artifacts are generated via reproducible CLI scripts in `backend/training/` and loaded at API startup for sub-second web inference.

**Tech Stack:** Python 3.14, FastAPI, SQLAlchemy 2.0, PyTorch 2.13, Gymnasium 1.3, scikit-learn, joblib, Pillow 12, PyAV (`av` 18), `google-genai`, `groq`, React 19, Vite, TypeScript, Tailwind CSS, Recharts, Lucide React, Vitest, Pytest.

**Spec:** `docs/superpowers/specs/2026-12-06-water-sort-ai-studio-design.md`

## Global Constraints

- Windows PowerShell environment: invoke `npm.cmd` and `npx.cmd` instead of `npm`/`npx` (PowerShell script execution policy blocks `.ps1` shims).
- Python 3.14 compatibility: Maskable PPO MUST be self-contained in PyTorch + Gymnasium (no `sb3-contrib`); ML models MUST use `scikit-learn` + `joblib`; video rendering MUST use `Pillow` + `av` (PyAV) with zero external `ffmpeg` binary dependency.
- Game rules in `backend/engine/watersort.py` and `frontend/src/engine/watersort.ts` MUST be 100% identical (`capacity=4`, `4 <= N <= 14`, visible-only pour boundary on `mystery_counts`).
- Zero-login public UX: anonymous `player_id` UUID stored in browser `localStorage`; API keys (Gemini/Groq) and local ComfyUI URL stored strictly in browser `sessionStorage`, never in DB.
- Local ComfyUI dispatch executes browser-direct from frontend (`http://127.0.0.1:8188/prompt`) — backend NEVER proxies arbitrary user-supplied URLs.
- Production deploy targets: Frontend SPA on Vercel (`frontend/vercel.json`), Backend Docker container on Hugging Face Spaces (`backend/Dockerfile`, port `7860`).

## Review Focus

- **Mystery visible-only pour boundary:** Pouring from a tube whose visible top color matches the hidden `?` cell directly beneath it MUST transfer only the visible units and stop at the `?` boundary, revealing the hidden cell afterward (pinned in Task 1 & Task 7 tests).
- **Unsolvable or malformed custom levels:** Passing an impossible color count or deadlocked level to `/api/levels/analyze`, `/api/levels/balance`, `/api/ai/solve`, or `/api/genai/video-ad` MUST return a clean structured error / `solvable: false` within `<300ms` instead of hanging or 500-crashing (pinned in Task 2 & Task 6 tests).
- **Invalid or rate-limited Gemini/Groq API key:** Calling `/api/genai/theme` with a bad key MUST gracefully fall back to the offline theme engine and return `200` with `used_fallback: true` and a non-empty `fallback_reason` (pinned in Task 5 tests).
- **Path traversal on video streaming endpoint:** Requesting `/api/genai/videos/../../data/watersort.db` MUST be rejected with HTTP `400` or `404` (pinned in Task 6 tests).
- **Anonymous custom-level isolation & spam cap:** Visitor A cannot save more than 20 custom levels (21st returns HTTP `400`), and Visitor B calling `GET /api/levels?player_id=B` MUST only see the 30 curated levels plus Visitor B's own custom levels (pinned in Task 4 & Task 6 tests).

---

## File Structure Overview

- `backend/config.py` — Path constants, env settings (`DATABASE_URL`, `CORS_ORIGINS`, `VIDEO_OUTPUT_DIR`).
- `backend/engine/watersort.py` — Core immutable/mutable Water Sort state, move validation, visible-only mystery pour, canonical hash.
- `backend/engine/features.py` — Structural level feature extractor (`color_entropy`, `buried_depth_mean`, `mystery_ratio`, `top_layer_diversity`, etc.).
- `backend/ai/solver.py` — Canonical A\* solver with node cap + weighted A\* fallback and single-step hint.
- `backend/ai/bots.py` — Fog-of-war Persona Bots (`newbie`, `casual`, `pro`), playtest runner, batch QA, difficulty spike detector, CSV/JSON/MD exporter.
- `backend/ai/level_gen.py` — Reverse-shuffle procedural generator, difficulty scorer, and hill-climbing auto-balancer.
- `backend/ai/ppo_env.py` — `WaterSortGymEnv` (14×4 fixed encoding + 196-action legal mask + reward shaping).
- `backend/ai/ppo_agent.py` — PyTorch `MaskableActorCritic` + `PPOInferenceAgent` loader.
- `backend/db/models.py`, `backend/db/session.py`, `backend/db/seed.py` — SQLAlchemy ORM (`LevelRecord`, `PlaySessionRecord`) & idempotent seeder.
- `backend/ml/predictors.py` — Inference wrappers for Level Fail/Booster Regressor and Player Churn Classifier + retention action advisor.
- `backend/automation/theme_engine.py` — Offline curated/algorithmic theme generator + Gemini/Groq structured LLM enhancer.
- `backend/automation/comfyui_builder.py` — Dual-format ComfyUI exporter (vanilla UI workflow JSON + API prompt JSON, optional `RMBG` node).
- `backend/automation/video_ad.py` — Deadlock Script Finder + Pillow 540×960 frame renderer + PyAV H.264 MP4 & GIF exporter.
- `backend/training/build_levels.py`, `train_ppo.py`, `train_ml.py` — Reproducible offline generators/trainers populating `backend/artifacts/`.
- `backend/routers/{levels,ai,telemetry,analytics,ml,genai}.py` + `backend/main.py` — FastAPI REST layer.
- `frontend/src/engine/{watersort,sound}.ts` — TS game engine (100% Python parity) + Web Audio SFX.
- `frontend/src/api/client.ts` & `frontend/src/context/StudioContext.tsx` — Typed API layer, active theme, anonymous `player_id`, cross-tab level handoff.
- `frontend/src/components/{AppShell,TubeView}.tsx` — Studio navigation shell & animated SVG glass tubes.
- `frontend/src/pages/{PlayTab,LevelLabTab,AITesterTab,AnalyticsMLTab,GenAITab}.tsx` — The 5 studio tabs.

---

### Task 1: Project Scaffolding, Core Water Sort Engine & Structural Feature Extractor

**Files:**
- Create: `.gitignore`
- Create: `backend/requirements.txt`
- Create: `backend/config.py`
- Create: `backend/__init__.py`, `backend/engine/__init__.py`
- Create: `backend/engine/watersort.py`
- Create: `backend/engine/features.py`
- Test: `backend/tests/test_engine.py`

**Interfaces:**
- Produces:
  - `backend/engine/watersort.py`:
    - `CAPACITY: int = 4`, `MIN_TUBES: int = 4`, `MAX_TUBES: int = 14`
    - `WaterSortState(tubes: tuple[tuple[int, ...], ...], mystery_counts: tuple[int, ...], capacity: int = 4)`
    - `validate_level(tubes: list[list[int]], mystery_counts: list[int] | None = None, capacity: int = 4) -> list[str]` (returns list of error strings; empty means valid)
    - `WaterSortState.from_lists(tubes: list[list[int]], mystery_counts: list[int] | None = None, capacity: int = 4) -> WaterSortState`
    - `WaterSortState.legal_moves(prune_redundant: bool = False) -> list[tuple[int, int]]`
    - `WaterSortState.apply_move(src: int, dst: int) -> tuple[WaterSortState, int]` (returns `(next_state, poured_units)`)
    - `WaterSortState.add_empty_tube() -> WaterSortState`
    - `WaterSortState.is_won() -> bool`
    - `WaterSortState.is_deadlock() -> bool`
    - `WaterSortState.canonical_key() -> tuple[tuple[tuple[int, ...], int], ...]`
    - `WaterSortState.visible_tubes() -> list[list[int]]` (replaces hidden bottom cells with `-1`)
  - `backend/engine/features.py`:
    - `extract_structural_features(state: WaterSortState) -> dict[str, float]` returning keys `num_colors`, `num_tubes`, `empty_tubes`, `color_entropy`, `buried_depth_mean`, `mystery_ratio`, `top_layer_diversity`, `color_transitions`, `split_colors`.

- [ ] **Step 1: Initialize git repo, `.gitignore`, `backend/requirements.txt`, and `backend/config.py`**
  - Run `git init` in workspace root; create `.gitignore` ignoring `node_modules/`, `__pycache__/`, `.pytest_cache/`, `backend/data/*.db`, `backend/data/videos/*`, `frontend/dist/`, `.env`.
  - Install `scikit-learn`, `joblib`, `pytest` via `python -m pip install scikit-learn joblib pytest` if not already installed, and record pinned minimum deps in `backend/requirements.txt`.
  - Create `backend/config.py` exporting `BASE_DIR`, `ARTIFACTS_DIR`, `DATA_DIR`, `VIDEO_OUTPUT_DIR`, `DATABASE_URL` (env default `sqlite:///.../backend/data/watersort.db`), `CORS_ORIGINS` (env default `["*"]`).

- [ ] **Step 2: Write failing tests in `backend/tests/test_engine.py`**
```python
from backend.engine.watersort import WaterSortState, validate_level
from backend.engine.features import extract_structural_features

def test_basic_pour_and_win():
    s = WaterSortState.from_lists([[0, 0, 1, 1], [1, 1, 0, 0], []])
    # Wait: MIN_TUBES=4 for validate_level, state allows 3+ in unit tests
    assert (0, 2) in s.legal_moves()
    s1, poured = s.apply_move(0, 2)
    assert poured == 2
    assert s1.tubes == ((0, 0), (1, 1, 0, 0), (1, 1))
    s2, _ = s1.apply_move(1, 0)
    s3, _ = s2.apply_move(1, 2)
    assert s3.is_won()

def test_mystery_visible_only_pour_boundary():
    # Tube 0 has [0 (hidden), 0 (visible), 1 (visible)]; Tube 1 empty
    s = WaterSortState.from_lists([[0, 0, 1], [], [1, 1, 1, 0], [0]], mystery_counts=[1, 0, 0, 0])
    assert s.visible_tubes()[0] == [-1, 0, 1]
    s1, p1 = s.apply_move(0, 1)  # pours visible '1'
    assert p1 == 1 and s1.mystery_counts[0] == 1
    s2, p2 = s1.apply_move(0, 3)  # pours ONLY visible middle '0', stops at '?' boundary!
    assert p2 == 1
    assert s2.tubes[0] == (0,)
    assert s2.mystery_counts[0] == 0  # bottom '0' is now revealed!
    assert s2.visible_tubes()[0] == [0]

def test_deadlock_and_extra_tube():
    s = WaterSortState.from_lists([[0, 1, 0, 1], [1, 0, 1, 0], [2, 2, 2, 2], [3, 3, 3, 3]])
    assert s.is_deadlock()
    s_boost = s.add_empty_tube()
    assert not s_boost.is_deadlock()

def test_validate_level_catches_bad_color_counts():
    errs = validate_level([[0, 0, 0], [1, 1, 1, 1], [], []])
    assert any("multiple of 4" in e or "4" in e for e in errs)

def test_structural_features_keys_and_bounds():
    s = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []], mystery_counts=[2, 0, 0, 0, 0])
    feats = extract_structural_features(s)
    assert feats["num_colors"] == 3
    assert feats["empty_tubes"] == 2
    assert 0.0 < feats["mystery_ratio"] < 1.0
    assert feats["color_entropy"] > 0.0
```

- [ ] **Step 3: Run test to verify it fails**
  - Run: `python -m pytest backend/tests/test_engine.py -v`
  - Expected: FAIL (`ModuleNotFoundError`).

- [ ] **Step 4: Implement `backend/engine/watersort.py` and `backend/engine/features.py`**
  - Implement immutable `WaterSortState` dataclass with exact visible-only pour boundary (`visible_len = len(src_tube) - mystery_counts[src]`), canonical key sorting tubes with their mystery count, redundant move pruning (skip pouring a monochrome tube with `mystery==0` into an empty tube, and deduplicate pours into identical empty tubes).
  - Implement `extract_structural_features` computing Shannon color entropy per tube averaged across non-empty tubes, mean buried depth of non-bottom colors, `mystery_ratio = sum(mystery_counts) / total_cells`, `top_layer_diversity`, `color_transitions`, and `split_colors`.

- [ ] **Step 5: Run tests to verify pass & commit**
  - Run: `python -m pytest backend/tests/test_engine.py -v`
  - Expected: All 5 tests PASS.
  - Commit: `git add .gitignore backend/ && git commit -m "feat: scaffold backend and implement Water Sort core engine"`

---

### Task 2: A\* Solver, Fog-of-War Persona Bots, Procedural Level Generator & Auto-Balancer

**Files:**
- Create: `backend/ai/__init__.py`
- Create: `backend/ai/solver.py`
- Create: `backend/ai/bots.py`
- Create: `backend/ai/level_gen.py`
- Test: `backend/tests/test_ai_solver_and_gen.py`

**Interfaces:**
- Consumes: `WaterSortState`, `validate_level`, `extract_structural_features` from Task 1.
- Produces:
  - `backend/ai/solver.py`:
    - `SolveResult(solvable: bool, moves: list[tuple[int, int]], nodes_expanded: int, elapsed_ms: float, method: str)`
    - `solve_astar(state: WaterSortState, max_nodes: int = 40000, weighted_fallback: bool = True) -> SolveResult`
    - `get_hint(state: WaterSortState) -> tuple[int, int] | None`
  - `backend/ai/bots.py`:
    - `BotEpisodeResult(won: bool, deadlock: bool, moves: list[tuple[int, int]], steps: int, dead_end_depth: int | None)`
    - `run_bot_episode(state: WaterSortState, persona: Literal["newbie", "casual", "pro"], rng: random.Random, max_steps: int = 120) -> BotEpisodeResult`
    - `run_playtest(state: WaterSortState, episodes_per_bot: int = 10, seed: int = 42, ppo_agent: Any = None) -> dict`
    - `compute_difficulty_score(optimal_moves: int, casual_win_rate: float, casual_deadlock_rate: float, mystery_ratio: float, num_colors: int) -> float` (bounded `[0.0, 100.0]`)
    - `detect_difficulty_spikes(level_summaries: list[dict]) -> list[dict]`
    - `format_qa_report(batch_result: dict, fmt: Literal["csv", "json", "markdown"]) -> str`
  - `backend/ai/level_gen.py`:
    - `generate_level(num_colors: int, empty_tubes: int = 2, target_difficulty: Literal["easy", "medium", "hard", "expert"] = "medium", mystery_enabled: bool = False, seed: int | None = None) -> dict`
    - `auto_balance_level(state: WaterSortState, target_score: float, max_iterations: int = 25, seed: int = 42) -> dict` (returns `before`, `after`, `balanced_tubes`, `mystery_counts`, `converged`)

- [ ] **Step 1: Write failing tests in `backend/tests/test_ai_solver_and_gen.py`**
```python
import random
from backend.engine.watersort import WaterSortState
from backend.ai.solver import solve_astar, get_hint
from backend.ai.bots import run_bot_episode, detect_difficulty_spikes, format_qa_report
from backend.ai.level_gen import generate_level, auto_balance_level

def test_astar_solves_and_handles_unsolvable_fast():
    solvable = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []])
    res = solve_astar(solvable)
    assert res.solvable and len(res.moves) > 0 and res.elapsed_ms < 300
    assert get_hint(solvable) == res.moves[0]

    unsolvable = WaterSortState.from_lists([[0, 1, 0, 1], [1, 0, 1, 0], [2, 2, 2, 2], [3, 3, 3, 3]])
    res_bad = solve_astar(unsolvable)
    assert not res_bad.solvable and res_bad.elapsed_ms < 300

def test_fog_of_war_bot_ignores_hidden_colors():
    s = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []], mystery_counts=[2, 2, 2, 0, 0])
    ep = run_bot_episode(s, "casual", random.Random(7))
    assert ep.steps > 0 and isinstance(ep.won, bool)

def test_generator_produces_solvable_levels_and_balancer_adjusts():
    lvl = generate_level(num_colors=5, empty_tubes=2, target_difficulty="medium", mystery_enabled=False, seed=101)
    s = WaterSortState.from_lists(lvl["tubes"], lvl["mystery_counts"])
    assert solve_astar(s).solvable
    bal = auto_balance_level(s, target_score=70.0, max_iterations=12, seed=101)
    assert solve_astar(WaterSortState.from_lists(bal["balanced_tubes"], bal["mystery_counts"])).solvable

def test_spike_detector_and_report_export():
    summaries = [
        {"level_id": 1, "difficulty_score": 20.0, "casual_win_rate": 0.95},
        {"level_id": 2, "difficulty_score": 55.0, "casual_win_rate": 0.45},
    ]
    spikes = detect_difficulty_spikes(summaries)
    assert len(spikes) == 1 and spikes[0]["level_id"] == 2
    assert "level_id" in format_qa_report({"levels": summaries, "spikes": spikes}, "csv")
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `python -m pytest backend/tests/test_ai_solver_and_gen.py -v`
  - Expected: FAIL (`ModuleNotFoundError`).

- [ ] **Step 3: Implement `solver.py`, `bots.py`, and `level_gen.py`**
  - `solver.py`: Heuristic `h(s) = color_transitions + split_colors`; priority queue over `canonical_key()`; prune monochrome-into-empty and duplicate empty targets; if standard `w=1.0` hits `max_nodes // 2`, fall back to weighted A\* `w=1.5` within remaining budget.
  - `bots.py`: Persona scoring MUST read only `state.visible_tubes()` (values `-1` for hidden `?` cells) so fog-of-war is authentic. `newbie` picks random legal move 85% / greedy 15%; `casual` picks greedy merge/empty-freeing move 80% / random 20%; `pro` does 2-ply lookahead over visible state avoiding deadlocks.
  - `level_gen.py`: Generate candidates via shuffled color distribution (ensuring no pre-solved monochrome tubes), optionally set bottom `1–2` mystery layers when `mystery_enabled=True`, verify with `solve_astar`, score via fast `casual` playtest (5 episodes), return candidate closest to target tier band (`easy: 15-35`, `medium: 35-60`, `hard: 60-80`, `expert: 75-95`). `auto_balance_level` performs bounded random cell-swap hill-climbing keeping `solve_astar` solvability invariant.

- [ ] **Step 4: Run tests to verify pass & commit**
  - Run: `python -m pytest backend/tests/test_ai_solver_and_gen.py -v`
  - Expected: All 4 tests PASS.
  - Commit: `git add backend/ai/ backend/tests/test_ai_solver_and_gen.py && git commit -m "feat: add canonical A* solver, fog-of-war persona bots, level generator and auto-balancer"`

---

### Task 3: PyTorch Maskable PPO RL Agent, Curated 30 Campaign Levels & Offline Training

**Files:**
- Create: `backend/ai/ppo_env.py`
- Create: `backend/ai/ppo_agent.py`
- Create: `backend/training/__init__.py`
- Create: `backend/training/build_levels.py`
- Create: `backend/training/train_ppo.py`
- Create (generated): `backend/artifacts/levels_30.json`
- Create (generated): `backend/artifacts/ppo_watersort.pt`
- Create (generated): `backend/artifacts/ppo_training_metrics.json`
- Test: `backend/tests/test_ppo.py`

**Interfaces:**
- Consumes: `WaterSortState`, `MAX_TUBES`, `CAPACITY` (Task 1); `solve_astar`, `run_playtest`, `generate_level` (Task 2).
- Produces:
  - `backend/ai/ppo_env.py`: `WaterSortGymEnv(gymnasium.Env)` with `obs_dim = 14 * 4 * 2 + 14` (`126` floats: normalized color IDs + occupancy + tube-fill/monochrome flags), `action_space = Discrete(196)`, `action_masks() -> np.ndarray` (bool shape `(196,)`).
  - `backend/ai/ppo_agent.py`:
    - `MaskableActorCritic(nn.Module)` (MLP `126 -> 256 -> 256` shared/actor-critic heads, masks illegal logits with `-1e9`).
    - `PPOInferenceAgent.load(path: Path) -> PPOInferenceAgent`
    - `PPOInferenceAgent.select_move(state: WaterSortState, deterministic: bool = True) -> tuple[int, int] | None`
    - `PPOInferenceAgent.solve(state: WaterSortState, max_steps: int = 120) -> dict` (`solvable`, `won`, `deadlock`, `moves`, `elapsed_ms`).
  - `backend/artifacts/levels_30.json`: 30 verified solvable levels (Levels 1–15 standard 3→8 colors, Levels 16–30 progressive Mystery mode 5→9 colors, with intentional difficulty spikes at Levels 12 and 22).

- [ ] **Step 1: Write failing tests in `backend/tests/test_ppo.py`**
```python
import numpy as np
from backend.engine.watersort import WaterSortState
from backend.ai.ppo_env import WaterSortGymEnv
from backend.ai.ppo_agent import PPOInferenceAgent
from backend.config import ARTIFACTS_DIR

def test_gym_env_mask_matches_legal_moves():
    s = WaterSortState.from_lists([[0, 1, 0, 1], [1, 0, 1, 0], [], []])
    env = WaterSortGymEnv(fixed_state=s)
    obs, _ = env.reset()
    mask = env.action_masks()
    assert obs.shape == (126,) and mask.shape == (196,)
    legal = set(s.legal_moves())
    masked_pairs = {(i // 14, i % 14) for i, ok in enumerate(mask) if ok}
    assert masked_pairs == legal

def test_ppo_inference_always_selects_legal_move():
    agent = PPOInferenceAgent.load(ARTIFACTS_DIR / "ppo_watersort.pt")
    s = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []])
    move = agent.select_move(s)
    assert move in s.legal_moves()
    res = agent.solve(s)
    assert res["moves"] and all(isinstance(m, tuple) for m in res["moves"])
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `python -m pytest backend/tests/test_ppo.py -v`
  - Expected: FAIL (`ModuleNotFoundError`).

- [ ] **Step 3: Implement `ppo_env.py`, `ppo_agent.py`, `build_levels.py`, and `train_ppo.py`**
  - `ppo_env.py`: Reward shaping (`+0.3` monochrome tube completion, `+0.05` block consolidation, `-0.02` step penalty, `-0.1` immediate reverse move, `+5.0` win, `-2.0` deadlock/truncation).
  - `ppo_agent.py`: Loads `ppo_watersort.pt` on CPU if present (or initializes untrained weights gracefully if missing, setting `is_trained = False`).
  - `build_levels.py`: Deterministically constructs 30 themed campaign levels (`levels_30.json`), verifies every level with `solve_astar`, computes `optimal_moves` and `ai_difficulty_score`.
  - `train_ppo.py`: Runs GAE-based Maskable PPO on CUDA (`RTX 3050`, fallback CPU) with curriculum stages (3→4→5→6 colors, ~120k–200k steps, completing in ~2–5 minutes), evaluates vs `newbie` baseline, saves `ppo_watersort.pt` and `ppo_training_metrics.json`.

- [ ] **Step 4: Generate `levels_30.json` and train `ppo_watersort.pt`**
  - Run: `python -m backend.training.build_levels`
  - Run: `python -m backend.training.train_ppo`
  - Expected: `levels_30.json` has 30 solvable levels; `ppo_watersort.pt` (<5MB) and `ppo_training_metrics.json` created with PPO win rate significantly beating `newbie` on 4–5 color eval boards.

- [ ] **Step 5: Run tests to verify pass & commit**
  - Run: `python -m pytest backend/tests/test_ppo.py -v`
  - Expected: PASS.
  - Commit: `git add backend/ai/ppo_*.py backend/training/ backend/artifacts/ backend/tests/test_ppo.py && git commit -m "feat: add Maskable PPO agent, 30 curated levels, and trained RL checkpoint"`

---

### Task 4: Database Layer, Telemetry Seeder & Trained ML Predictors (Level Difficulty + Churn)

**Files:**
- Create: `backend/db/__init__.py`
- Create: `backend/db/models.py`
- Create: `backend/db/session.py`
- Create: `backend/db/seed.py`
- Create: `backend/training/train_ml.py`
- Create: `backend/ml/__init__.py`
- Create: `backend/ml/predictors.py`
- Create (generated): `backend/artifacts/level_predictor.joblib`, `backend/artifacts/churn_predictor.joblib`, `backend/artifacts/ml_model_metrics.json`
- Test: `backend/tests/test_db_and_ml.py`

**Interfaces:**
- Consumes: `WaterSortState`, `extract_structural_features` (Task 1); `solve_astar`, `run_playtest`, `generate_level` (Task 2); `levels_30.json` (Task 3).
- Produces:
  - `backend/db/models.py`: `LevelRecord` (with `owner_player_id: str | None`, `is_custom: bool`, `tubes_json`, `mystery_json`, `optimal_moves`, `ai_difficulty_score`) and `PlaySessionRecord`.
  - `backend/db/session.py`: `init_db()`, `get_db()`, `SessionLocal`.
  - `backend/db/seed.py`: `seed_if_empty(db: Session)` — seeds 30 levels from `levels_30.json` + 5,000 realistic synthetic `PlaySessionRecord` rows (with realistic funnel drop-off, spikes at Levels 12 & 22, and strong AI-difficulty-to-fail-rate correlation $R^2 > 0.65$).
  - `backend/ml/predictors.py`:
    - `LevelDifficultyMLPredictor.predict(state: WaterSortState, bot_stats: dict | None = None) -> dict` (`expected_fail_rate`, `expected_extra_tube_rate`, `risk_tier`, `feature_importances`)
    - `ChurnMLPredictor.predict(profile: dict) -> dict` (`churn_probability`, `risk_level`, `top_factors`, `recommended_action`)
    - `get_ml_model_info() -> dict` (holdout MAE, $R^2$, ROC-AUC, F1, dataset sizes).

- [ ] **Step 1: Write failing tests in `backend/tests/test_db_and_ml.py`**
```python
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from backend.db.models import Base, LevelRecord
from backend.db.seed import seed_if_empty
from backend.engine.watersort import WaterSortState
from backend.ml.predictors import LevelDifficultyMLPredictor, ChurnMLPredictor, get_ml_model_info

def test_db_seeding_and_custom_level_isolation():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine)()
    seed_if_empty(db)
    assert db.query(LevelRecord).filter_by(is_custom=False).count() == 30
    db.add(LevelRecord(name="A1", difficulty_tier="custom", capacity=4, tubes_json="[[0,0,0,0],[],[],[]]", mystery_json="[0,0,0,0]", optimal_moves=0, ai_difficulty_score=5.0, is_custom=True, owner_player_id="player-A"))
    db.commit()
    vis_b = db.query(LevelRecord).filter((LevelRecord.is_custom == False) | (LevelRecord.owner_player_id == "player-B")).count()
    assert vis_b == 30

def test_ml_predictors_return_valid_bounds_and_importances():
    lvl_pred = LevelDifficultyMLPredictor.load_default()
    s = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []])
    out = lvl_pred.predict(s)
    assert 0.0 <= out["expected_fail_rate"] <= 1.0
    assert 0.0 <= out["expected_extra_tube_rate"] <= 1.0
    assert len(out["feature_importances"]) >= 5

    churn_pred = ChurnMLPredictor.load_default()
    c_out = churn_pred.predict({
        "recent_loss_streak": 5, "recent_win_rate": 0.15, "avg_moves_over_optimal": 2.1,
        "deadlock_rate": 0.7, "undo_per_level": 4.0, "restart_per_level": 3.5,
        "extra_tube_used_rate": 0.6, "avg_duration_sec": 140.0, "highest_level_reached": 12
    })
    assert 0.5 <= c_out["churn_probability"] <= 1.0
    assert c_out["recommended_action"]
    info = get_ml_model_info()
    assert info["level_predictor"]["corpus_size"] >= 300
    assert info["churn_predictor"]["roc_auc"] >= 0.75
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `python -m pytest backend/tests/test_db_and_ml.py -v`
  - Expected: FAIL (`ModuleNotFoundError`).

- [ ] **Step 3: Implement DB models/seeder, `train_ml.py`, and `predictors.py`**
  - `train_ml.py`: Generates a **400-level diverse procedural corpus** (3–9 colors, 2–3 empty tubes, 0–50% mystery ratios), evaluates each with A\* + fog-of-war `casual` bot, derives calibrated player fail-rate & `+1 Tube` targets, trains `RandomForestRegressor` (80/20 holdout split + permutation importances). Generates 3,000 player rolling-window behavioral profiles with realistic churn labels, trains `RandomForestClassifier` (80/20 holdout ROC-AUC & F1 + feature importances). Saves `level_predictor.joblib`, `churn_predictor.joblib`, and `ml_model_metrics.json`.

- [ ] **Step 4: Run `train_ml.py` and verify tests pass**
  - Run: `python -m backend.training.train_ml`
  - Run: `python -m pytest backend/tests/test_db_and_ml.py -v`
  - Expected: Trained artifacts created with strong validation metrics (`R^2 > 0.65`, `ROC-AUC > 0.80`); all tests PASS.
  - Commit: `git add backend/db/ backend/ml/ backend/training/train_ml.py backend/artifacts/*.joblib backend/artifacts/ml_model_metrics.json backend/tests/test_db_and_ml.py && git commit -m "feat: add SQLite/SQLAlchemy telemetry layer and trained ML difficulty & churn predictors"`

---

### Task 5: GenAI Theme Engine, Dual-Format ComfyUI Builder & 9:16 Fail-Ad Video Renderer

**Files:**
- Create: `backend/automation/__init__.py`
- Create: `backend/automation/theme_engine.py`
- Create: `backend/automation/comfyui_builder.py`
- Create: `backend/automation/video_ad.py`
- Test: `backend/tests/test_automation.py`

**Interfaces:**
- Consumes: `WaterSortState` (Task 1), `solve_astar` (Task 2), `VIDEO_OUTPUT_DIR` (Task 1).
- Produces:
  - `backend/automation/theme_engine.py`:
    - `generate_theme(prompt: str, provider: Literal["offline", "gemini", "groq"] = "offline", api_key: str | None = None) -> dict` returning `name`, `palette` (10 hex colors), `liquid_names` (10 labels), `background_css`, `background_rgb_top`, `background_rgb_bottom`, `tube_style`, `art_direction`, `sdxl_prompt`, `sdxl_negative_prompt`, `ad_hook`, `used_fallback`, `fallback_reason`.
  - `backend/automation/comfyui_builder.py`:
    - `build_comfyui_ui_workflow(sdxl_prompt: str, negative_prompt: str, include_rmbg: bool = False, seed: int = 42) -> dict` (valid ComfyUI drag-and-drop `nodes`/`links` schema).
    - `build_comfyui_api_prompt(sdxl_prompt: str, negative_prompt: str, include_rmbg: bool = False, seed: int = 42) -> dict` (valid `/prompt` `class_type`/`inputs` schema).
  - `backend/automation/video_ad.py`:
    - `find_fail_ad_script(state: WaterSortState, max_moves: int = 12) -> list[tuple[int, int]]`
    - `render_video_ad(state: WaterSortState, theme: dict, style: Literal["fail_ad", "pro_showcase"] = "fail_ad", hook_text: str | None = None) -> dict` (returns `mp4_filename`, `gif_filename`, `duration_sec`, `frames_count`, `script_moves`, `ended_in_deadlock`).

- [ ] **Step 1: Write failing tests in `backend/tests/test_automation.py`**
```python
from pathlib import Path
from backend.config import VIDEO_OUTPUT_DIR
from backend.engine.watersort import WaterSortState
from backend.automation.theme_engine import generate_theme
from backend.automation.comfyui_builder import build_comfyui_ui_workflow, build_comfyui_api_prompt
from backend.automation.video_ad import render_video_ad

def test_theme_offline_and_bad_api_key_graceful_fallback():
    t1 = generate_theme("Matcha Boba Cafe", provider="offline")
    assert len(t1["palette"]) == 10 and not t1["used_fallback"]
    t2 = generate_theme("Cyberpunk Bar", provider="gemini", api_key="INVALID_KEY_123")
    assert len(t2["palette"]) == 10 and t2["used_fallback"] and t2["fallback_reason"]

def test_comfyui_dual_formats_valid():
    ui = build_comfyui_ui_workflow("neon potion glass tube, game icon", "blurry", include_rmbg=False)
    assert "nodes" in ui and "links" in ui and all(n["type"] != "BRIA_RMBG_Zho" for n in ui["nodes"])
    ui_rmbg = build_comfyui_ui_workflow("neon potion", "blurry", include_rmbg=True)
    assert len(ui_rmbg["nodes"]) == len(ui["nodes"]) + 1
    api = build_comfyui_api_prompt("neon potion", "blurry", include_rmbg=False)
    assert all("class_type" in v and "inputs" in v for v in api.values())

def test_video_ad_renders_real_mp4_and_gif():
    s = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []])
    theme = generate_theme("Alchemist Potion Lab", provider="offline")
    res = render_video_ad(s, theme, style="fail_ad", hook_text="99% FAIL THIS LEVEL!")
    mp4_path = VIDEO_OUTPUT_DIR / res["mp4_filename"]
    gif_path = VIDEO_OUTPUT_DIR / res["gif_filename"]
    assert mp4_path.exists() and mp4_path.stat().st_size > 10_000
    assert gif_path.exists() and gif_path.stat().st_size > 10_000
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `python -m pytest backend/tests/test_automation.py -v`
  - Expected: FAIL (`ModuleNotFoundError`).

- [ ] **Step 3: Implement `theme_engine.py`, `comfyui_builder.py`, and `video_ad.py`**
  - `theme_engine.py`: 6 curated high-craft presets (*Crystal Lab*, *Matcha Boba Cafe*, *Alchemist Potion Lab*, *Cyberpunk Neon Bar*, *Tropical Smoothie*, *Royal Candy*) plus deterministic hash-based theme synthesizer for arbitrary custom prompts; optional Gemini (`google-genai`) and Groq structured JSON generation wrapped in strict `try/except` fallback.
  - `comfyui_builder.py`: Core SDXL graph (`CheckpointLoaderSimple`, `CLIPTextEncode` pos/neg, `EmptyLatentImage`, `KSampler`, `VAEDecode`, `SaveImage`) + optional `ImageRemoveBackground+` node when `include_rmbg=True`.
  - `video_ad.py`: `find_fail_ad_script` searches for a dramatic 5–10 move sequence ending in deadlock (or near-deadlock dramatic stuck state if board has generous empty tubes); Pillow draws crisp 540×960 vertical frames (gradient bg, hook banner, rounded glass tubes, interpolated pouring arc, pointer icon, progress bar, red `"STUCK! ONLY 1% SOLVE THIS"` flash & `"PLAY NOW"` CTA); PyAV encodes H.264 `yuv420p` `.mp4` at 20–24fps + Pillow writes optimized `.gif`.

- [ ] **Step 4: Run tests to verify pass & commit**
  - Run: `python -m pytest backend/tests/test_automation.py -v`
  - Expected: All 3 tests PASS and real MP4/GIF generated in `<6s`.
  - Commit: `git add backend/automation/ backend/tests/test_automation.py && git commit -m "feat: add GenAI theme engine, ComfyUI dual exporter, and PyAV 9:16 Fail-Ad video renderer"`

---

### Task 6: FastAPI Application & All REST Routers

**Files:**
- Create: `backend/routers/__init__.py`
- Create: `backend/routers/levels.py`
- Create: `backend/routers/ai.py`
- Create: `backend/routers/telemetry.py`
- Create: `backend/routers/analytics.py`
- Create: `backend/routers/ml.py`
- Create: `backend/routers/genai.py`
- Create: `backend/main.py`
- Test: `backend/tests/test_api.py`

**Interfaces:**
- Consumes: All modules from Tasks 1–5.
- Produces: Complete REST API mounted at `/api/*` matching Section 6 of the spec.

- [ ] **Step 1: Write failing integration tests in `backend/tests/test_api.py`**
```python
from fastapi.testclient import TestClient
from backend.main import app

client = TestClient(app)

def test_health_and_levels_scoping_and_cap():
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"
    r_lvls = client.get("/api/levels?player_id=tester-1")
    assert r_lvls.status_code == 200 and len(r_lvls.json()) >= 30

    # Save 20 custom levels for tester-cap, 21st must return 400
    payload = {"name": "Cap", "tubes": [[0,0,1,1],[1,1,0,0],[],[]], "mystery_counts": [0,0,0,0], "owner_player_id": "tester-cap"}
    for i in range(20):
        resp = client.post("/api/levels", json={**payload, "name": f"Cap {i}"})
        assert resp.status_code == 200
    assert client.post("/api/levels", json={**payload, "name": "Cap 21"}).status_code == 400
    # Isolation check: another visitor does not see tester-cap levels
    other_ids = [l["name"] for l in client.get("/api/levels?player_id=visitor-b").json()]
    assert "Cap 0" not in other_ids

def test_telemetry_flows_into_human_analytics():
    r = client.post("/api/telemetry/session", json={
        "player_id": "human-demo-1", "level_id": 1, "won": True, "gave_up": False,
        "deadlock_hit": False, "moves_count": 5, "optimal_moves": 4, "duration_sec": 12.5,
        "undo_count": 0, "restart_count": 0, "hint_count": 1, "extra_tube_used": 0
    })
    assert r.status_code == 200
    ov = client.get("/api/analytics/overview?source=human").json()
    assert ov["summary"]["total_sessions"] >= 1

def test_unsolvable_analyze_and_video_path_traversal_blocked():
    bad = client.post("/api/levels/analyze", json={"tubes": [[0,1,0,1],[1,0,1,0],[2,2,2,2],[3,3,3,3]], "mystery_counts": [0,0,0,0]})
    assert bad.status_code == 200 and bad.json()["solvable"] is False
    trav = client.get("/api/genai/videos/..%2F..%2Fdata%2Fwatersort.db")
    assert trav.status_code in (400, 404)
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `python -m pytest backend/tests/test_api.py -v`
  - Expected: FAIL (`ModuleNotFoundError`).

- [ ] **Step 3: Implement all 6 router modules and `backend/main.py`**
  - `main.py` lifespan calls `init_db()`, seeds empty DB, and preloads `PPOInferenceAgent`, `LevelDifficultyMLPredictor`, and `ChurnMLPredictor` onto `app.state`.
  - `/api/genai/videos/{filename}` validates `re.fullmatch(r"[A-Za-z0-9_\-]+\.(mp4|gif)", filename)` and resolves strictly inside `VIDEO_OUTPUT_DIR`.
  - `/api/analytics/overview` computes KPI cards, level funnel, win/booster rates, and Pearson $R^2$ between AI difficulty score and actual fail rate across `source in ("all", "human", "synthetic")`.
  - `/api/ai/batch-qa` caches or runs fast configurable episodes (`episodes_per_bot` default 5) across all 30 campaign levels in `<5s`.

- [ ] **Step 4: Run full backend test suite & commit**
  - Run: `python -m pytest backend/tests/ -v`
  - Expected: All backend unit + API tests PASS.
  - Commit: `git add backend/main.py backend/routers/ backend/tests/test_api.py && git commit -m "feat: implement FastAPI app and all REST API routers"`

---

### Task 7: Frontend Scaffolding, Shared TS Engine, Contexts & Tab 1 (Play Mode)

**Files:**
- Create: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/index.html`, `frontend/src/index.css`
- Create: `frontend/src/engine/watersort.ts`, `frontend/src/engine/sound.ts`
- Create: `frontend/src/api/client.ts`
- Create: `frontend/src/context/StudioContext.tsx`
- Create: `frontend/src/components/AppShell.tsx`, `frontend/src/components/TubeView.tsx`
- Create: `frontend/src/pages/PlayTab.tsx`, `frontend/src/App.tsx`, `frontend/src/main.tsx`
- Test: `frontend/src/engine/watersort.test.ts`

**Interfaces:**
- Consumes: Backend REST endpoints from Task 6.
- Produces:
  - `frontend/src/engine/watersort.ts`: `WaterSortState`, `legalMoves()`, `applyMove()`, `visibleTubes()`, `isWon()`, `isDeadlock()`, `addEmptyTube()` (100% parity with Python).
  - `frontend/src/api/client.ts`: Typed `api` object for every `/api/*` endpoint.
  - `frontend/src/context/StudioContext.tsx`: `useStudio()` exposing `playerId`, `activeTab`, `setActiveTab`, `activeTheme`, `setActiveTheme`, `levels`, `refreshLevels`, `selectedLevel`, `playCustomLevel(level)`.

- [ ] **Step 1: Scaffold Vite + React + TypeScript + Tailwind + Recharts + Lucide + Vitest**
  - Create `frontend/` via `npm.cmd create vite@latest` or direct files + `npm.cmd install react react-dom lucide-react recharts` and dev deps `tailwindcss @tailwindcss/vite vitest @types/react @types/react-dom typescript vite`.

- [ ] **Step 2: Write failing parity tests in `frontend/src/engine/watersort.test.ts`**
```ts
import { describe, it, expect } from 'vitest';
import { applyMove, isDeadlock, isWon, legalMoves, visibleTubes } from './watersort';

describe('WaterSort TS engine parity', () => {
  it('enforces visible-only pour boundary on mystery tubes', () => {
    const state = { tubes: [[0, 0, 1], [], [1, 1, 1, 0], [0]], mysteryCounts: [1, 0, 0, 0], capacity: 4 };
    expect(visibleTubes(state)[0]).toEqual([-1, 0, 1]);
    const step1 = applyMove(state, 0, 1);
    expect(step1.poured).toBe(1);
    const step2 = applyMove(step1.next, 0, 3);
    expect(step2.poured).toBe(1);
    expect(step2.next.tubes[0]).toEqual([0]);
    expect(step2.next.mysteryCounts[0]).toBe(0);
  });

  it('detects win and deadlock states', () => {
    expect(isWon({ tubes: [[0, 0, 0, 0], [1, 1, 1, 1], []], mysteryCounts: [0, 0, 0], capacity: 4 })).toBe(true);
    expect(isDeadlock({ tubes: [[0, 1, 0, 1], [1, 0, 1, 0]], mysteryCounts: [0, 0], capacity: 4 })).toBe(true);
    expect(legalMoves({ tubes: [[0, 0, 1, 1], []], mysteryCounts: [0, 0], capacity: 4 })).toEqual([[0, 1]]);
  });
});
```

- [ ] **Step 3: Run Vitest to verify failure, then implement TS engine, SoundFX, API client, Context, Shell, TubeView & PlayTab**
  - `TubeView.tsx`: Polished SVG glass bottle with specular highlight, liquid color wave layers, `?` mystery pattern overlay, selected lift animation, pouring tilt/stream highlight, and AI Hint source/target glow rings.
  - `PlayTab.tsx`: Level strip (Levels 1–30 + custom levels with difficulty badges), full gameplay with Undo/Restart/AI Hint/`+1 Empty Tube` (simulated Rewarded Ad modal, max 2 uses), Watch AI Play drawer (`A* Exact Solver` vs `PPO RL Agent`, speed `0.5x`–`4x`), sound mute toggle, and silent telemetry reporting on win/deadlock/give-up.
  - Stub tabs 2–5 as clean placeholders wired into `AppShell` until Tasks 8–9 replace them.

- [ ] **Step 4: Run Vitest & production build check, then commit**
  - Run: `npm.cmd --prefix frontend run test -- --run` and `npm.cmd --prefix frontend run build`
  - Expected: Vitest PASS and Vite build succeeds with zero TS errors.
  - Commit: `git add frontend/ && git commit -m "feat: scaffold React frontend with TS Water Sort engine and Tab 1 Play Mode"`

---

### Task 8: Tab 2 (Level Lab) & Tab 3 (AI Tester & RL Arena)

**Files:**
- Create: `frontend/src/pages/LevelLabTab.tsx`
- Create: `frontend/src/pages/AITesterTab.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `useStudio()`, `api`, `TubeView` from Task 7.

- [ ] **Step 1: Implement `frontend/src/pages/LevelLabTab.tsx`**
  - Visual tube editor (`4`–`14` tubes, color palette picker, click tube to push/pop cell, mystery layer stepper per tube, JSON import/export modal).
  - Procedural Level Generator panel (`num_colors`, `empty_tubes`, `target_difficulty`, `mystery_enabled`) calling `POST /api/levels/generate`.
  - Instant Solvability & ML Risk Analysis panel (`POST /api/levels/analyze`) showing Solvable badge, Optimal Moves, Difficulty Score, structural metrics, and ML-predicted Fail Rate & Booster Rate.
  - Auto-Balancer panel (target difficulty slider 10–95, `POST /api/levels/balance`) showing before/after diff table + "Apply Balanced" + "Save to Library" + "Play This Level" (switches directly to Tab 1).

- [ ] **Step 2: Implement `frontend/src/pages/AITesterTab.tsx`**
  - Single-Level Arena: Pick any level, run head-to-head comparison across `A* Solver`, `PPO RL Agent`, `Pro`, `Casual`, `Newbie` (`POST /api/ai/playtest`), displaying win rate, avg moves vs optimal, deadlock rate, and solve ms.
  - Batch QA Runner (`POST /api/ai/batch-qa`): Runs across all 30 levels, renders Recharts **Difficulty Curve (Level 1 → 30)** with highlighted red **Difficulty Spike** alerts + design recommendations, and 1-click export buttons (`CSV`, `JSON`, `Markdown`) via `POST /api/ai/export-report`.
  - RL Training Telemetry Panel (`GET /api/ai/ppo-metrics`): Recharts reward & win-rate progression curve from the real PPO training run.

- [ ] **Step 3: Wire `LevelLabTab` and `AITesterTab` into `frontend/src/App.tsx` & verify build**
  - Run: `npm.cmd --prefix frontend run build`
  - Expected: Clean TypeScript + Vite build with zero errors.
  - Commit: `git add frontend/src/ && git commit -m "feat: implement Level Lab (Tab 2) and AI Tester & RL Arena (Tab 3)"`

---

### Task 9: Tab 4 (Game Data & Analytics + ML) & Tab 5 (GenAI Creative & Video Ad Studio)

**Files:**
- Create: `frontend/src/pages/AnalyticsMLTab.tsx`
- Create: `frontend/src/pages/GenAITab.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `useStudio()`, `api`, `TubeView` from Task 7.

- [ ] **Step 1: Implement `frontend/src/pages/AnalyticsMLTab.tsx`**
  - Data source segmented toggle: `All Data (Real + Baseline)` | `Real Web Players Only` | `Synthetic Baseline` (`GET /api/analytics/overview`).
  - KPI Summary Cards (Total Sessions, Win Rate, Avg Moves Ratio, `+1 Tube` Booster Rate, Active Churn Risk %).
  - Recharts visual suite: (1) Level Funnel & Drop-off Rate bar/area chart, (2) Win Rate vs Booster Usage chart, (3) AI Difficulty Score vs Actual Player Fail Rate scatter plot displaying live $R^2$.
  - ML Predictor Workbench:
    - **Level Fail-Rate & Booster Predictor:** Pick any level → shows predicted Fail Rate, Extra-Tube Rate, Risk Tier, validation MAE/$R^2$, and horizontal Feature Importance bar chart.
    - **Player Churn Predictor Simulator:** Interactive sliders (`recent_loss_streak`, `deadlock_rate`, `undo_per_level`, `restart_per_level`, `extra_tube_used_rate`, etc.) + 3 preset player archetypes → live Churn Probability gauge, top risk drivers, and Retention Action recommendation.

- [ ] **Step 2: Implement `frontend/src/pages/GenAITab.tsx`**
  - Theme Reskin Studio: Prompt input + 6 one-click presets + collapsible API/Local ComfyUI settings drawer (`sessionStorage`-only Gemini key, Groq key, ComfyUI URL `http://127.0.0.1:8188`).
  - Live Theme Preview showing 10-color palette swatches, flavor names, art direction, SDXL prompt, live `TubeView` preview, and **"Apply Theme to Game"** button (updates Tab 1 immediately).
  - ComfyUI Workflow Panel: Toggle `Include RemBG node`, download **UI Workflow JSON** (`nodes`/`links`) or **API Prompt JSON** (`class_type`/`inputs`), plus **"Send to Local ComfyUI"** browser-direct `fetch()` button with inline `--enable-cors-header` helper tip and status feedback.
  - 9:16 Video Ad Studio: Select any level, style (`Fail Ad — Stuck at Last Move` vs `Pro Showcase`), editable Hook Headline → calls `POST /api/genai/video-ad` → displays inline HTML5 `<video controls loop>` player + download buttons for `.mp4`, `.gif`, and ad script `.json`.

- [ ] **Step 3: Wire `AnalyticsMLTab` and `GenAITab` into `frontend/src/App.tsx` & verify build**
  - Run: `npm.cmd --prefix frontend run build`
  - Expected: Clean TypeScript + Vite build with zero errors.
  - Commit: `git add frontend/src/ && git commit -m "feat: implement Analytics & ML Dashboard (Tab 4) and GenAI Creative & Video Ad Studio (Tab 5)"`

---

### Task 10: Deployment Packaging, Documentation & Full End-to-End Verification

**Files:**
- Create: `backend/Dockerfile`
- Create: `frontend/vercel.json`
- Create: `frontend/.env.example`
- Create: `README.md`

- [ ] **Step 1: Create deployment files and portfolio `README.md`**
  - `backend/Dockerfile`: `python:3.12-slim` (ensures smooth wheel installs on Linux HF Spaces), installs `requirements.txt`, copies `backend/`, exposes `7860`, runs `uvicorn backend.main:app --host 0.0.0.0 --port 7860`.
  - `frontend/vercel.json`: SPA catch-all rewrite to `/index.html`.
  - `README.md`: Clear project showcase (Vietnamese + English highlights), architecture overview, feature map aligned to Game AI Studio JD, local dev commands, and step-by-step free deploy guide (Vercel + Hugging Face Spaces).

- [ ] **Step 2: Run full automated test suites & live full-stack smoke test**
  - Run: `python -m pytest backend/tests/ -v` (all backend tests pass).
  - Run: `npm.cmd --prefix frontend run test -- --run` and `npm.cmd --prefix frontend run build` (all frontend tests + production build pass).
  - Single-command live server smoke test (sandbox rule: start uvicorn, probe `/api/health`, `/api/levels`, `/api/ai/hint`, `/api/ml/model-info`, `/api/genai/video-ad`, `/api/analytics/overview`, then cleanly terminate uvicorn).

- [ ] **Step 3: Final commit**
  - Commit: `git add backend/Dockerfile frontend/vercel.json frontend/.env.example README.md && git commit -m "chore: add Vercel & Hugging Face Spaces deployment configs and README"`

---

## Self-Review Check Summary
- **Spec coverage:** All 5 tabs, 30 campaign levels, visible-only Mystery pour rule, canonical A\*, PyTorch Maskable PPO, fog-of-war Persona Bots, 400-level offline ML corpus + 5,000-session seeded DB, dual ComfyUI export + browser-direct dispatch, 9:16 PyAV/Pillow Fail-Ad video renderer, and Vercel + HF Spaces deploy files are covered across Tasks 1–10.
- **Type & name consistency:** `WaterSortState`, `mystery_counts`/`mysteryCounts`, `owner_player_id`, `LevelDifficultyMLPredictor`, `ChurnMLPredictor`, and `/api/*` paths match across every task's `Interfaces` block.
- **Review Focus coverage:** All 5 high-risk edge cases have explicit tests pinned to their owning tasks (Tasks 1, 2, 4, 5, 6, 7).

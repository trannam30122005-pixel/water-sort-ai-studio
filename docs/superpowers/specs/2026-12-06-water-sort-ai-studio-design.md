# Water Sort AI Studio — System & Product Design

**Date:** 2026-12-06  
**Target Domain:** Puzzle / Hybrid-Casual Game Studio AI Workbench (Portfolio & Live Playable Web App)  
**Selected Architecture:** Approach A — React (Vite + TypeScript + Tailwind CSS) Frontend + FastAPI (Python) Backend

---

## 1. Intent & Why

Build a complete, publicly accessible web application that any recruiter, mentor, or player can open via a single URL to **play Water Sort Puzzle smoothly** while also inspecting a **full Game Studio AI Workbench** covering all three pillars of a Game AI Intern/Fresher role:

1. **AI for Level Design & Game Testing:** Exact solver + Reinforcement Learning (RL) agent + player persona bots that automatically playtest, evaluate difficulty, detect difficulty spikes, and auto-balance levels.
2. **Game Data & Analytics + Machine Learning:** Real web telemetry merged with a realistic baseline dataset, interactive KPI dashboards, and trained ML models predicting new-level fail/booster rates and player churn with explainable feature importance.
3. **Generative AI & Workflow Automation:** Theme reskin pipeline (palette, art prompts, SVG/generated bottle & background assets), valid ComfyUI workflow JSON export + optional local ComfyUI API bridge, and an automated Python **9:16 Fail-Ad Video Generator** (MP4/GIF).

### Goals
- Frictionless public web gameplay on desktop and mobile (60fps smooth pouring animations, synthesized audio, 30 progressively balanced levels).
- Every AI/ML/GenAI feature runs real algorithms and trained models—never hardcoded fake outputs.
- Zero-cost deployment path: Frontend on Vercel, Python AI Backend on Hugging Face Spaces (Docker, 16GB RAM CPU), pre-trained lightweight model artifacts bundled for sub-second web inference.
- Graceful offline/no-key operation: GenAI features work out of the box using built-in curated/algorithmic generators and ComfyUI JSON export, while seamlessly upgrading to live structured LLM generation (Gemini/Groq API key) and local ComfyUI raster asset dispatch when provided.

### Non-Goals
- No account registration, login walls, or OAuth (use an anonymous `player_id` UUID in `localStorage` so recruiters can play and generate telemetry immediately).
- No real-money payments or third-party ad network SDKs (simulate Rewarded Ad booster `+1 Empty Tube` directly in gameplay).
- No browser-triggered multi-hour GPU RL training by anonymous web visitors (RL and ML models are trained via reproducible Python CLI scripts in `backend/training/` and loaded as saved artifacts at server startup).

### Anti-Goals (Failure Conditions)
- Game feels sluggish or reloads on click (why Streamlit was rejected).
- AI features crash or show empty screens if an external API key or local GPU/ComfyUI server is unavailable.
- Unsolvable generated levels or illegal moves permitted by UI/solver discrepancy (game rules must be identical across TypeScript UI and Python engine).

---

## 2. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **Approach A: React (Vite + TS + Tailwind) + FastAPI (Python)** | Separate SPA frontend for 60fps gameplay & studio UI; Python FastAPI backend for Solver, RL, ML, Telemetry DB, and Video/GenAI automation. | Two codebases (`frontend/`, `backend/`) and two free deploy targets (Vercel + HF Spaces), but delivers commercial-grade gameplay smoothness and industry-standard full-stack AI architecture. | **Selected** |
| **Approach B: Pure Python Streamlit** | Single Python codebase deployed to one host. | Fast to prototype, but Streamlit reruns on interaction cause jarring visual flicker during liquid pouring and feel like an internal script rather than a playable web game. | Rejected |

---

## 3. Environment & Technical Constraints

- **Local Development Machine:** Windows 11, Python 3.14.0, PyTorch 2.13.0, Gymnasium 1.3.0, FastAPI 0.139.0, SQLAlchemy 2.0.48, Pillow 12.3.0, PyAV (`av 18.0.0`), NVIDIA GeForce RTX 3050 6GB GPU, Node.js v26.14.0 (`npm.cmd` / `npx.cmd` required on Windows PowerShell due to script execution policy).
- **Python 3.14 Compatibility:**
  - Implement **Maskable PPO** directly in clean, modular PyTorch + Gymnasium (`backend/ai/ppo_agent.py`) instead of depending on `sb3-contrib` (avoids Python 3.14 wheel incompatibilities, keeps inference lightweight, and demonstrates full ownership of PPO + action masking).
  - Use `scikit-learn` (`HistGradientBoostingRegressor/Classifier` or `RandomForest`) + `joblib` for ML models (reliable across Python 3.14 and Linux Docker; avoid brittle native extensions if wheels are unavailable).
  - Use **Pillow + PyAV (`av`)** for H.264 `.mp4` and `.gif` Fail-Ad rendering so no external system `ffmpeg.exe` installation is required on Windows or Docker.
- **Persistence:** SQLite via SQLAlchemy 2.0 by default (`backend/data/watersort.db`), configurable via `DATABASE_URL` environment variable for PostgreSQL/Supabase. On first boot with an empty DB, seed the 30 curated levels and 5,000 realistic synthetic player sessions.
- **Inference Latency Budget:**
  - Single-level A\* hint/solve (≤10 colors): `< 300ms` (with node expansion cap + fallback to weighted A\* so pathological states never hang the API).
  - PPO inference per step: `< 10ms` on CPU.
  - Batch playtest (e.g., 20 runs × 1 level or 5 runs × 30 levels): `< 5s` via fast Python engine.
  - Fail-Ad 9:16 MP4 render (6–10 seconds @ 24fps, 540×960): `< 6s`.

---

## 4. Core Game Rules & Shared Data Contracts

The game rules MUST be identical between the Python engine (`backend/engine/watersort.py`) and the TypeScript client (`frontend/src/engine/watersort.ts`).

### 4.1 Water Sort Mechanics
- **State representation:**
  - `capacity`: integer, fixed at `4` units per tube.
  - `tubes`: list of `N` tubes (`4 <= N <= 14`), where each tube is an array of color IDs (`0 .. K-1`) ordered bottom-to-top (index `0` is bottom, `-1` is top).
  - `mystery_counts`: optional array of length `N`, where `mystery_counts[i]` is the number of bottom cells in tube `i` currently hidden as `?`. Whenever pouring off top cells exposes a hidden cell (i.e., `len(tubes[i]) <= mystery_counts[i]`), `mystery_counts[i]` decreases to `max(0, len(tubes[i]) - 1)` so the new top cell is revealed.
- **Legal Move `(src, dst)`:**
  - `src != dst`
  - `len(tubes[src]) > 0`
  - `len(tubes[dst]) < capacity`
  - `len(tubes[dst]) == 0` OR `tubes[dst][-1] == tubes[src][-1]`
- **Pour Execution:**
  - Let `c = tubes[src][-1]` and `visible_len = len(tubes[src]) - mystery_counts[src]`.
  - Count `block = count of contiguous c at top of tubes[src]` **strictly within the visible portion (`<= visible_len`)** — a pour NEVER pulls hidden `?` units until they are uncovered on a subsequent move (authentic commercial Water Sort rule).
  - Transfer `k = min(block, capacity - len(tubes[dst]))` units of `c` from `src` to `dst`.
  - Update `mystery_counts[src]`: if `len(tubes[src]) > 0` and `len(tubes[src]) <= mystery_counts[src]`, set `mystery_counts[src] = len(tubes[src]) - 1` so the newly exposed top unit becomes visible.
- **AI Observability Rule (Builder Call):**
  - `astar` Solver and `AI Hint` operate on the full underlying board state (respecting the visible-block pour boundary) so solvability checks and optimal move counts are mathematically exact.
  - `ppo` RL Agent operates on full visible-channel + normalized color state (benchmarking policy learning against exact A\* on identical transitions).
  - Human-simulating Persona Bots (`newbie`, `casual`, `pro`) operate under **fog-of-war** (cannot see hidden `?` cells until revealed), so Mystery layers authentically increase simulated human fail rates and difficulty scores on Levels 16–30.
- **Win Condition:** Every non-empty tube has `len(tube) == capacity` and all `capacity` elements equal.
- **Deadlock Condition:** Not won and zero legal moves exist.
- **Boosters:**
  - `Undo`: restores previous `(tubes, mystery_counts)` snapshot from move stack (unlimited or tracked count).
  - `Restart`: resets to initial level state and increments `restart_count`.
  - `AI Hint`: calls backend A\* solver for the optimal next `(src, dst)` move from the current visible/full state; highlights `src -> dst` on screen.
  - `+1 Empty Tube` (Monetization Booster): appends one empty tube `[]` (max 2 uses per play session), shows a brief simulated Rewarded Ad confirmation modal, and sets `extra_tube_used += 1`.

### 4.2 Level JSON Schema
```json
{
  "id": 12,
  "name": "Level 12 — Neon Cascade",
  "difficulty_tier": "hard",
  "capacity": 4,
  "tubes": [[0, 1, 2, 0], [2, 1, 0, 2], [1, 2, 1, 0], [], []],
  "mystery_counts": [0, 0, 0, 0, 0],
  "optimal_moves": 11,
  "ai_difficulty_score": 68.5,
  "is_custom": false
}
```

### 4.3 Telemetry Session Schema
Stored in DB table `play_sessions`:
- `id` (UUID), `player_id` (anonymous UUID), `level_id` (int), `source` (`"human"` | `"synthetic"`)
- `won` (bool), `gave_up` (bool), `deadlock_hit` (bool)
- `moves_count` (int), `optimal_moves` (int), `duration_sec` (float)
- `undo_count` (int), `restart_count` (int), `hint_count` (int), `extra_tube_used` (int)
- `created_at` (timestamp)

---

## 5. Module Specifications (5 Web Tabs)

Global navigation shell: Top bar with logo (`Water Sort AI Studio`), 5 primary tabs (`Play`, `Level Lab`, `AI Tester`, `Analytics & ML`, `GenAI Studio`), active Theme indicator badge, and Backend status indicator.

### Tab 1: Play Mode (Playable Web Game)
- **Layout:** Left/top compact level selector strip (Levels 1–30 with star/completion badges + custom levels from Level Lab); center interactive game stage (responsive grid of glass tubes with smooth CSS/SVG liquid wave & pouring arc animation + Web Audio synthesized pour/pop/victory sounds with mute toggle); bottom control bar (`Undo`, `Restart`, `AI Hint`, `+1 Tube` booster, `Watch AI Play`).
- **Watch AI Play Drawer:** Lets user pick `A* Exact Solver` or `PPO RL Agent`, adjust playback speed (`0.5x`, `1x`, `2x`, `4x`), and watch the AI play live from the current board state with live move counter and win/deadlock readout.
- **Mystery Mode:** Levels 16–30 include progressive mystery-layer challenges (hidden bottom layers marked `?` that reveal as upper layers pour away).
- **Live Theme Application:** Automatically renders whichever theme (colors, liquid names, background gradient/image, bottle frame style) was selected or generated in Tab 5.
- **Telemetry Hook:** On win, give-up, or deadlock reset, sends `POST /api/telemetry/session` silently in the background.

### Tab 2: Level Lab (AI for Level Design)
- **Visual Level Editor:**
  - Add/remove tubes (`4`–`14`), pick a color swatch and click a tube to push/pop layers, toggle mystery count per tube.
  - Import/Export JSON buttons + "Play This Level" button (jumps straight into Tab 1 with the custom level) + "Save to Library".
  - **Custom Level Scoping (Builder Call):** Saved custom levels store `owner_player_id` (the visitor's anonymous `localStorage` UUID). `GET /api/levels?player_id=...` returns the 30 curated campaign levels plus that visitor's own saved custom levels (capped at 20 per visitor), keeping the public demo clean and spam-free across visitors.
- **Procedural Level Generator:**
  - Controls: `num_colors` (3–10), `empty_tubes` (2–3), `target_difficulty` (`easy` | `medium` | `hard` | `expert`), `mystery_enabled` (bool).
  - Algorithm (`backend/ai/level_gen.py`): Reverse-shuffle from solved state with anti-triviality constraints (avoid leaving monochrome tubes, encourage cross-tube color interleaving) followed by A\* solvability verification and difficulty scoring; loops up to candidate budget and picks closest to target difficulty.
- **Instant Solvability & Auto-Balancer:**
  - "Analyze Level" button calls `POST /api/levels/analyze` → returns `solvable` (bool), `optimal_moves`, `difficulty_score` (0–100), `structural_features` (color entropy, buried-color index, top-layer diversity), and predicted player `fail_rate` & `extra_tube_rate` from the ML model.
  - "Auto-Balance" button calls `POST /api/levels/balance` with a `target_difficulty_score` (slider 10–95) → runs bounded stochastic swap / hill-climbing search in Python, verifying solvability at each step, and returns the balanced level with a before/after diff table.

### Tab 3: AI Tester & RL Arena (AI/RL for Game Testing)
- **3 AI Agents:**
  1. **`astar` (Exact / Weighted A\* Solver):** Canonicalizes states by sorting tube tuples (eliminating tube-order symmetry—massive state-space reduction), prunes redundant moves (never pour a monochrome tube into an empty tube), uses an admissible/near-admissible heuristic (`number of color transitions + split colors`), with a configurable node cap (default 40,000 nodes; falls back to weighted A\* `w=1.5` if cap approached).
  2. **`ppo` (PyTorch Maskable PPO RL Agent):**
     - Fixed observation tensor encoding up to `MAX_TUBES=14` × `CAPACITY=4` normalized color/fill features + legal-action mask of size `14 * 14 = 196`.
     - Action masking zeroes logits of illegal `(src, dst)` moves before softmax sampling/argmax, guaranteeing 100% legal actions.
     - Reward shaping: `+0.3` on completing a monochrome tube, `+0.05` on consolidating same-color blocks, `-0.02` per step penalty, `-0.1` on reversing previous move, `+5.0` on win, `-2.0` on deadlock/timeout.
     - Trained offline via `backend/training/train_ppo.py` using curriculum learning (3→8 colors) on RTX 3050 GPU; saves lightweight checkpoint (`backend/artifacts/ppo_watersort.pt`, <5MB) + training curve metrics JSON (`ppo_training_metrics.json`) displayed in the UI!
  3. **Persona Bots (`newbie`, `casual`, `pro`):**
     - `newbie`: picks random legal non-trivial move (85%) or greedy match (15%) — simulates distracted/novice players.
     - `casual`: greedy heuristic prioritizing immediate color merges and freeing empty tubes, with 20% noisy suboptimal moves.
     - `pro`: 2-ply lookahead heuristic avoiding dead-end states.
- **Single-Level Arena & Batch QA Runner:**
  - Compare all agents head-to-head on any level (Win Rate, Avg Moves vs Optimal, Deadlock Rate, Avg Solve Time).
  - **Batch Playtest All 30 Levels:** Runs configurable episodes per level across personas + solver; renders the **Difficulty Curve (Level 1 → 30)** chart and automatically flags **Difficulty Spikes** (where `score[L] - score[L-1] > 18` or `casual_win_rate` drops >25% between consecutive levels) with actionable design suggestions.
  - **RL Training Telemetry Panel:** Displays the actual PPO training reward & win-rate progression curve loaded from `ppo_training_metrics.json`.
  - **One-Click QA Report Export:** Downloads a clean CSV, JSON, or Markdown QA balancing report generated by Python.

### Tab 4: Game Data & Analytics + ML Predictor
- **Data Foundation:**
  - Seeder (`backend/training/seed_data.py`) generates 5,000 realistic player sessions across Levels 1–30 grounded in each level's actual AI-evaluated difficulty (realistic funnel drop-off, spikes at intentionally tricky levels like Level 12 & Level 22, higher `+1 Tube` booster usage when deadlocks occur).
  - Toggle filter in UI: `All Data (Real + Baseline)` vs `Real Web Players Only` so recruiters can play 1 round in Tab 1, switch to Tab 4, and immediately see their own session appear in live metrics!
- **KPI Dashboard (Recharts):**
  - Summary cards: Total Sessions, Overall Win Rate, Avg Moves Ratio (`actual/optimal`), Booster (`+1 Tube`) Trigger Rate, Active Churn Risk %.
  - Charts:
    1. **Level Funnel & Drop-off Rate** (bar/area chart across Levels 1–30).
    2. **Win Rate & Booster Usage by Level** (grouped bar/line chart).
    3. **AI Difficulty Score vs Actual Player Fail Rate** (scatter plot with $R^2$ correlation readout—proving the AI tester predicts real player difficulty).
- **2 Trained Machine Learning Models (`backend/training/train_ml.py`):**
  1. **Level Fail-Rate & Booster Predictor (Builder Call — Offline Diverse Corpus):**
     - Training corpus: `train_ml.py` generates **400 diverse procedural levels** (3–10 colors, 1–3 empty tubes, 0–50% mystery ratios) evaluated via A\* Solver + fog-of-war Persona Bots to produce realistic ground-truth fail rates and `+1 Tube` trigger rates, split 80/20 for unbiased validation (avoiding overfitting on just the 30 campaign levels so predictions generalize accurately to custom Tab 2 levels).
     - Features: `num_colors`, `num_tubes`, `empty_tubes`, `color_entropy`, `buried_depth_mean`, `mystery_ratio`, `optimal_moves`, `casual_win_rate`, `casual_deadlock_rate`.
     - Models: `RandomForestRegressor` / `HistGradientBoostingRegressor` predicting `expected_fail_rate` and `expected_extra_tube_rate`, saved to `backend/artifacts/level_predictor.joblib` with holdout MAE/$R^2$ and permutation feature importances.
     - UI: Pick any level (including custom ones from Tab 2) → displays predicted Fail Rate, Booster Rate, Risk Tier, and horizontal Feature Importance bar chart.
  2. **Player Churn Predictor:**
     - Features (per player rolling window): `recent_loss_streak`, `recent_win_rate`, `avg_moves_over_optimal`, `deadlock_rate`, `undo_per_level`, `restart_per_level`, `extra_tube_used_rate`, `avg_duration_sec`, `highest_level_reached`.
     - Model: `HistGradientBoostingClassifier` (or `RandomForestClassifier`) predicting 7-day churn probability, saved to `backend/artifacts/churn_predictor.joblib` with validation ROC-AUC/F1 and feature importances.
     - UI: Interactive **"Player Behavior Simulator"** sliders (adjust loss streak, deadlock rate, restarts, etc.) + preset player archetypes (*Engaged Casual*, *Frustrated Stuck Player*, *Whale Booster User*) → live Churn Probability gauge + top contributing risk factors + retention action recommendation (e.g., *"Trigger dynamic free +1 Tube offer on next fail"*).

### Tab 5: GenAI Creative & Workflow Automation Studio
- **1. Theme Reskin & Art Asset Pipeline:**
  - User enters a Theme Prompt (e.g., *"Matcha Boba Cafe"*, *"Alchemist Potion Lab"*, *"Cyberpunk Neon Bar"*) or clicks a quick preset.
  - Optional collapsible **"API / Local ComfyUI Settings"** bar (accepts Gemini API key, Groq API key, or Local ComfyUI URL `http://127.0.0.1:8188`; persisted only in browser `sessionStorage`, never stored in DB).
  - **Without API key (Zero-Setup Mode):** Deterministic rich theme engine + curated creative library generates cohesive 10-color palette, themed liquid names, SVG bottle frame styling, procedural canvas/SVG background art, and detailed SDXL image-gen prompts.
  - **With Gemini/Groq API key (Builder Call — Structured LLM Scope):** Calls live LLM (`google-genai` / `groq`) strictly for structured text/JSON generation (bespoke palette hex codes, liquid flavor names, art direction, marketing ad hooks, and SDXL image-gen prompts). Live web visuals and Pillow video ads render via deterministic themed SVG/CSS/gradient skins (instant, zero paid-image quota errors), while raster asset generation uses ComfyUI.
  - **ComfyUI Integration & Security Topology (Builder Call):**
    - Backend builds and exports **both** formats: (1) a **vanilla drag-and-drop ComfyUI UI Workflow JSON** (`nodes`/`links` using standard core SDXL nodes so any stock ComfyUI opens it without missing-node errors, with an optional toggle to include a `RMBG` background-removal node), and (2) a **ComfyUI API Prompt JSON** (`class_type`/`inputs`) for headless automation.
    - Live local dispatch (`Send to Local ComfyUI`) executes **browser-direct** from the frontend to the user's local `http://127.0.0.1:8188/prompt` (with an inline hint to launch ComfyUI with `--enable-cors-header`), avoiding SSRF risks on the public cloud backend and working seamlessly during local demos.
  - **"Apply Theme to Game" Button:** Immediately re-skins Tab 1 (Play Mode) with the generated palette, background, and tube styling.
- **2. Automated 9:16 Fail-Ad Video Generator (Python Automation):**
  - User selects any Level, Theme, Ad Style (`Fail Ad — Stuck at Last Move` or `Pro Showcase — Fast Solve`), and Hook Headline (auto-written by LLM/templates, editable by user).
  - Backend (`backend/automation/video_ad.py`):
    - For **Fail Ad**, runs a specialized Python **Deadlock Script Finder** (DFS/beam search for an appealing 6–10 move sequence that makes early progress then hits a dramatic unrecoverable deadlock!).
    - Renders crisp **540×960 (9:16 vertical)** frames using **Pillow** (themed gradient background, bold top hook banner, glowing glass tubes, smooth interpolated pouring arcs, animated pointing finger cursor, move counter, red `"STUCK! ONLY 1% SOLVE THIS"` flash & `"PLAY NOW"` CTA card).
    - Encodes real H.264 **`.mp4`** via **PyAV (`av`)** + **`.gif`** preview via Pillow, served via `/api/genai/videos/{filename}`.
  - UI displays an inline HTML5 `<video>` player + download buttons for `.mp4`, `.gif`, and ad script `.json`.

---

## 6. REST API Surface (Summary)

All routes prefixed with `/api`:

- **Health & Levels:**
  - `GET /api/health` — status, loaded ML/RL artifact flags, DB counts
  - `GET /api/levels?player_id=...` — list 30 curated levels + visitor's own custom levels
  - `GET /api/levels/{id}` — get single level
  - `POST /api/levels` — save custom level (scoped to `owner_player_id`, max 20/visitor)
  - `POST /api/levels/generate` — procedural level generation
  - `POST /api/levels/analyze` — solvability, A\* optimal moves, structural metrics, ML fail/booster prediction
  - `POST /api/levels/balance` — auto-balance level toward target difficulty score
- **AI Solver & Playtester:**
  - `POST /api/ai/hint` — next optimal move from current board state
  - `POST /api/ai/solve` — full move sequence from `astar`, `ppo`, or persona bot (for "Watch AI Play")
  - `POST /api/ai/playtest` — run N simulations across selected bots on 1 level
  - `POST /api/ai/batch-qa` — run batch QA across all 30 levels + difficulty curve + spike detection
  - `GET /api/ai/ppo-metrics` — PPO training reward/win-rate curve & model card
  - `POST /api/ai/export-report` — export QA report as CSV/JSON/Markdown
- **Telemetry, Analytics & ML:**
  - `POST /api/telemetry/session` — record completed/abandoned human play session
  - `GET /api/analytics/overview?source=all|human|synthetic` — KPIs, level funnel, AI-vs-actual scatter + $R^2$
  - `POST /api/ml/predict-level` — predict fail rate & extra-tube rate + feature importance
  - `POST /api/ml/predict-churn` — predict churn probability + feature importance + retention action
  - `GET /api/ml/model-info` — validation metrics (MAE, $R^2$, ROC-AUC, F1) for both ML models
- **GenAI & Automation:**
  - `POST /api/genai/theme` — generate theme palette, prompts, SVG skin (optional live Gemini/Groq key)
  - `POST /api/genai/comfyui-workflow` — generate downloadable ComfyUI workflow JSON (optional dispatch to local ComfyUI URL)
  - `POST /api/genai/video-ad` — render 9:16 Fail-Ad or Showcase MP4/GIF video
  - `GET /api/genai/videos/{filename}` — stream/download rendered video

---

## 7. Repository Layout & Deployment Blueprint

```text
water-sort-ai-studio/
├── docs/superpowers/specs/
├── backend/
│   ├── main.py                 # FastAPI app, CORS, startup artifact & DB loader
│   ├── config.py               # Env settings (DATABASE_URL, CORS_ORIGINS, paths)
│   ├── db/                     # SQLAlchemy models & session management
│   ├── engine/                 # Core Water Sort rules, state hashing, feature extraction
│   ├── ai/                     # A* solver, Maskable PPO network/inference, Persona bots, Level Gen & Balancer
│   ├── ml/                     # Level predictor & Churn predictor inference wrappers
│   ├── automation/             # GenAI theme engine, ComfyUI workflow builder, PyAV/Pillow Video Ad renderer
│   ├── routers/                # FastAPI route modules (levels, ai, telemetry, analytics, ml, genai)
│   ├── training/               # Reproducible CLI scripts: build_levels.py, train_ppo.py, seed_data.py, train_ml.py
│   ├── artifacts/              # Committed pre-trained ppo_watersort.pt, *.joblib, ppo_training_metrics.json, levels_30.json
│   ├── tests/                  # Pytest unit & API integration tests
│   ├── requirements.txt
│   └── Dockerfile              # Ready for Hugging Face Spaces (port 7860)
├── frontend/
│   ├── src/
│   │   ├── engine/             # Identical TS Water Sort state/move engine + SoundFX
│   │   ├── api/                # Typed Axios/fetch client with VITE_API_BASE_URL
│   │   ├── context/            # Active Theme & Player Session context
│   │   ├── components/         # Tube SVG + pour animation, LevelPicker, Charts, Modals
│   │   └── pages/              # PlayTab, LevelLabTab, AITesterTab, AnalyticsMLTab, GenAITab
│   ├── package.json
│   └── vercel.json             # SPA rewrite rules for Vercel deploy
└── README.md                   # Portfolio showcase README + local run & free deploy guide (Vercel + HF Spaces)
```

---

## 8. Left to the Builder

- Exact visual design system tokens (spacing, typography, dark studio slate theme vs neon accents, glass tube SVG refraction details).
- Exact PPO hyperparameters (learning rate, clip epsilon, entropy bonus, total timesteps) provided the trained checkpoint demonstrably outperforms the random/newbie baseline on 4–6 color boards and completes training cleanly within ~5–15 minutes on the local RTX 3050 GPU.
- Exact synthetic data distributions and noise parameters provided the seeded dataset exhibits realistic level funnel drop-off, intentional difficulty spikes, and strong positive correlation ($R^2 > 0.6$) between AI difficulty score and player fail rate.
- Exact UI loading states, toast notifications, and responsive breakpoints for mobile touch gameplay.

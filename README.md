---
title: Water Sort AI Studio
emoji: 🧪
colorFrom: blue
colorTo: green
sdk: docker
app_port: 7860
---

# Water Sort AI Studio

**Playable Web Puzzle Game + AI/RL Level Testing + ML Game Analytics + GenAI Creative & Video-Ad Automation**

Built as an end-to-end Game Studio AI Workbench covering the full production loop of a Casual / Hybrid-Casual Puzzle Studio:

> **Level Lab (Design & Auto-Balance)** ➔ **AI & RL Playtest Arena (A\* + Maskable PPO + Fog-of-War Personas)** ➔ **Live Telemetry & ML Predictors (Difficulty & Churn)** ➔ **GenAI Theme Reskin, ComfyUI Workflows & 9:16 Video Ad Automation**

---

## Core Modules (5 Web Tabs)

1. **Play Game (Live Playable Web App)**
   - Smooth 60fps desktop & mobile gameplay with Web Audio synthesized SFX, 30 progressively balanced campaign levels (Levels 16–30 feature commercial **Mystery `?` layers** with authentic visible-only pour rules).
   - Hybrid-casual mechanics: `Undo`, `Restart`, `AI Hint` (A\* optimal move), simulated Rewarded Ad **`+1 Empty Tube` Booster**, and **Watch AI Play Live** (`A* Exact Solver` vs. `Maskable PPO RL Agent`).
   - Anonymous zero-login telemetry silently feeds live player sessions into Tab 4.
2. **Level Lab (AI for Level Design)**
   - Visual tube editor (`4–14` tubes, mystery depth toggles, JSON import/export, per-visitor custom library up to 20 levels).
   - **Procedural Level Generator** (100% A\*-verified solvable) + **Instant AI/ML Pre-Release Evaluator** + **AI Auto-Balancer** targeting any difficulty score (`10–95`).
3. **AI & RL Tester (Automated Game Testing)**
   - Head-to-head comparison across **Canonical A\* Solver**, **PyTorch Maskable PPO RL Agent** (SL warm-start + GAE online fine-tuning), and **Fog-of-War Persona Bots** (`Newbie`, `Casual`, `Pro`).
   - **Batch QA Runner** across all 30 campaign levels with **Difficulty Curve**, automatic **Difficulty Spike Detector** (flagging Levels 12 & 22), real PPO training telemetry, and 1-click **CSV / Markdown / JSON** QA report export.
4. **Game Data & Analytics + ML Predictors**
   - Live KPI Dashboard merging real web gameplay with 5,000 calibrated baseline sessions (Level Funnel, Win vs. `+1 Tube` Booster rates, AI-vs-Actual Fail Rate correlation $R^2$).
   - **ML Model 1 (`RandomForestRegressor`):** Trained on 400 diverse procedural levels (`R² = 0.955`) to predict pre-release player Fail Rate & Booster trigger rate + permutation feature importances.
   - **ML Model 2 (`RandomForestClassifier`):** Trained on 3,000 behavioral profiles (`ROC-AUC = 0.909`) with an interactive **Player Churn Risk Simulator** & automated retention action advisor.
5. **GenAI Creative & Workflow Automation Studio**
   - **Theme Reskin Pipeline:** Works zero-setup offline (6 studio presets + procedural palette/art-direction synthesizer) or upgrades live via **Gemini / Groq API** (key stored only in browser `sessionStorage`), re-skinning Tab 1 live.
   - **ComfyUI Integration:** Exports both **drag-and-drop UI Workflow JSON** (vanilla SDXL nodes + optional `RemBG` cutout toggle) and **API Prompt JSON**, plus browser-direct dispatch to local ComfyUI (`127.0.0.1:8188 --enable-cors-header`).
   - **Automated 9:16 Video Ad Renderer (Pillow + PyAV):** Scripts a viral **"Fail Ad"** (deliberately steering into a dramatic deadlock) or **"Pro Showcase"** and encodes real H.264 `.mp4` + `.gif` vertical creatives playable and downloadable right in the browser.

---

## Run Locally

### 1. Start Backend (FastAPI + AI/RL/ML)
```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```
API docs available at `http://127.0.0.1:8000/docs`.

*(Optional — re-run reproducible offline training pipelines anytime:)*
```bash
python -m backend.training.build_levels
python -m backend.training.train_ppo
python -m backend.training.train_ml
```

### 2. Start Frontend (React + Vite + TypeScript)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Free Public Deployment Guide (Vercel + Hugging Face Spaces)

1. **Backend → Hugging Face Spaces (Free 16GB RAM Docker):**
   - Create a new **Docker Space** on Hugging Face, push this repository, and point the Space's `Dockerfile` to `backend/Dockerfile` (or copy `backend/Dockerfile` to repo root).
   - Set env var `ADMIN_PASSCODE` (defaults to `admin123` locally — change this in production!) to protect Admin Studio tabs & APIs (`Level Lab`, `AI/RL Tester`, `Analytics & ML`, `GenAI/Video Ad`) from public players.
   - Set optional env var `DATABASE_URL` (e.g. Supabase PostgreSQL) for persistent cross-restart telemetry, or keep default SQLite.
   - Your API will be live at `https://<your-user>-<your-space>.hf.space`.
2. **Frontend → Vercel (Free Static SPA):**
   - Import this repository in Vercel with **Root Directory = `frontend`**.
   - Add environment variable: `VITE_API_BASE_URL=https://<your-user>-<your-space>.hf.space`.
   - Deploy:
     - **Public players** opening `https://your-app.vercel.app/` see only the clean **Water Sort Puzzle** game (with quick theme switching & real gameplay telemetry).
     - **Admins / Recruiters** click the **Admin** lock button in the top-right (or open `https://your-app.vercel.app/?admin=<YOUR_ADMIN_PASSCODE>`) to unlock all 5 Studio Workbench tabs!

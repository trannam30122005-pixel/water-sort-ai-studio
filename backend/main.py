from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.ai.ppo_agent import PPOInferenceAgent
from backend.config import ARTIFACTS_DIR, CORS_ORIGINS
from backend.db.models import LevelRecord, PlaySessionRecord
from backend.db.seed import seed_if_empty
from backend.db.session import SessionLocal, init_db
from backend.ml.predictors import ChurnMLPredictor, LevelDifficultyMLPredictor
from backend.routers import admin, ai, analytics, genai, levels, ml, telemetry


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_if_empty(db)

    app.state.ppo_agent = PPOInferenceAgent.load(ARTIFACTS_DIR / "ppo_watersort.pt")
    lvl_path = ARTIFACTS_DIR / "level_predictor.joblib"
    churn_path = ARTIFACTS_DIR / "churn_predictor.joblib"
    app.state.level_predictor = LevelDifficultyMLPredictor.load(lvl_path) if lvl_path.exists() else None
    app.state.churn_predictor = ChurnMLPredictor.load(churn_path) if churn_path.exists() else None
    yield


app = FastAPI(
    title="Water Sort AI Studio API",
    version="1.0.0",
    description="Playable Water Sort Puzzle + AI/RL Level Testing + ML Game Analytics + GenAI Automation API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(admin.router)
app.include_router(levels.router)
app.include_router(ai.router)
app.include_router(telemetry.router)
app.include_router(analytics.router)
app.include_router(ml.router)
app.include_router(genai.router)


@app.get("/api/health")
def health_check() -> dict:
    with SessionLocal() as db:
        lvl_cnt = db.query(LevelRecord).count()
        sess_cnt = db.query(PlaySessionRecord).count()
    return {
        "status": "ok",
        "ppo_loaded": bool(getattr(app.state, "ppo_agent", None) and app.state.ppo_agent.is_trained),
        "level_ml_loaded": getattr(app.state, "level_predictor", None) is not None,
        "churn_ml_loaded": getattr(app.state, "churn_predictor", None) is not None,
        "levels_in_db": lvl_cnt,
        "sessions_in_db": sess_cnt,
    }

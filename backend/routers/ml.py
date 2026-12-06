from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from backend.auth import require_admin
from backend.engine.watersort import CAPACITY, WaterSortState, validate_level
from backend.ml.predictors import get_ml_model_info

router = APIRouter(prefix="/api/ml", tags=["ml"], dependencies=[Depends(require_admin)])


class PredictLevelRequest(BaseModel):
    tubes: list[list[int]]
    mystery_counts: list[int] | None = None
    capacity: int = CAPACITY


class PredictChurnRequest(BaseModel):
    recent_loss_streak: float = Field(2, ge=0, le=20)
    recent_win_rate: float = Field(0.5, ge=0.0, le=1.0)
    avg_moves_over_optimal: float = Field(1.35, ge=0.5, le=5.0)
    deadlock_rate: float = Field(0.3, ge=0.0, le=1.0)
    undo_per_level: float = Field(1.5, ge=0.0, le=20.0)
    restart_per_level: float = Field(1.0, ge=0.0, le=20.0)
    extra_tube_used_rate: float = Field(0.2, ge=0.0, le=1.0)
    avg_duration_sec: float = Field(55.0, ge=5.0, le=600.0)
    highest_level_reached: float = Field(10, ge=1, le=30)


@router.get("/model-info")
def api_model_info() -> dict[str, Any]:
    return get_ml_model_info()


@router.post("/predict-level")
def api_predict_level(body: PredictLevelRequest, request: Request) -> dict[str, Any]:
    errs = validate_level(body.tubes, body.mystery_counts, body.capacity)
    if errs:
        raise HTTPException(status_code=422, detail="; ".join(errs))
    predictor = getattr(request.app.state, "level_predictor", None)
    if predictor is None:
        raise HTTPException(status_code=503, detail="Level ML predictor artifact not loaded.")
    state = WaterSortState.from_lists(body.tubes, body.mystery_counts, body.capacity)
    return predictor.predict(state)


@router.post("/predict-churn")
def api_predict_churn(body: PredictChurnRequest, request: Request) -> dict[str, Any]:
    predictor = getattr(request.app.state, "churn_predictor", None)
    if predictor is None:
        raise HTTPException(status_code=503, detail="Churn ML predictor artifact not loaded.")
    return predictor.predict(body.model_dump())

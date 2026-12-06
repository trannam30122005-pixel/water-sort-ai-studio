from __future__ import annotations

import re
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend.auth import require_admin
from backend.automation.comfyui_builder import build_comfyui_api_prompt, build_comfyui_ui_workflow
from backend.automation.theme_engine import PRESET_THEMES, generate_theme
from backend.automation.video_ad import render_video_ad
from backend.config import VIDEO_OUTPUT_DIR
from backend.engine.watersort import CAPACITY, WaterSortState, validate_level

router = APIRouter(prefix="/api/genai", tags=["genai"])
SAFE_VIDEO_NAME_RE = re.compile(r"^[A-Za-z0-9_\-]+\.(mp4|gif)$")


class ThemeRequest(BaseModel):
    prompt: str = Field("Crystal Lab", min_length=1, max_length=200)
    provider: Literal["offline", "gemini", "groq"] = "offline"
    api_key: str | None = None


class ComfyUIWorkflowRequest(BaseModel):
    sdxl_prompt: str = Field(..., min_length=3, max_length=1200)
    negative_prompt: str = "blurry, text, watermark, low contrast, cluttered background"
    include_rmbg: bool = False
    seed: int = 42


class VideoAdRequest(BaseModel):
    tubes: list[list[int]]
    mystery_counts: list[int] | None = None
    capacity: int = CAPACITY
    theme: dict[str, Any]
    style: Literal["fail_ad", "pro_showcase"] = "fail_ad"
    hook_text: str | None = None


@router.get("/presets")
def api_theme_presets() -> list[dict[str, Any]]:
    return [{**v, "used_fallback": False, "fallback_reason": None} for v in PRESET_THEMES.values()]


@router.post("/theme", dependencies=[Depends(require_admin)])
def api_generate_theme(body: ThemeRequest) -> dict[str, Any]:
    return generate_theme(prompt=body.prompt, provider=body.provider, api_key=body.api_key)


@router.post("/comfyui-workflow", dependencies=[Depends(require_admin)])
def api_comfyui_workflow(body: ComfyUIWorkflowRequest) -> dict[str, Any]:
    return {
        "ui_workflow": build_comfyui_ui_workflow(
            sdxl_prompt=body.sdxl_prompt,
            negative_prompt=body.negative_prompt,
            include_rmbg=body.include_rmbg,
            seed=body.seed,
        ),
        "api_prompt": build_comfyui_api_prompt(
            sdxl_prompt=body.sdxl_prompt,
            negative_prompt=body.negative_prompt,
            include_rmbg=body.include_rmbg,
            seed=body.seed,
        ),
    }


@router.post("/video-ad", dependencies=[Depends(require_admin)])
def api_render_video_ad(body: VideoAdRequest) -> dict[str, Any]:
    errs = validate_level(body.tubes, body.mystery_counts, body.capacity)
    if errs:
        raise HTTPException(status_code=422, detail="; ".join(errs))
    state = WaterSortState.from_lists(body.tubes, body.mystery_counts, body.capacity)
    result = render_video_ad(state=state, theme=body.theme, style=body.style, hook_text=body.hook_text)
    return {
        **result,
        "mp4_url": f"/api/genai/videos/{result['mp4_filename']}",
        "gif_url": f"/api/genai/videos/{result['gif_filename']}",
    }


@router.get("/videos/{filename}", dependencies=[Depends(require_admin)])
def api_get_video(filename: str) -> FileResponse:
    if not SAFE_VIDEO_NAME_RE.match(filename):
        raise HTTPException(status_code=400, detail="Invalid video filename.")
    target = (VIDEO_OUTPUT_DIR / filename).resolve()
    base = VIDEO_OUTPUT_DIR.resolve()
    if base not in target.parents or not target.exists():
        raise HTTPException(status_code=404, detail="Video not found.")
    media = "video/mp4" if filename.endswith(".mp4") else "image/gif"
    return FileResponse(path=target, media_type=media, filename=filename)

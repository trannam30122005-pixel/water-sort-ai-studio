from backend.automation.comfyui_builder import build_comfyui_api_prompt, build_comfyui_ui_workflow
from backend.automation.theme_engine import generate_theme
from backend.automation.video_ad import render_video_ad
from backend.config import VIDEO_OUTPUT_DIR
from backend.engine.watersort import WaterSortState


def test_theme_offline_and_bad_api_key_graceful_fallback():
    t1 = generate_theme("Matcha Boba Cafe", provider="offline")
    assert len(t1["palette"]) == 10 and not t1["used_fallback"]
    assert len(t1["liquid_names"]) == 10 and t1["sdxl_prompt"]

    t2 = generate_theme("Cyberpunk Bar", provider="gemini", api_key="INVALID_KEY_123")
    assert len(t2["palette"]) == 10 and t2["used_fallback"] and t2["fallback_reason"]


def test_comfyui_dual_formats_valid():
    ui = build_comfyui_ui_workflow("neon potion glass tube, game icon", "blurry", include_rmbg=False)
    assert "nodes" in ui and "links" in ui and all(n["type"] != "ImageRemoveBackground+" for n in ui["nodes"])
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
    assert res["frames_count"] >= 30

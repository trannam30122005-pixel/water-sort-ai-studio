from __future__ import annotations

import math
import random
import uuid
from typing import Any, Literal

import av
from PIL import Image, ImageDraw, ImageFont

from backend.ai.solver import solve_astar
from backend.config import VIDEO_OUTPUT_DIR
from backend.engine.watersort import WaterSortState

WIDTH = 540
HEIGHT = 960
FPS = 20


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip("#")
    if len(h) != 6:
        return (56, 189, 248)
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        ["arialbd.ttf", "DejaVuSans-Bold.ttf", "segoeuib.ttf"]
        if bold
        else ["arial.ttf", "DejaVuSans.ttf", "segoeui.ttf"]
    )
    for name in candidates:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def find_fail_ad_script(state: WaterSortState, max_moves: int = 10) -> tuple[list[tuple[int, int]], bool]:
    # Beam search intentionally steering toward an exciting early-progress -> sudden deadlock trap!
    beam: list[tuple[float, WaterSortState, list[tuple[int, int]]]] = [(0.0, state, [])]
    best_script: list[tuple[int, int]] = []
    best_tension = -1e9

    for depth in range(1, max_moves + 1):
        next_beam: list[tuple[float, WaterSortState, list[tuple[int, int]]]] = []
        for _, cur, path in beam:
            moves = cur.legal_moves(prune_redundant=False)
            if not moves:
                continue
            for m in moves[:10]:
                # Avoid immediate back-and-forth
                if path and (m[1], m[0]) == path[-1]:
                    continue
                nxt, _ = cur.apply_move(*m)
                if nxt.is_won():
                    continue
                n_path = path + [m]
                if nxt.is_deadlock():
                    if depth >= 3:
                        return n_path, True
                    continue
                n_legal = len(nxt.legal_moves(prune_redundant=True))
                empty_cnt = sum(1 for t in nxt.tubes if not t)
                # Prefer boards getting tighter (fewer empty tubes & legal moves) after step 2
                tension = -n_legal * 2.0 - empty_cnt * 6.0 + depth * 1.2
                if tension > best_tension:
                    best_tension = tension
                    best_script = n_path
                next_beam.append((tension, nxt, n_path))
        if not next_beam:
            break
        next_beam.sort(key=lambda item: item[0], reverse=True)
        beam = next_beam[:14]

    if not best_script:
        # Fallback: pick up to 6 non-reversing legal moves
        rng = random.Random(42)
        cur = state
        for _ in range(min(6, max_moves)):
            moves = cur.legal_moves(prune_redundant=True) or cur.legal_moves(prune_redundant=False)
            if not moves:
                break
            m = rng.choice(moves)
            best_script.append(m)
            cur, _ = cur.apply_move(*m)
        return best_script, cur.is_deadlock()
    return best_script, False


def _make_background(top_rgb: list[int], bot_rgb: list[int]) -> Image.Image:
    img = Image.new("RGB", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(img)
    r1, g1, b1 = top_rgb
    r2, g2, b2 = bot_rgb
    for y in range(HEIGHT):
        t = y / (HEIGHT - 1)
        r = int(r1 + (r2 - r1) * t)
        g = int(g1 + (g2 - g1) * t)
        b = int(b1 + (b2 - b1) * t)
        draw.line([(0, y), (WIDTH, y)], fill=(r, g, b))
    return img


def _tube_positions(n_tubes: int) -> list[tuple[int, int, int, int]]:
    # Arrange tubes cleanly into 1 or 2 rows inside the center playfield
    if n_tubes <= 5:
        rows = [n_tubes]
    else:
        top_n = math.ceil(n_tubes / 2)
        rows = [top_n, n_tubes - top_n]

    tube_w = 64 if max(rows) <= 5 else 54
    tube_h = 196 if len(rows) == 1 else 172
    gap_x = 22 if max(rows) <= 5 else 16
    positions: list[tuple[int, int, int, int]] = []
    start_y = 350 if len(rows) == 1 else 255
    row_gap_y = 225

    for r_idx, count in enumerate(rows):
        total_w = count * tube_w + (count - 1) * gap_x
        x0 = (WIDTH - total_w) // 2
        y0 = start_y + r_idx * row_gap_y
        for c_idx in range(count):
            positions.append((x0 + c_idx * (tube_w + gap_x), y0, tube_w, tube_h))
    return positions


def _render_frame(
    bg: Image.Image,
    state: WaterSortState,
    palette: list[tuple[int, int, int]],
    hook_text: str,
    theme_name: str,
    step_idx: int,
    total_steps: int,
    active_pour: tuple[int, int, float, tuple[int, int, int]] | None = None,
    finale: Literal["none", "stuck", "solved"] = "none",
    finale_pulse: float = 0.0,
) -> Image.Image:
    frame = bg.copy()
    draw = ImageDraw.Draw(frame, "RGBA")
    f_hook = _load_font(26, bold=True)
    f_sub = _load_font(16, bold=True)
    f_cta = _load_font(28, bold=True)
    f_q = _load_font(22, bold=True)

    # Top viral hook banner
    draw.rounded_rectangle([24, 34, WIDTH - 24, 134], radius=22, fill=(239, 68, 68, 235), outline=(255, 255, 255, 180), width=3)
    # Wrap hook text into up to 2 lines
    words = hook_text.upper().split()
    line1, line2 = [], []
    for w in words:
        if len(" ".join(line1 + [w])) <= 24:
            line1.append(w)
        else:
            line2.append(w)
    if line2:
        draw.text((WIDTH // 2, 65), " ".join(line1), font=f_hook, fill=(255, 255, 255, 255), anchor="mm")
        draw.text((WIDTH // 2, 102), " ".join(line2), font=f_hook, fill=(254, 240, 138, 255), anchor="mm")
    else:
        draw.text((WIDTH // 2, 84), " ".join(line1), font=f_hook, fill=(255, 255, 255, 255), anchor="mm")

    draw.text((WIDTH // 2, 164), f"WATER SORT AI STUDIO  •  {theme_name.upper()}", font=f_sub, fill=(148, 163, 184, 235), anchor="mm")

    positions = _tube_positions(len(state.tubes))
    vis = state.visible_tubes()

    for idx, (x, y, w, h) in enumerate(positions):
        lift = -18 if (active_pour is not None and active_pour[0] == idx) else 0
        ty = y + lift
        # Outer glass shell
        border_col = (250, 204, 21, 255) if (active_pour and idx in (active_pour[0], active_pour[1])) else (226, 232, 240, 175)
        draw.rounded_rectangle([x, ty, x + w, ty + h], radius=w // 2, fill=(255, 255, 255, 24), outline=border_col, width=3)
        # Rim lip
        draw.rounded_rectangle([x - 4, ty - 5, x + w + 4, ty + 8], radius=6, fill=(226, 232, 240, 160))

        # Liquid segments
        inner_pad = 6
        seg_h = (h - 24) // state.capacity
        tube_vis = vis[idx]
        for s_idx, col_id in enumerate(tube_vis):
            seg_bottom = ty + h - 8 - s_idx * seg_h
            seg_top = seg_bottom - seg_h + 2
            if col_id == -1:
                fill_rgba = (71, 85, 105, 235)
                draw.rounded_rectangle([x + inner_pad, seg_top, x + w - inner_pad, seg_bottom], radius=6, fill=fill_rgba)
                draw.text((x + w // 2, (seg_top + seg_bottom) // 2), "?", font=f_q, fill=(248, 250, 252, 235), anchor="mm")
            else:
                rgb = palette[col_id % len(palette)]
                draw.rounded_rectangle(
                    [x + inner_pad, seg_top, x + w - inner_pad, seg_bottom],
                    radius=6,
                    fill=(rgb[0], rgb[1], rgb[2], 245),
                )
        # Specular glass sheen
        draw.rounded_rectangle([x + 8, ty + 18, x + 14, ty + h - 22], radius=3, fill=(255, 255, 255, 70))

    # Draw animated pouring stream & pointer indicator
    if active_pour is not None:
        src_i, dst_i, prog, pour_rgb = active_pour
        sx, sy, sw, _ = positions[src_i]
        dx, dy, dw, _ = positions[dst_i]
        p1 = (sx + sw // 2, sy - 18)
        p2 = (dx + dw // 2, dy + 16)
        ctrl = ((p1[0] + p2[0]) // 2, min(p1[1], p2[1]) - 70)
        pts = []
        steps = 16
        for k in range(steps + 1):
            t = (k / steps) * min(1.0, prog * 1.4)
            bx = (1 - t) ** 2 * p1[0] + 2 * (1 - t) * t * ctrl[0] + t**2 * p2[0]
            by = (1 - t) ** 2 * p1[1] + 2 * (1 - t) * t * ctrl[1] + t**2 * p2[1]
            pts.append((bx, by))
        if len(pts) >= 2:
            draw.line(pts, fill=(pour_rgb[0], pour_rgb[1], pour_rgb[2], 240), width=10)
        # Animated tap cursor at target tube
        cx, cy = dx + dw // 2, dy + 55
        r_ring = int(20 + 6 * math.sin(prog * math.pi))
        draw.ellipse([cx - r_ring, cy - r_ring, cx + r_ring, cy + r_ring], outline=(255, 255, 255, 230), width=4, fill=(250, 204, 21, 90))

    # Bottom move bar & progress bar
    bar_y = 755
    draw.text((WIDTH // 2, bar_y - 24), f"MOVE {step_idx} / {max(1, total_steps)}", font=f_sub, fill=(226, 232, 240, 240), anchor="mm")
    draw.rounded_rectangle([64, bar_y, WIDTH - 64, bar_y + 16], radius=8, fill=(30, 41, 59, 220))
    fill_w = int((WIDTH - 128) * min(1.0, step_idx / max(1, total_steps)))
    if fill_w > 8:
        bar_col = (239, 68, 68, 245) if finale == "stuck" else (34, 197, 94, 245)
        draw.rounded_rectangle([64, bar_y, 64 + fill_w, bar_y + 16], radius=8, fill=bar_col)

    # Bottom CTA button
    cta_scale = int(6 * math.sin(finale_pulse * math.pi * 2)) if finale != "none" else 0
    cta_col = (239, 68, 68, 245) if finale == "stuck" else (16, 185, 129, 245)
    draw.rounded_rectangle(
        [80 - cta_scale, 815 - cta_scale // 2, WIDTH - 80 + cta_scale, 892 + cta_scale // 2],
        radius=38,
        fill=cta_col,
        outline=(255, 255, 255, 220),
        width=3,
    )
    cta_label = "TRY TO BEAT IT!" if finale == "stuck" else "PLAY FREE NOW"
    draw.text((WIDTH // 2, 853), cta_label, font=f_cta, fill=(255, 255, 255, 255), anchor="mm")

    # Finale dramatic overlay
    if finale == "stuck":
        draw.rounded_rectangle([38, 370, WIDTH - 38, 520], radius=24, fill=(127, 29, 29, 235), outline=(248, 113, 113, 255), width=4)
        draw.text((WIDTH // 2, 422), "STUCK! NO MOVES LEFT", font=f_cta, fill=(255, 255, 255, 255), anchor="mm")
        draw.text((WIDTH // 2, 472), "ONLY 1% FIND THE WINNING PATH!", font=f_sub, fill=(254, 240, 138, 255), anchor="mm")
    elif finale == "solved":
        draw.rounded_rectangle([38, 370, WIDTH - 38, 520], radius=24, fill=(6, 78, 59, 235), outline=(52, 211, 153, 255), width=4)
        draw.text((WIDTH // 2, 422), "GENIUS SOLVED!", font=f_cta, fill=(255, 255, 255, 255), anchor="mm")
        draw.text((WIDTH // 2, 472), "CAN YOU BEAT THE AI SCORE?", font=f_sub, fill=(167, 243, 208, 255), anchor="mm")

    return frame.convert("RGB")


def render_video_ad(
    state: WaterSortState,
    theme: dict[str, Any],
    style: Literal["fail_ad", "pro_showcase"] = "fail_ad",
    hook_text: str | None = None,
) -> dict[str, Any]:
    palette = [_hex_to_rgb(c) for c in theme.get("palette", [])] or [(56, 189, 248)] * 10
    bg = _make_background(
        theme.get("background_rgb_top", [9, 13, 31]),
        theme.get("background_rgb_bottom", [19, 27, 54]),
    )
    theme_name = str(theme.get("name", "Crystal Lab"))
    headline = (hook_text or theme.get("ad_hook") or "99% FAIL THIS LEVEL!").strip()

    if style == "pro_showcase":
        res = solve_astar(state, max_nodes=30000, weighted_fallback=True)
        script = res.moves[:12] if res.solvable else []
        ended_deadlock = False
    else:
        script, ended_deadlock = find_fail_ad_script(state, max_moves=9)

    frames: list[Image.Image] = []
    cur = state
    total_steps = max(1, len(script))

    # Intro hold (10 frames = 0.5s)
    intro = _render_frame(bg, cur, palette, headline, theme_name, 0, total_steps)
    frames.extend([intro] * 10)

    for idx, (src, dst) in enumerate(script, start=1):
        if not cur.can_pour(src, dst):
            break
        top_c = cur.tubes[src][-1]
        pour_rgb = palette[top_c % len(palette)]
        # 5 frames of pouring animation
        for f in range(5):
            prog = (f + 1) / 5.0
            frames.append(
                _render_frame(
                    bg, cur, palette, headline, theme_name, idx - 1, total_steps,
                    active_pour=(src, dst, prog, pour_rgb),
                )
            )
        cur, _ = cur.apply_move(src, dst)
        settled = _render_frame(bg, cur, palette, headline, theme_name, idx, total_steps)
        frames.extend([settled] * 4)

    finale_mode: Literal["stuck", "solved"] = "solved" if (style == "pro_showcase" and cur.is_won()) else "stuck"
    for f in range(26):
        frames.append(
            _render_frame(
                bg, cur, palette, headline, theme_name, len(script), total_steps,
                finale=finale_mode, finale_pulse=f / 26.0,
            )
        )

    uid = uuid.uuid4().hex[:10]
    mp4_name = f"ad_{style}_{uid}.mp4"
    gif_name = f"ad_{style}_{uid}.gif"
    mp4_path = VIDEO_OUTPUT_DIR / mp4_name
    gif_path = VIDEO_OUTPUT_DIR / gif_name

    # Encode H.264 MP4 via PyAV (no external ffmpeg required!)
    with av.open(str(mp4_path), mode="w") as container:
        stream = container.add_stream("h264", rate=FPS)
        stream.width = WIDTH
        stream.height = HEIGHT
        stream.pix_fmt = "yuv420p"
        for pil_img in frames:
            av_frame = av.VideoFrame.from_image(pil_img)
            for packet in stream.encode(av_frame):
                container.mux(packet)
        for packet in stream.encode():
            container.mux(packet)

    # Encode lightweight GIF preview (subsampled every 2nd frame @ 10fps, 360x640)
    gif_frames = [img.resize((360, 640), Image.Resampling.BILINEAR) for img in frames[::2]]
    gif_frames[0].save(
        gif_path,
        save_all=True,
        append_images=gif_frames[1:],
        duration=int(1000 / (FPS // 2)),
        loop=0,
        optimize=True,
    )

    return {
        "mp4_filename": mp4_name,
        "gif_filename": gif_name,
        "duration_sec": round(len(frames) / FPS, 2),
        "frames_count": len(frames),
        "script_moves": [list(m) for m in script],
        "ended_in_deadlock": bool(ended_deadlock or cur.is_deadlock()),
        "hook_text": headline,
    }

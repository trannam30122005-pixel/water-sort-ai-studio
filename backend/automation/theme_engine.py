from __future__ import annotations

import colorsys
import hashlib
import json
import re
from typing import Any, Literal

PRESET_THEMES: dict[str, dict[str, Any]] = {
    "crystal lab": {
        "name": "Crystal Lab",
        "palette": [
            "#38BDF8", "#F43F5E", "#10B981", "#F59E0B", "#A855F7",
            "#EC4899", "#06B6D4", "#84CC16", "#FB923C", "#6366F1",
        ],
        "liquid_names": [
            "Sky Serum", "Ruby Elixir", "Emerald Gel", "Amber Ion", "Amethyst Flux",
            "Rose Plasma", "Cyan Isotope", "Lime Catalyst", "Solar Essence", "Indigo Core",
        ],
        "background_css": "linear-gradient(145deg, #090D1F 0%, #131B36 52%, #0B1224 100%)",
        "background_rgb_top": [9, 13, 31],
        "background_rgb_bottom": [19, 27, 54],
        "tube_style": "glass",
        "art_direction": "Sleek futuristic glass flasks with glowing refractive studio liquids and crisp specular highlights.",
        "sdxl_prompt": "casual mobile puzzle game asset, stylized glossy crystal laboratory test tubes filled with vibrant glowing layered liquids, clean vector-3d hybrid rendering, rim lighting, isolated on dark navy studio background, high polish",
        "sdxl_negative_prompt": "blurry, muddy colors, text, watermark, realistic photo clutter, low contrast, broken glass",
        "ad_hook": "99% GET STUCK AT MOVE 7 — CAN YOU BEAT IT?",
    },
    "matcha boba cafe": {
        "name": "Matcha Boba Cafe",
        "palette": [
            "#65A30D", "#F472B6", "#D97706", "#38BDF8", "#C084FC",
            "#FB7185", "#FACC15", "#2DD4BF", "#A16207", "#FB923C",
        ],
        "liquid_names": [
            "Uji Matcha", "Strawberry Milk", "Brown Sugar", "Butterfly Pea", "Taro Cream",
            "Lychee Rose", "Mango Puree", "Mint Soda", "Roasted Oolong", "Thai Tea",
        ],
        "background_css": "linear-gradient(145deg, #1E1712 0%, #33251B 55%, #1A1410 100%)",
        "background_rgb_top": [30, 23, 18],
        "background_rgb_bottom": [51, 37, 27],
        "tube_style": "boba",
        "art_direction": "Cozy pastel boba tea cups with creamy layered milk teas, warm wooden cafe glow, and appetizing glossy sheen.",
        "sdxl_prompt": "casual mobile game icon set, cute stylized transparent boba tea cups filled with pastel matcha, taro, strawberry milk and mango layers, soft cel-shaded 3D art, warm cafe lighting, clean silhouette",
        "sdxl_negative_prompt": "dark gritty, text, watermark, messy background, lowres, deformed cup",
        "ad_hook": "ONLY MASTER BARISTAS SORT ALL 6 BOBA FLAVORS!",
    },
    "alchemist potion lab": {
        "name": "Alchemist Potion Lab",
        "palette": [
            "#A855F7", "#22C55E", "#EF4444", "#3B82F6", "#EAB308",
            "#EC4899", "#14B8A6", "#F97316", "#8B5CF6", "#84CC16",
        ],
        "liquid_names": [
            "Void Arcane", "Venom Brew", "Dragon Blood", "Frost Mana", "Liquid Gold",
            "Fey Nectar", "Mermaid Tears", "Ember Draught", "Starlight Mist", "Basilisk Sap",
        ],
        "background_css": "linear-gradient(145deg, #160B29 0%, #261447 55%, #120920 100%)",
        "background_rgb_top": [22, 11, 41],
        "background_rgb_bottom": [38, 20, 71],
        "tube_style": "potion",
        "art_direction": "Enchanted medieval glass vials with corked rims, bioluminescent magical potions, and golden rune accents.",
        "sdxl_prompt": "fantasy casual puzzle game art, ornate glass alchemy potion vials with luminous magical layered liquids, subtle sparkles, stylized hand-painted 3D game asset, rich purple twilight lighting",
        "sdxl_negative_prompt": "blurry, watermark, text, photorealistic clutter, dull colors",
        "ad_hook": "THIS POTION PUZZLE BREAKS 98% OF BRAINS!",
    },
    "cyberpunk neon bar": {
        "name": "Cyberpunk Neon Bar",
        "palette": [
            "#00F5D4", "#FF006E", "#FFBE0B", "#3A86FF", "#8338EC",
            "#FB5607", "#06D6A0", "#FF4D6D", "#4CC9F0", "#B5179E",
        ],
        "liquid_names": [
            "Synth Mint", "Plasma Pink", "Volt Lemon", "Hyper Blue", "Ultraviolet",
            "Laser Orange", "Matrix Lime", "Crimson Byte", "Cyber Ice", "Chrome Magenta",
        ],
        "background_css": "linear-gradient(145deg, #070614 0%, #170C2E 52%, #061826 100%)",
        "background_rgb_top": [7, 6, 20],
        "background_rgb_bottom": [23, 12, 46],
        "tube_style": "neon",
        "art_direction": "High-contrast cyberpunk neon tubes with emissive cyan/magenta glow, brushed dark metal caps, and rain-slick reflections.",
        "sdxl_prompt": "cyberpunk casual game UI asset, glowing neon glass cylinders filled with vibrant electric liquids, holographic rim light, dark futuristic Tokyo bar backdrop, crisp game-ready 3D render",
        "sdxl_negative_prompt": "washed out, daytime, text, watermark, noisy grain, blurry",
        "ad_hook": "IQ 130+ CHALLENGE: DON'T LOCK THE NEON TUBES!",
    },
    "tropical smoothie": {
        "name": "Tropical Smoothie",
        "palette": [
            "#F97316", "#EC4899", "#FACC15", "#22C55E", "#06B6D4",
            "#EF4444", "#A855F7", "#84CC16", "#38BDF8", "#FB7185",
        ],
        "liquid_names": [
            "Papaya Burst", "Dragonfruit", "Pineapple Gold", "Kiwi Splash", "Blue Lagoon",
            "Watermelon", "Acai Berry", "Lime Zest", "Coconut Sky", "Guava Sunset",
        ],
        "background_css": "linear-gradient(145deg, #082F49 0%, #0E4D64 52%, #134E4A 100%)",
        "background_rgb_top": [8, 47, 73],
        "background_rgb_bottom": [19, 78, 74],
        "tube_style": "glass",
        "art_direction": "Sun-drenched summer beach smoothie glasses with juicy saturated fruit purees and sparkling ocean highlights.",
        "sdxl_prompt": "vibrant summer casual puzzle game art, clear tropical juice glasses layered with colorful mango, dragonfruit, kiwi and berry smoothies, juicy glossy highlights, clean mobile game asset style",
        "sdxl_negative_prompt": "dark, moody, text, watermark, photorealistic clutter, low saturation",
        "ad_hook": "SO SATISFYING... UNTIL THE LAST MOVE!",
    },
    "royal candy": {
        "name": "Royal Candy",
        "palette": [
            "#FF4D6D", "#3B82F6", "#FBBF24", "#10B981", "#C084FC",
            "#FB923C", "#22D3EE", "#F472B6", "#A3E635", "#818CF8",
        ],
        "liquid_names": [
            "Cherry Glaze", "Blueberry Pop", "Lemon Drop", "Apple Jelly", "Grape Soda",
            "Tangerine Fiz", "Cotton Candy", "Bubblegum", "Sour Melon", "Berry Cream",
        ],
        "background_css": "linear-gradient(145deg, #2A0F3B 0%, #4A195E 52%, #24103B 100%)",
        "background_rgb_top": [42, 15, 59],
        "background_rgb_bottom": [74, 25, 94],
        "tube_style": "potion",
        "art_direction": "Playful royal confectionery jars with glossy syrup layers, golden trim, and crisp hyper-casual mobile clarity.",
        "sdxl_prompt": "royal candy mobile puzzle game asset, glossy crystal candy jars filled with bright layered fruit syrups, golden rim accents, polished Pixar-like casual game style, crisp silhouette",
        "sdxl_negative_prompt": "horror, dull, text, watermark, blurry, messy",
        "ad_hook": "WHY DOES EVERYONE FAIL THIS EASY CANDY LEVEL?!",
    },
}


def _hex_from_hsv(h: float, s: float, v: float) -> str:
    r, g, b = colorsys.hsv_to_rgb(h % 1.0, s, v)
    return f"#{int(r * 255):02X}{int(g * 255):02X}{int(b * 255):02X}"


def _synthesize_offline_theme(prompt: str) -> dict[str, Any]:
    cleaned = prompt.strip() or "Crystal Lab"
    key = cleaned.lower()
    for preset_key, preset in PRESET_THEMES.items():
        if preset_key in key or key in preset_key:
            return {**preset, "used_fallback": False, "fallback_reason": None}

    digest = hashlib.sha256(key.encode("utf-8")).digest()
    base_h = digest[0] / 255.0
    palette = [
        _hex_from_hsv(base_h + i * 0.097 + (digest[i % 16] % 7) * 0.005, 0.72 + (i % 3) * 0.08, 0.88 - (i % 2) * 0.08)
        for i in range(10)
    ]
    bg_h = (base_h + 0.52) % 1.0
    r1, g1, b1 = [int(c * 255) for c in colorsys.hsv_to_rgb(bg_h, 0.55, 0.14)]
    r2, g2, b2 = [int(c * 255) for c in colorsys.hsv_to_rgb((bg_h + 0.06) % 1.0, 0.50, 0.24)]

    title = cleaned[:36].title()
    tokens = [w for w in re.findall(r"[A-Za-z0-9]+", title) if len(w) > 2]
    prefix = tokens[0] if tokens else "Studio"
    suffixes = ["Pulse", "Glow", "Bloom", "Spark", "Velvet", "Fizz", "Mist", "Wave", "Drop", "Core"]
    liquid_names = [f"{prefix} {suf}" for suf in suffixes]
    tube_style = ["glass", "potion", "neon", "boba"][digest[1] % 4]

    return {
        "name": title,
        "palette": palette,
        "liquid_names": liquid_names,
        "background_css": f"linear-gradient(145deg, rgb({r1},{g1},{b1}) 0%, rgb({r2},{g2},{b2}) 55%, rgb({max(6, r1-4)},{max(6, g1-4)},{max(10, b1-2)}) 100%)",
        "background_rgb_top": [r1, g1, b1],
        "background_rgb_bottom": [r2, g2, b2],
        "tube_style": tube_style,
        "art_direction": f"Custom '{title}' casual mobile puzzle aesthetic with high-contrast glossy liquid layers and crisp tube silhouettes.",
        "sdxl_prompt": f"casual mobile puzzle game asset, {cleaned} themed stylized transparent bottles filled with glowing layered liquids, clean silhouette, vibrant color separation, polished 3D game UI rendering",
        "sdxl_negative_prompt": "blurry, text, watermark, low contrast, cluttered background, realistic noise",
        "ad_hook": f"99% FAIL THIS {title.upper()} SORTING PUZZLE!",
        "used_fallback": False,
        "fallback_reason": None,
    }


def _extract_json_object(text: str) -> dict[str, Any]:
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise ValueError("LLM did not return a JSON object.")
    return json.loads(match.group(0))


def _validate_and_merge_llm_theme(raw: dict[str, Any], fallback: dict[str, Any]) -> dict[str, Any]:
    palette = raw.get("palette")
    if not isinstance(palette, list) or len(palette) < 10 or not all(
        isinstance(c, str) and re.fullmatch(r"#[0-9A-Fa-f]{6}", c) for c in palette[:10]
    ):
        palette = fallback["palette"]
    else:
        palette = palette[:10]

    names = raw.get("liquid_names")
    if not isinstance(names, list) or len(names) < 10:
        names = fallback["liquid_names"]
    else:
        names = [str(x)[:24] for x in names[:10]]

    tube_style = raw.get("tube_style") if raw.get("tube_style") in ("glass", "potion", "neon", "boba") else fallback["tube_style"]

    return {
        **fallback,
        "name": str(raw.get("name") or fallback["name"])[:40],
        "palette": palette,
        "liquid_names": names,
        "tube_style": tube_style,
        "art_direction": str(raw.get("art_direction") or fallback["art_direction"]),
        "sdxl_prompt": str(raw.get("sdxl_prompt") or fallback["sdxl_prompt"]),
        "ad_hook": str(raw.get("ad_hook") or fallback["ad_hook"])[:90],
        "used_fallback": False,
        "fallback_reason": None,
    }


def generate_theme(
    prompt: str,
    provider: Literal["offline", "gemini", "groq"] = "offline",
    api_key: str | None = None,
) -> dict[str, Any]:
    base_theme = _synthesize_offline_theme(prompt)
    if provider == "offline" or not api_key or not api_key.strip():
        if provider != "offline":
            return {
                **base_theme,
                "used_fallback": True,
                "fallback_reason": f"No {provider.upper()} API key supplied; generated via offline theme engine.",
            }
        return base_theme

    system_instruction = (
        "You are a Game Art Director for a casual Water Sort mobile puzzle game. "
        "Return ONLY valid JSON with keys: name (string), palette (array of 10 distinct vibrant #RRGGBB hex colors), "
        "liquid_names (array of 10 short thematic flavor/liquid names), tube_style (one of glass|potion|neon|boba), "
        "art_direction (1-2 sentences), sdxl_prompt (detailed SDXL game-asset prompt), ad_hook (short viral uppercase ad headline)."
    )
    user_msg = f"Create a cohesive Water Sort Puzzle game theme inspired by: {prompt}"

    try:
        if provider == "gemini":
            from google import genai  # type: ignore

            client = genai.Client(api_key=api_key.strip())
            resp = client.models.generate_content(
                model="gemini-2.0-flash",
                contents=f"{system_instruction}\n\n{user_msg}",
            )
            parsed = _extract_json_object(resp.text or "")
            return _validate_and_merge_llm_theme(parsed, base_theme)

        if provider == "groq":
            from groq import Groq  # type: ignore

            client = Groq(api_key=api_key.strip())
            resp = client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[
                    {"role": "system", "content": system_instruction},
                    {"role": "user", "content": user_msg},
                ],
                temperature=0.7,
                max_tokens=600,
            )
            parsed = _extract_json_object(resp.choices[0].message.content or "")
            return _validate_and_merge_llm_theme(parsed, base_theme)
    except Exception as exc:
        return {
            **base_theme,
            "used_fallback": True,
            "fallback_reason": f"{provider.upper()} API call failed ({type(exc).__name__}); seamlessly fell back to offline theme engine.",
        }

    return base_theme

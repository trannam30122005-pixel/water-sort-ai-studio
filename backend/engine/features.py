from __future__ import annotations

import math
from collections import Counter

from backend.engine.watersort import WaterSortState


def extract_structural_features(state: WaterSortState) -> dict[str, float]:
    num_tubes = len(state.tubes)
    non_empty = [t for t in state.tubes if t]
    empty_tubes = num_tubes - len(non_empty)

    all_colors: set[int] = set()
    total_cells = 0
    entropies: list[float] = []
    buried_depths: list[float] = []
    color_transitions = 0
    color_tube_presence: Counter[int] = Counter()
    top_colors: list[int] = []

    for tube in non_empty:
        total_cells += len(tube)
        top_colors.append(tube[-1])
        counts = Counter(tube)
        all_colors.update(counts.keys())
        for c in counts:
            color_tube_presence[c] += 1

        # Shannon entropy within this tube (normalized by log2(capacity))
        n_t = len(tube)
        ent = -sum((cnt / n_t) * math.log2(cnt / n_t) for cnt in counts.values())
        entropies.append(ent / math.log2(state.capacity))

        # Transitions between adjacent vertical layers
        for i in range(1, n_t):
            if tube[i] != tube[i - 1]:
                color_transitions += 1

        # Mean depth of non-top colors buried beneath different colors
        for idx, c in enumerate(tube):
            above = tube[idx + 1 :]
            if any(a != c for a in above):
                buried_depths.append(float(len(above)))

    num_colors = len(all_colors)
    color_entropy = float(sum(entropies) / len(entropies)) if entropies else 0.0
    buried_depth_mean = float(sum(buried_depths) / len(buried_depths)) if buried_depths else 0.0
    mystery_total = sum(state.mystery_counts)
    mystery_ratio = float(mystery_total / total_cells) if total_cells > 0 else 0.0
    top_layer_diversity = float(len(set(top_colors)) / len(top_colors)) if top_colors else 0.0
    split_colors = float(sum(max(0, presence - 1) for presence in color_tube_presence.values()))

    return {
        "num_colors": float(num_colors),
        "num_tubes": float(num_tubes),
        "empty_tubes": float(empty_tubes),
        "color_entropy": round(color_entropy, 4),
        "buried_depth_mean": round(buried_depth_mean, 4),
        "mystery_ratio": round(mystery_ratio, 4),
        "top_layer_diversity": round(top_layer_diversity, 4),
        "color_transitions": float(color_transitions),
        "split_colors": split_colors,
    }

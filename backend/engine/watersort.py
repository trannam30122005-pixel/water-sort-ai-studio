from __future__ import annotations

from collections import Counter
from dataclasses import dataclass

CAPACITY: int = 4
MIN_TUBES: int = 4
MAX_TUBES: int = 14


def validate_level(
    tubes: list[list[int]],
    mystery_counts: list[int] | None = None,
    capacity: int = CAPACITY,
) -> list[str]:
    errors: list[str] = []
    if capacity != CAPACITY:
        errors.append(f"Capacity must be {CAPACITY}, got {capacity}.")
    if not (MIN_TUBES <= len(tubes) <= MAX_TUBES):
        errors.append(f"Tube count must be between {MIN_TUBES} and {MAX_TUBES}, got {len(tubes)}.")
    if mystery_counts is not None and len(mystery_counts) != len(tubes):
        errors.append("mystery_counts length must match tubes length.")

    color_counts: Counter[int] = Counter()
    for idx, tube in enumerate(tubes):
        if len(tube) > capacity:
            errors.append(f"Tube {idx} exceeds capacity {capacity} (has {len(tube)}).")
        for cell in tube:
            if not isinstance(cell, int) or cell < 0 or cell >= 12:
                errors.append(f"Tube {idx} contains invalid color id {cell!r}.")
            else:
                color_counts[cell] += 1
        if mystery_counts is not None and idx < len(mystery_counts):
            mc = mystery_counts[idx]
            if mc < 0 or (len(tube) > 0 and mc >= len(tube)) or (len(tube) == 0 and mc != 0):
                errors.append(f"Tube {idx} has invalid mystery_count {mc} for tube height {len(tube)}.")

    if not color_counts:
        errors.append("Level must contain at least one liquid color.")
    for color, count in sorted(color_counts.items()):
        if count % capacity != 0:
            errors.append(f"Color {color} appears {count} times; must be a multiple of {capacity}.")

    return errors


@dataclass(frozen=True)
class WaterSortState:
    tubes: tuple[tuple[int, ...], ...]
    mystery_counts: tuple[int, ...]
    capacity: int = CAPACITY

    @classmethod
    def from_lists(
        cls,
        tubes: list[list[int]],
        mystery_counts: list[int] | None = None,
        capacity: int = CAPACITY,
    ) -> WaterSortState:
        norm_tubes = tuple(tuple(int(c) for c in t) for t in tubes)
        if mystery_counts is None:
            norm_mystery = tuple(0 for _ in norm_tubes)
        else:
            norm_mystery = tuple(
                max(0, min(int(mc), max(0, len(t) - 1)))
                for t, mc in zip(norm_tubes, mystery_counts)
            )
        return cls(tubes=norm_tubes, mystery_counts=norm_mystery, capacity=capacity)

    def to_lists(self) -> tuple[list[list[int]], list[int]]:
        return [list(t) for t in self.tubes], list(self.mystery_counts)

    def visible_tubes(self) -> list[list[int]]:
        out: list[list[int]] = []
        for tube, mc in zip(self.tubes, self.mystery_counts):
            vis: list[int] = []
            for idx, color in enumerate(tube):
                vis.append(-1 if idx < mc else color)
            out.append(vis)
        return out

    def is_tube_complete(self, idx: int) -> bool:
        tube = self.tubes[idx]
        if len(tube) != self.capacity:
            return False
        if self.mystery_counts[idx] > 0:
            return False
        first = tube[0]
        return all(c == first for c in tube)

    def is_won(self) -> bool:
        has_liquid = False
        for idx, tube in enumerate(self.tubes):
            if not tube:
                continue
            has_liquid = True
            if len(tube) != self.capacity:
                return False
            first = tube[0]
            if not all(c == first for c in tube):
                return False
        return has_liquid

    def can_pour(self, src: int, dst: int) -> bool:
        if src == dst:
            return False
        n = len(self.tubes)
        if not (0 <= src < n and 0 <= dst < n):
            return False
        src_tube = self.tubes[src]
        dst_tube = self.tubes[dst]
        if not src_tube or len(dst_tube) >= self.capacity:
            return False
        if not dst_tube:
            return True
        return dst_tube[-1] == src_tube[-1]

    def legal_moves(self, prune_redundant: bool = False) -> list[tuple[int, int]]:
        moves: list[tuple[int, int]] = []
        n = len(self.tubes)
        for src in range(n):
            src_tube = self.tubes[src]
            if not src_tube:
                continue
            if prune_redundant and self.is_tube_complete(src):
                continue
            src_mc = self.mystery_counts[src]
            src_all_same_visible = src_mc == 0 and all(c == src_tube[0] for c in src_tube)
            used_empty_dst = False
            for dst in range(n):
                if src == dst:
                    continue
                dst_tube = self.tubes[dst]
                if len(dst_tube) >= self.capacity:
                    continue
                if not dst_tube:
                    if prune_redundant:
                        if src_all_same_visible or used_empty_dst:
                            continue
                        used_empty_dst = True
                    moves.append((src, dst))
                elif dst_tube[-1] == src_tube[-1]:
                    moves.append((src, dst))
        return moves

    def is_deadlock(self) -> bool:
        return not self.is_won() and len(self.legal_moves()) == 0

    def apply_move(self, src: int, dst: int) -> tuple[WaterSortState, int]:
        if not self.can_pour(src, dst):
            raise ValueError(f"Illegal pour from tube {src} to tube {dst}.")
        src_tube = self.tubes[src]
        dst_tube = self.tubes[dst]
        top_color = src_tube[-1]
        src_mc = self.mystery_counts[src]
        visible_start = src_mc  # indices < src_mc are hidden '?'

        # Count contiguous top_color strictly inside the visible region.
        block = 0
        for idx in range(len(src_tube) - 1, visible_start - 1, -1):
            if src_tube[idx] == top_color:
                block += 1
            else:
                break

        space = self.capacity - len(dst_tube)
        poured = min(block, space)
        new_src = src_tube[:-poured]
        new_dst = dst_tube + (top_color,) * poured

        # Reveal newly exposed top cell if hidden layers were uncovered.
        if len(new_src) == 0:
            new_src_mc = 0
        elif len(new_src) <= src_mc:
            new_src_mc = len(new_src) - 1
        else:
            new_src_mc = src_mc

        tubes_list = list(self.tubes)
        mystery_list = list(self.mystery_counts)
        tubes_list[src] = new_src
        tubes_list[dst] = new_dst
        mystery_list[src] = new_src_mc

        return (
            WaterSortState(
                tubes=tuple(tubes_list),
                mystery_counts=tuple(mystery_list),
                capacity=self.capacity,
            ),
            poured,
        )

    def add_empty_tube(self) -> WaterSortState:
        if len(self.tubes) >= MAX_TUBES:
            raise ValueError(f"Cannot exceed {MAX_TUBES} tubes.")
        return WaterSortState(
            tubes=self.tubes + ((),),
            mystery_counts=self.mystery_counts + (0,),
            capacity=self.capacity,
        )

    def canonical_key(self) -> tuple[tuple[tuple[int, ...], int], ...]:
        return tuple(sorted(zip(self.tubes, self.mystery_counts)))

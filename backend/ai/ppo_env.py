from __future__ import annotations

import random
from typing import Any

import gymnasium as gym
import numpy as np
from gymnasium import spaces

from backend.ai.level_gen import _make_random_board
from backend.engine.watersort import CAPACITY, MAX_TUBES, WaterSortState

OBS_DIM = MAX_TUBES * CAPACITY * 2 + MAX_TUBES  # 126
ACTION_DIM = MAX_TUBES * MAX_TUBES  # 196


def encode_state(state: WaterSortState) -> np.ndarray:
    obs = np.zeros(OBS_DIM, dtype=np.float32)
    n_tubes = min(len(state.tubes), MAX_TUBES)
    for t_idx in range(n_tubes):
        tube = state.tubes[t_idx]
        base = t_idx * CAPACITY * 2
        for s_idx, color in enumerate(tube[:CAPACITY]):
            obs[base + s_idx * 2] = (color + 1) / 12.0
            obs[base + s_idx * 2 + 1] = 1.0

        summary_idx = MAX_TUBES * CAPACITY * 2 + t_idx
        if not tube:
            obs[summary_idx] = 0.25
        elif len(tube) == CAPACITY and all(c == tube[0] for c in tube):
            obs[summary_idx] = 1.0
        elif all(c == tube[0] for c in tube):
            obs[summary_idx] = 0.5 * (len(tube) / CAPACITY)
        else:
            obs[summary_idx] = -0.25
    return obs


def action_mask_for_state(state: WaterSortState, prune_redundant: bool = False) -> np.ndarray:
    mask = np.zeros(ACTION_DIM, dtype=bool)
    moves = state.legal_moves(prune_redundant=prune_redundant)
    if prune_redundant and not moves:
        moves = state.legal_moves(prune_redundant=False)
    for src, dst in moves:
        if src < MAX_TUBES and dst < MAX_TUBES:
            mask[src * MAX_TUBES + dst] = True
    return mask


def _count_transitions_and_completed(state: WaterSortState) -> tuple[int, int]:
    transitions = 0
    completed = 0
    for idx, tube in enumerate(state.tubes):
        if not tube:
            continue
        if state.is_tube_complete(idx):
            completed += 1
        for i in range(1, len(tube)):
            if tube[i] != tube[i - 1]:
                transitions += 1
    return transitions, completed


class WaterSortGymEnv(gym.Env):
    metadata = {"render_modes": []}

    def __init__(
        self,
        num_colors: int = 4,
        empty_tubes: int = 2,
        max_steps: int = 80,
        fixed_state: WaterSortState | None = None,
        seed: int = 42,
    ) -> None:
        super().__init__()
        self.num_colors = num_colors
        self.empty_tubes = empty_tubes
        self.max_steps = max_steps
        self.fixed_state = fixed_state
        self._rng = random.Random(seed)
        self.observation_space = spaces.Box(low=-1.0, high=1.0, shape=(OBS_DIM,), dtype=np.float32)
        self.action_space = spaces.Discrete(ACTION_DIM)
        self.state: WaterSortState = fixed_state or _make_random_board(num_colors, empty_tubes, False, self._rng)
        self._steps = 0
        self._last_move: tuple[int, int] | None = None

    def action_masks(self) -> np.ndarray:
        return action_mask_for_state(self.state, prune_redundant=False)

    def reset(
        self,
        *,
        seed: int | None = None,
        options: dict[str, Any] | None = None,
    ) -> tuple[np.ndarray, dict[str, Any]]:
        if seed is not None:
            self._rng.seed(seed)
        if self.fixed_state is not None:
            self.state = self.fixed_state
        else:
            nc = (options or {}).get("num_colors", self.num_colors)
            et = (options or {}).get("empty_tubes", self.empty_tubes)
            intensity = (options or {}).get("intensity", 0.85)
            self.state = _make_random_board(nc, et, False, self._rng, shuffle_intensity=intensity)
        self._steps = 0
        self._last_move = None
        return encode_state(self.state), {"action_mask": self.action_masks()}

    def step(self, action: int) -> tuple[np.ndarray, float, bool, bool, dict[str, Any]]:
        src = int(action) // MAX_TUBES
        dst = int(action) % MAX_TUBES
        if not self.state.can_pour(src, dst):
            return encode_state(self.state), -1.0, True, False, {"illegal": True, "won": False}

        prev_trans, prev_comp = _count_transitions_and_completed(self.state)
        src_was_mono = len(self.state.tubes[src]) > 0 and all(
            c == self.state.tubes[src][0] for c in self.state.tubes[src]
        )
        dst_was_empty = len(self.state.tubes[dst]) == 0

        self.state, _ = self.state.apply_move(src, dst)
        self._steps += 1
        cur_trans, cur_comp = _count_transitions_and_completed(self.state)

        reward = -0.02
        if cur_comp > prev_comp:
            reward += 0.35 * (cur_comp - prev_comp)
        if cur_trans < prev_trans:
            reward += 0.08 * (prev_trans - cur_trans)
        if src_was_mono and dst_was_empty:
            reward -= 0.15
        if self._last_move is not None and (dst, src) == self._last_move:
            reward -= 0.12
        self._last_move = (src, dst)

        terminated = False
        truncated = False
        won = self.state.is_won()
        deadlock = self.state.is_deadlock()
        if won:
            reward += 5.0
            terminated = True
        elif deadlock:
            reward -= 2.0
            terminated = True
        elif self._steps >= self.max_steps:
            reward -= 1.0
            truncated = True

        return (
            encode_state(self.state),
            float(reward),
            terminated,
            truncated,
            {"won": won, "deadlock": deadlock, "action_mask": self.action_masks()},
        )

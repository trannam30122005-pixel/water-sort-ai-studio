from __future__ import annotations

import time
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
from torch.distributions import Categorical

from backend.ai.ppo_env import ACTION_DIM, OBS_DIM, action_mask_for_state, encode_state
from backend.engine.watersort import MAX_TUBES, WaterSortState


class MaskableActorCritic(nn.Module):
    def __init__(self, obs_dim: int = OBS_DIM, action_dim: int = ACTION_DIM, hidden: int = 256) -> None:
        super().__init__()
        self.trunk = nn.Sequential(
            nn.Linear(obs_dim, hidden),
            nn.LayerNorm(hidden),
            nn.Tanh(),
            nn.Linear(hidden, hidden),
            nn.Tanh(),
        )
        self.actor = nn.Linear(hidden, action_dim)
        self.critic = nn.Linear(hidden, 1)

    def forward(self, obs: torch.Tensor, mask: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        h = self.trunk(obs)
        logits = self.actor(h)
        masked_logits = logits.masked_fill(~mask, -1e9)
        value = self.critic(h).squeeze(-1)
        return masked_logits, value

    def get_action_and_value(
        self,
        obs: torch.Tensor,
        mask: torch.Tensor,
        action: torch.Tensor | None = None,
        deterministic: bool = False,
    ) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        logits, value = self.forward(obs, mask)
        dist = Categorical(logits=logits)
        if action is None:
            action = torch.argmax(logits, dim=-1) if deterministic else dist.sample()
        return action, dist.log_prob(action), dist.entropy(), value


class PPOInferenceAgent:
    def __init__(self, model: MaskableActorCritic, is_trained: bool = False) -> None:
        self.model = model
        self.model.eval()
        self.is_trained = is_trained

    @classmethod
    def load(cls, path: Path) -> PPOInferenceAgent:
        model = MaskableActorCritic()
        if path.exists():
            ckpt = torch.load(path, map_location="cpu", weights_only=True)
            state_dict = ckpt["state_dict"] if isinstance(ckpt, dict) and "state_dict" in ckpt else ckpt
            model.load_state_dict(state_dict)
            return cls(model=model, is_trained=True)
        return cls(model=model, is_trained=False)

    def select_move(
        self,
        state: WaterSortState,
        deterministic: bool = True,
        temperature: float = 1.0,
    ) -> tuple[int, int] | None:
        mask_np = action_mask_for_state(state, prune_redundant=True)
        if not np.any(mask_np):
            return None
        obs_t = torch.from_numpy(encode_state(state)).unsqueeze(0)
        mask_t = torch.from_numpy(mask_np).unsqueeze(0)
        with torch.no_grad():
            logits, _ = self.model(obs_t, mask_t)
            if deterministic:
                act = int(torch.argmax(logits, dim=-1).item())
            else:
                scaled = logits / max(0.1, temperature)
                act = int(Categorical(logits=scaled).sample().item())
        return (act // MAX_TUBES, act % MAX_TUBES)

    def solve(
        self,
        state: WaterSortState,
        max_steps: int = 120,
        deterministic: bool = True,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        cur = state
        moves: list[tuple[int, int]] = []
        visited: set[tuple] = {cur.canonical_key()}

        for _ in range(max_steps):
            if cur.is_won():
                break
            if cur.is_deadlock():
                break
            move = self.select_move(cur, deterministic=deterministic)
            if move is None:
                break
            nxt, _ = cur.apply_move(*move)
            if nxt.canonical_key() in visited:
                # Cycle-breaker: try stochastic masked sample once
                alt = self.select_move(cur, deterministic=False, temperature=1.2)
                if alt is not None:
                    move = alt
                    nxt, _ = cur.apply_move(*move)
            visited.add(nxt.canonical_key())
            moves.append(move)
            cur = nxt

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return {
            "solvable": cur.is_won(),
            "won": cur.is_won(),
            "deadlock": cur.is_deadlock(),
            "moves": moves,
            "elapsed_ms": elapsed_ms,
            "is_trained": self.is_trained,
        }

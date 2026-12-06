from __future__ import annotations

import json
import random
import time

import numpy as np
import torch
import torch.nn as nn
import torch.optim as optim

from backend.ai.bots import run_bot_episode
from backend.ai.level_gen import _make_random_board
from backend.ai.ppo_agent import MaskableActorCritic, PPOInferenceAgent
from backend.ai.ppo_env import WaterSortGymEnv, action_mask_for_state, encode_state
from backend.ai.solver import solve_astar
from backend.config import ARTIFACTS_DIR
from backend.engine.watersort import MAX_TUBES


def _collect_imitation_dataset(num_boards: int = 240, seed: int = 42) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    rng = random.Random(seed)
    obs_list: list[np.ndarray] = []
    mask_list: list[np.ndarray] = []
    act_list: list[int] = []

    color_choices = [3, 4, 4, 5, 5, 6]
    solved_count = 0
    attempts = 0
    while solved_count < num_boards and attempts < num_boards * 3:
        attempts += 1
        nc = rng.choice(color_choices)
        board = _make_random_board(nc, 2, False, rng, shuffle_intensity=rng.uniform(0.55, 1.0))
        res = solve_astar(board, max_nodes=25000, weighted_fallback=True)
        if not res.solvable or not res.moves:
            continue
        solved_count += 1
        cur = board
        for src, dst in res.moves:
            obs_list.append(encode_state(cur))
            mask_list.append(action_mask_for_state(cur, prune_redundant=False))
            act_list.append(src * MAX_TUBES + dst)
            cur, _ = cur.apply_move(src, dst)

    return (
        np.asarray(obs_list, dtype=np.float32),
        np.asarray(mask_list, dtype=bool),
        np.asarray(act_list, dtype=np.int64),
    )


def _evaluate_policy(model: MaskableActorCritic, eval_boards: list) -> dict[str, float]:
    model_cpu = MaskableActorCritic()
    model_cpu.load_state_dict({k: v.cpu() for k, v in model.state_dict().items()})
    agent = PPOInferenceAgent(model=model_cpu, is_trained=True)
    wins = 0
    total_steps = 0
    for b in eval_boards:
        res = agent.solve(b, max_steps=90, deterministic=True)
        if res["won"]:
            wins += 1
        total_steps += len(res["moves"])
    return {
        "win_rate": round(wins / len(eval_boards), 3),
        "avg_steps": round(total_steps / len(eval_boards), 2),
    }


def train_maskable_ppo() -> dict:
    t_start = time.perf_counter()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Training Maskable PPO on device: {device}")

    torch.manual_seed(42)
    np.random.seed(42)
    rng = random.Random(42)

    # Fixed holdout evaluation suite (30 boards across 4-5 colors)
    eval_boards = []
    for i in range(30):
        nc = 4 if i < 18 else 5
        b = _make_random_board(nc, 2, False, random.Random(9000 + i), shuffle_intensity=0.85)
        if solve_astar(b, max_nodes=20000).solvable:
            eval_boards.append(b)

    # Baseline newbie evaluation on identical holdout boards
    newbie_wins = sum(1 for i, b in enumerate(eval_boards) if run_bot_episode(b, "newbie", random.Random(500 + i)).won)
    newbie_win_rate = round(newbie_wins / len(eval_boards), 3)

    model = MaskableActorCritic().to(device)
    optimizer = optim.Adam(model.parameters(), lr=1e-3)

    # Stage 0: Behavior Cloning warm-start from A* trajectories (SL -> RL paradigm)
    print("Stage 1/2: Collecting A* expert demonstrations for SL warm-start...")
    im_obs, im_mask, im_act = _collect_imitation_dataset(num_boards=260, seed=42)
    n_samples = len(im_act)
    print(f"Collected {n_samples} state-action expert transitions.")

    history: list[dict] = []
    ce_loss = nn.CrossEntropyLoss()
    batch_size = 256
    obs_all = torch.from_numpy(im_obs).to(device)
    mask_all = torch.from_numpy(im_mask).to(device)
    act_all = torch.from_numpy(im_act).to(device)

    for epoch in range(1, 19):
        model.train()
        perm = torch.randperm(n_samples, device=device)
        epoch_loss = 0.0
        for start in range(0, n_samples, batch_size):
            idx = perm[start : start + batch_size]
            logits, _ = model(obs_all[idx], mask_all[idx])
            loss = ce_loss(logits, act_all[idx])
            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            epoch_loss += float(loss.item())
        if epoch in (1, 6, 12, 18):
            ev = _evaluate_policy(model, eval_boards)
            history.append(
                {
                    "step": epoch * n_samples,
                    "phase": "SL Warm-Start",
                    "avg_reward": round(-epoch_loss / max(1, n_samples // batch_size), 3),
                    "eval_win_rate": ev["win_rate"],
                    "avg_steps": ev["avg_steps"],
                }
            )
            print(f"  [SL Epoch {epoch:02d}] loss={epoch_loss:.2f} | eval_win_rate={ev['win_rate']*100:.1f}%")

    # Stage 2: Maskable PPO Online RL Fine-Tuning with GAE
    print("Stage 2/2: Maskable PPO online RL fine-tuning...")
    ppo_opt = optim.Adam(model.parameters(), lr=2.5e-4)
    gamma = 0.99
    gae_lambda = 0.95
    clip_eps = 0.2
    ent_coef = 0.015
    vf_coef = 0.5
    rollout_steps = 1024
    num_updates = 28
    env = WaterSortGymEnv(num_colors=4, empty_tubes=2, max_steps=75, seed=100)

    best_win_rate = history[-1]["eval_win_rate"]
    best_state_dict = {k: v.cpu().clone() for k, v in model.state_dict().items()}
    total_rl_steps = 0

    for update in range(1, num_updates + 1):
        # Curriculum across updates
        if update <= 8:
            nc_pool = [3, 4]
        elif update <= 18:
            nc_pool = [4, 5]
        else:
            nc_pool = [4, 5, 6]

        buf_obs = np.zeros((rollout_steps, 126), dtype=np.float32)
        buf_mask = np.zeros((rollout_steps, 196), dtype=bool)
        buf_act = np.zeros(rollout_steps, dtype=np.int64)
        buf_logp = np.zeros(rollout_steps, dtype=np.float32)
        buf_rew = np.zeros(rollout_steps, dtype=np.float32)
        buf_done = np.zeros(rollout_steps, dtype=np.float32)
        buf_val = np.zeros(rollout_steps, dtype=np.float32)

        obs, info = env.reset(options={"num_colors": rng.choice(nc_pool), "empty_tubes": 2})
        ep_rewards: list[float] = []
        ep_wins: list[int] = []
        cur_ep_rew = 0.0

        model.eval()
        for t in range(rollout_steps):
            mask = info["action_mask"]
            buf_obs[t] = obs
            buf_mask[t] = mask
            with torch.no_grad():
                o_t = torch.from_numpy(obs).unsqueeze(0).to(device)
                m_t = torch.from_numpy(mask).unsqueeze(0).to(device)
                a_t, lp_t, _, v_t = model.get_action_and_value(o_t, m_t, deterministic=False)
            act = int(a_t.item())
            buf_act[t] = act
            buf_logp[t] = float(lp_t.item())
            buf_val[t] = float(v_t.item())

            nxt_obs, rew, term, trunc, info = env.step(act)
            done = term or trunc
            buf_rew[t] = rew
            buf_done[t] = 1.0 if done else 0.0
            cur_ep_rew += rew

            if done:
                ep_rewards.append(cur_ep_rew)
                ep_wins.append(1 if info.get("won") else 0)
                cur_ep_rew = 0.0
                obs, info = env.reset(options={"num_colors": rng.choice(nc_pool), "empty_tubes": 2})
            else:
                obs = nxt_obs

        total_rl_steps += rollout_steps
        with torch.no_grad():
            last_val = float(
                model(
                    torch.from_numpy(obs).unsqueeze(0).to(device),
                    torch.from_numpy(info["action_mask"]).unsqueeze(0).to(device),
                )[1].item()
            )

        # GAE advantage computation
        adv = np.zeros(rollout_steps, dtype=np.float32)
        last_gae = 0.0
        for t in reversed(range(rollout_steps)):
            next_non_term = 1.0 - buf_done[t]
            next_v = last_val if t == rollout_steps - 1 else buf_val[t + 1]
            delta = buf_rew[t] + gamma * next_v * next_non_term - buf_val[t]
            last_gae = delta + gamma * gae_lambda * next_non_term * last_gae
            adv[t] = last_gae
        returns = adv + buf_val
        adv = (adv - adv.mean()) / (adv.std() + 1e-8)

        t_obs = torch.from_numpy(buf_obs).to(device)
        t_mask = torch.from_numpy(buf_mask).to(device)
        t_act = torch.from_numpy(buf_act).to(device)
        t_old_logp = torch.from_numpy(buf_logp).to(device)
        t_adv = torch.from_numpy(adv).to(device)
        t_ret = torch.from_numpy(returns).to(device)

        model.train()
        for _ in range(4):
            perm = torch.randperm(rollout_steps, device=device)
            for s_idx in range(0, rollout_steps, 256):
                b = perm[s_idx : s_idx + 256]
                _, new_logp, ent, new_val = model.get_action_and_value(t_obs[b], t_mask[b], action=t_act[b])
                ratio = torch.exp(new_logp - t_old_logp[b])
                surr1 = ratio * t_adv[b]
                surr2 = torch.clamp(ratio, 1.0 - clip_eps, 1.0 + clip_eps) * t_adv[b]
                policy_loss = -torch.min(surr1, surr2).mean()
                value_loss = 0.5 * ((new_val - t_ret[b]) ** 2).mean()
                loss = policy_loss + vf_coef * value_loss - ent_coef * ent.mean()
                ppo_opt.zero_grad()
                loss.backward()
                nn.utils.clip_grad_norm_(model.parameters(), 0.5)
                ppo_opt.step()

        if update % 4 == 0 or update == num_updates:
            ev = _evaluate_policy(model, eval_boards)
            mean_ep_rew = round(float(np.mean(ep_rewards)) if ep_rewards else 0.0, 3)
            history.append(
                {
                    "step": int(history[3]["step"] + total_rl_steps),
                    "phase": "Maskable PPO",
                    "avg_reward": mean_ep_rew,
                    "eval_win_rate": ev["win_rate"],
                    "avg_steps": ev["avg_steps"],
                }
            )
            print(
                f"  [PPO Update {update:02d}/{num_updates}] ep_rew={mean_ep_rew:+.2f} | "
                f"eval_win_rate={ev['win_rate']*100:.1f}% (vs newbie {newbie_win_rate*100:.1f}%)"
            )
            if ev["win_rate"] >= best_win_rate:
                best_win_rate = ev["win_rate"]
                best_state_dict = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    ckpt_path = ARTIFACTS_DIR / "ppo_watersort.pt"
    torch.save({"state_dict": best_state_dict, "obs_dim": 126, "action_dim": 196}, ckpt_path)

    metrics = {
        "algorithm": "Maskable PPO (SL Warm-Start + GAE RL Fine-Tuning)",
        "device": str(device),
        "training_seconds": round(time.perf_counter() - t_start, 1),
        "best_eval_win_rate": best_win_rate,
        "newbie_baseline_win_rate": newbie_win_rate,
        "eval_board_count": len(eval_boards),
        "checkpoint_kb": round(ckpt_path.stat().st_size / 1024.0, 1),
        "history": history,
    }
    metrics_path = ARTIFACTS_DIR / "ppo_training_metrics.json"
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"Saved PPO checkpoint ({metrics['checkpoint_kb']} KB) and metrics to {ARTIFACTS_DIR}")
    return metrics


if __name__ == "__main__":
    train_maskable_ppo()

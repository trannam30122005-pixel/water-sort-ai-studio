from backend.ai.ppo_agent import PPOInferenceAgent
from backend.ai.ppo_env import WaterSortGymEnv
from backend.config import ARTIFACTS_DIR
from backend.engine.watersort import WaterSortState


def test_gym_env_mask_matches_legal_moves():
    s = WaterSortState.from_lists([[0, 1, 0, 1], [1, 0, 1, 0], [], []])
    env = WaterSortGymEnv(fixed_state=s)
    obs, _ = env.reset()
    mask = env.action_masks()
    assert obs.shape == (126,) and mask.shape == (196,)
    legal = set(s.legal_moves())
    masked_pairs = {(i // 14, i % 14) for i, ok in enumerate(mask) if ok}
    assert masked_pairs == legal


def test_ppo_inference_always_selects_legal_move():
    agent = PPOInferenceAgent.load(ARTIFACTS_DIR / "ppo_watersort.pt")
    s = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []])
    move = agent.select_move(s)
    assert move in s.legal_moves()
    res = agent.solve(s)
    assert res["moves"] and all(isinstance(m, tuple) for m in res["moves"])

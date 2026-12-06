export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const ADMIN_TOKEN_KEY = 'ws_admin_token';

export function getAdminToken(): string | null {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAdminToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['X-Admin-Token'] = token;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      msg = data.detail || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export interface LevelDTO {
  id: number;
  name: string;
  difficulty_tier: string;
  capacity: number;
  tubes: number[][];
  mystery_counts: number[];
  optimal_moves: number;
  ai_difficulty_score: number;
  is_custom: boolean;
  owner_player_id?: string | null;
}

export interface ThemeDTO {
  name: string;
  palette: string[];
  liquid_names: string[];
  background_css: string;
  background_rgb_top: number[];
  background_rgb_bottom: number[];
  tube_style: 'glass' | 'potion' | 'neon' | 'boba';
  art_direction: string;
  sdxl_prompt: string;
  sdxl_negative_prompt: string;
  ad_hook: string;
  used_fallback?: boolean;
  fallback_reason?: string | null;
}

export interface HealthDTO {
  status: string;
  ppo_loaded: boolean;
  level_ml_loaded: boolean;
  churn_ml_loaded: boolean;
  levels_in_db: number;
  sessions_in_db: number;
}

export const api = {
  health: () => request<HealthDTO>('/api/health'),
  adminLogin: (passcode: string) =>
    request<{ token: string; is_admin: boolean }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),
  adminVerify: () => request<{ is_admin: boolean }>('/api/admin/verify'),
  listLevels: (playerId: string) =>
    request<LevelDTO[]>(`/api/levels?player_id=${encodeURIComponent(playerId)}`),
  saveLevel: (payload: {
    name: string;
    difficulty_tier?: string;
    tubes: number[][];
    mystery_counts: number[];
    owner_player_id: string;
  }) => request<LevelDTO>('/api/levels', { method: 'POST', body: JSON.stringify(payload) }),
  deleteLevel: (id: number, playerId: string) =>
    request<{ deleted: boolean }>(`/api/levels/${id}?player_id=${encodeURIComponent(playerId)}`, {
      method: 'DELETE',
    }),
  generateLevel: (payload: {
    num_colors: number;
    empty_tubes: number;
    target_difficulty: 'easy' | 'medium' | 'hard' | 'expert';
    mystery_enabled: boolean;
    seed?: number | null;
  }) => request<any>('/api/levels/generate', { method: 'POST', body: JSON.stringify(payload) }),
  analyzeLevel: (payload: { tubes: number[][]; mystery_counts: number[] }) =>
    request<any>('/api/levels/analyze', { method: 'POST', body: JSON.stringify(payload) }),
  balanceLevel: (payload: {
    tubes: number[][];
    mystery_counts: number[];
    target_score: number;
    max_iterations?: number;
  }) => request<any>('/api/levels/balance', { method: 'POST', body: JSON.stringify(payload) }),

  hint: (payload: { tubes: number[][]; mystery_counts: number[] }) =>
    request<{ move: [number, number] | null; reason: string }>('/api/ai/hint', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  solve: (payload: {
    tubes: number[][];
    mystery_counts: number[];
    agent: 'astar' | 'ppo' | 'newbie' | 'casual' | 'pro';
  }) => request<any>('/api/ai/solve', { method: 'POST', body: JSON.stringify(payload) }),
  playtest: (payload: {
    tubes: number[][];
    mystery_counts: number[];
    episodes_per_bot: number;
  }) => request<any>('/api/ai/playtest', { method: 'POST', body: JSON.stringify(payload) }),
  batchQA: (payload: { episodes_per_bot: number; include_ppo: boolean }) =>
    request<any>('/api/ai/batch-qa', { method: 'POST', body: JSON.stringify(payload) }),
  ppoMetrics: () => request<any>('/api/ai/ppo-metrics'),
  exportQAReport: async (batch_result: any, format: 'csv' | 'json' | 'markdown') => {
    const token = getAdminToken();
    const res = await fetch(`${API_BASE}/api/ai/export-report`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'X-Admin-Token': token } : {}),
      },
      body: JSON.stringify({ batch_result, format }),
    });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return res.text();
  },

  recordSession: (payload: {
    player_id: string;
    level_id: number;
    won: boolean;
    gave_up: boolean;
    deadlock_hit: boolean;
    moves_count: number;
    optimal_moves: number;
    duration_sec: number;
    undo_count: number;
    restart_count: number;
    hint_count: number;
    extra_tube_used: number;
  }) => request<{ recorded: boolean }>('/api/telemetry/session', { method: 'POST', body: JSON.stringify(payload) }),

  analyticsOverview: (source: 'all' | 'human' | 'synthetic' = 'all') =>
    request<any>(`/api/analytics/overview?source=${source}`),
  mlModelInfo: () => request<any>('/api/ml/model-info'),
  predictLevel: (payload: { tubes: number[][]; mystery_counts: number[] }) =>
    request<any>('/api/ml/predict-level', { method: 'POST', body: JSON.stringify(payload) }),
  predictChurn: (payload: Record<string, number>) =>
    request<any>('/api/ml/predict-churn', { method: 'POST', body: JSON.stringify(payload) }),

  themePresets: () => request<ThemeDTO[]>('/api/genai/presets'),
  generateTheme: (payload: { prompt: string; provider: 'offline' | 'gemini' | 'groq'; api_key?: string | null }) =>
    request<ThemeDTO>('/api/genai/theme', { method: 'POST', body: JSON.stringify(payload) }),
  comfyuiWorkflow: (payload: { sdxl_prompt: string; negative_prompt: string; include_rmbg: boolean; seed?: number }) =>
    request<{ ui_workflow: any; api_prompt: any }>('/api/genai/comfyui-workflow', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  renderVideoAd: (payload: {
    tubes: number[][];
    mystery_counts: number[];
    theme: ThemeDTO;
    style: 'fail_ad' | 'pro_showcase';
    hook_text?: string;
  }) => request<any>('/api/genai/video-ad', { method: 'POST', body: JSON.stringify(payload) }),
  videoUrl: (path: string) => {
    const token = getAdminToken();
    const sep = path.includes('?') ? '&' : '?';
    return token ? `${API_BASE}${path}${sep}token=${encodeURIComponent(token)}` : `${API_BASE}${path}`;
  },
};

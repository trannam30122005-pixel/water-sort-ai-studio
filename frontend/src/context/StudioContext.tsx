import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, HealthDTO, LevelDTO, ThemeDTO } from '../api/client';

export type StudioTab = 'play' | 'lab' | 'ai' | 'analytics' | 'genai';

export const DEFAULT_THEME: ThemeDTO = {
  name: 'Sunlit Atelier',
  palette: [
    '#FF5E7E', '#38BDF8', '#22C55E', '#F59E0B', '#A855F7',
    '#FB7185', '#14B8A6', '#84CC16', '#F97316', '#6366F1',
  ],
  liquid_names: [
    'Strawberry Pop', 'Sky Soda', 'Mint Splash', 'Honey Mango', 'Grape Fizz',
    'Peach Blossom', 'Ocean Lagoon', 'Green Apple', 'Tangerine Jam', 'Blueberry Dew',
  ],
  background_css: 'linear-gradient(180deg, #E8F6FF 0%, #FFF8EE 58%, #FDECC8 100%)',
  background_rgb_top: [232, 246, 255],
  background_rgb_bottom: [253, 236, 200],
  tube_style: 'glass',
  art_direction: 'Warm sunlit wooden workshop with crystal-clear playful bottles and juicy candy-bright liquids.',
  sdxl_prompt: 'casual mobile puzzle game asset, sunlit cozy wooden workshop shelf with glossy crystal bottles filled with juicy fruit-colored layered liquids, Pixar-like soft lighting, warm friendly palette',
  sdxl_negative_prompt: 'dark gritty, neon horror, blurry, text, watermark, messy clutter',
  ad_hook: '99% GET STUCK AT MOVE 7 — CAN YOU BEAT IT?',
};

function getOrCreatePlayerId(): string {
  const key = 'watersort_player_id';
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created = `web-${crypto.randomUUID().slice(0, 12)}`;
    localStorage.setItem(key, created);
    return created;
  } catch {
    return 'web-guest';
  }
}

interface StudioContextValue {
  playerId: string;
  activeTab: StudioTab;
  setActiveTab: (tab: StudioTab) => void;
  activeTheme: ThemeDTO;
  setActiveTheme: (theme: ThemeDTO) => void;
  levels: LevelDTO[];
  refreshLevels: () => Promise<void>;
  selectedLevel: LevelDTO | null;
  setSelectedLevel: (lvl: LevelDTO) => void;
  playCustomLevel: (lvl: LevelDTO) => void;
  completedIds: number[];
  markCompleted: (id: number) => void;
  health: HealthDTO | null;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [activeTab, setActiveTab] = useState<StudioTab>('play');
  const [activeTheme, setActiveTheme] = useState<ThemeDTO>(DEFAULT_THEME);
  const [levels, setLevels] = useState<LevelDTO[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<LevelDTO | null>(null);
  const [health, setHealth] = useState<HealthDTO | null>(null);
  const [completedIds, setCompletedIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('watersort_completed_ids');
      return saved ? (JSON.parse(saved) as number[]) : [];
    } catch {
      return [];
    }
  });

  const refreshLevels = useCallback(async () => {
    try {
      const list = await api.listLevels(playerId);
      setLevels(list);
      setSelectedLevel((prev) => prev ?? list[0] ?? null);
    } catch (err) {
      console.error('Failed to load levels:', err);
    }
  }, [playerId]);

  useEffect(() => {
    void refreshLevels();
    api.health().then(setHealth).catch(() => setHealth(null));
  }, [refreshLevels]);

  const markCompleted = useCallback((id: number) => {
    setCompletedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem('watersort_completed_ids', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const playCustomLevel = useCallback((lvl: LevelDTO) => {
    setSelectedLevel(lvl);
    setActiveTab('play');
  }, []);

  return (
    <StudioContext.Provider
      value={{
        playerId,
        activeTab,
        setActiveTab,
        activeTheme,
        setActiveTheme,
        levels,
        refreshLevels,
        selectedLevel,
        setSelectedLevel,
        playCustomLevel,
        completedIds,
        markCompleted,
        health,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}

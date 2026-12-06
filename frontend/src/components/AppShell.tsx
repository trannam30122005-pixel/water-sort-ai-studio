import React from 'react';
import { BarChart3, Bot, FlaskConical, Gamepad2, Palette, Sparkles } from 'lucide-react';
import { StudioTab, useStudio } from '../context/StudioContext';

const TABS: { id: StudioTab; label: string; badge: string; icon: React.ReactNode }[] = [
  { id: 'play', label: 'Play Game', badge: 'Live', icon: <Gamepad2 className="h-4 w-4" /> },
  { id: 'lab', label: 'Level Lab', badge: 'Design', icon: <FlaskConical className="h-4 w-4" /> },
  { id: 'ai', label: 'AI & RL Tester', badge: 'PPO / A*', icon: <Bot className="h-4 w-4" /> },
  { id: 'analytics', label: 'Analytics & ML', badge: 'Churn', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'genai', label: 'GenAI & Video Ad', badge: 'ComfyUI', icon: <Sparkles className="h-4 w-4" /> },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeTab, setActiveTab, activeTheme, health } = useStudio();

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg shadow-sky-500/20">
              <FlaskConical className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-white">
                Water Sort AI Studio
              </h1>
              <p className="text-[11px] text-slate-400">
                Playable Puzzle + RL/Solver QA + ML Analytics + GenAI Pipeline
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
            {TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-sky-500 text-slate-950 shadow-sm shadow-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  <span
                    className={`hidden md:inline rounded px-1.5 py-0.5 text-[10px] ${
                      active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {t.badge}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300">
              <Palette className="h-3.5 w-3.5 text-sky-400" />
              {activeTheme.name}
            </span>
            <span
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
                health?.status === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.status === 'ok' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              {health?.status === 'ok' ? 'AI API Ready' : 'Connecting...'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5">{children}</main>
    </div>
  );
};

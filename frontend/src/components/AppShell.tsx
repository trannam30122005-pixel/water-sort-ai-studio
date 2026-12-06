import React from 'react';
import { BarChart3, Bot, Droplets, FlaskConical, Gamepad2, Palette, Sparkles } from 'lucide-react';
import { StudioTab, useStudio } from '../context/StudioContext';

const TABS: { id: StudioTab; label: string; icon: React.ReactNode; activeColor: string }[] = [
  { id: 'play', label: 'Play Game', icon: <Gamepad2 className="h-4 w-4" />, activeColor: 'bg-sky-500 text-white shadow-[0_3px_0_#0284c7]' },
  { id: 'lab', label: 'Level Lab', icon: <FlaskConical className="h-4 w-4" />, activeColor: 'bg-emerald-500 text-white shadow-[0_3px_0_#059669]' },
  { id: 'ai', label: 'AI & RL Tester', icon: <Bot className="h-4 w-4" />, activeColor: 'bg-violet-500 text-white shadow-[0_3px_0_#7c3aed]' },
  { id: 'analytics', label: 'Analytics & ML', icon: <BarChart3 className="h-4 w-4" />, activeColor: 'bg-amber-500 text-white shadow-[0_3px_0_#d97706]' },
  { id: 'genai', label: 'GenAI & Video Ad', icon: <Sparkles className="h-4 w-4" />, activeColor: 'bg-rose-500 text-white shadow-[0_3px_0_#e11d48]' },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeTab, setActiveTab, activeTheme, health } = useStudio();

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF7F0] text-slate-800">
      <header className="sticky top-0 z-30 border-b-2 border-[#EAE1D5] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 via-teal-400 to-emerald-400 shadow-[0_4px_0_#0284c7] border-2 border-white">
              <Droplets className="h-5 w-5 text-white stroke-[2.5]" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 leading-tight">
                Water Sort Studio
              </h1>
              <p className="text-[11px] font-semibold text-slate-500">
                Casual Puzzle Workshop & Game AI Suite
              </p>
            </div>
          </div>

          {/* Friendly Tactile Navigation */}
          <nav
            aria-label="Primary Studio Navigation"
            className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#F4EDE2] p-1.5 border border-[#E6DBCC]"
          >
            {TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`tactile-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    active
                      ? t.activeColor
                      : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Warm Theme & Live Server Pill */}
          <div className="hidden lg:flex items-center gap-2 text-xs font-semibold">
            <span className="flex items-center gap-1.5 rounded-full border-2 border-[#EAE1D5] bg-[#FFFBF5] px-3 py-1.5 text-slate-700">
              <Palette className="h-3.5 w-3.5 text-rose-500" />
              {activeTheme.name}
            </span>
            <span
              className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 ${
                health?.status === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.status === 'ok' ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              {health?.status === 'ok' ? 'Online' : 'Starting...'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
};

import React, { useState } from 'react';
import {
  BarChart3,
  Bot,
  Droplets,
  FlaskConical,
  Gamepad2,
  KeyRound,
  Lock,
  LogOut,
  Palette,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { StudioTab, useStudio } from '../context/StudioContext';

const TABS: { id: StudioTab; label: string; icon: React.ReactNode; activeColor: string }[] = [
  { id: 'play', label: 'Play Game', icon: <Gamepad2 className="h-4 w-4" />, activeColor: 'bg-sky-500 text-white shadow-[0_3px_0_#0284c7]' },
  { id: 'lab', label: 'Level Lab', icon: <FlaskConical className="h-4 w-4" />, activeColor: 'bg-emerald-500 text-white shadow-[0_3px_0_#059669]' },
  { id: 'ai', label: 'AI & RL Tester', icon: <Bot className="h-4 w-4" />, activeColor: 'bg-violet-500 text-white shadow-[0_3px_0_#7c3aed]' },
  { id: 'analytics', label: 'Analytics & ML', icon: <BarChart3 className="h-4 w-4" />, activeColor: 'bg-amber-500 text-white shadow-[0_3px_0_#d97706]' },
  { id: 'genai', label: 'GenAI & Video Ad', icon: <Sparkles className="h-4 w-4" />, activeColor: 'bg-rose-500 text-white shadow-[0_3px_0_#e11d48]' },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    isAdmin,
    loginAdmin,
    logoutAdmin,
    activeTab,
    setActiveTab,
    activeTheme,
    setActiveTheme,
    themePresets,
  } = useStudio();

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) return;
    setLoggingIn(true);
    setLoginError('');
    try {
      await loginAdmin(passcode);
      setShowLoginModal(false);
      setPasscode('');
    } catch (err: any) {
      setLoginError(err?.message || 'Sai mật khẩu Admin.');
    } finally {
      setLoggingIn(false);
    }
  };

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
                {isAdmin ? 'Water Sort AI Studio' : 'Water Sort Puzzle'}
              </h1>
              <p className="text-[11px] font-semibold text-slate-500">
                {isAdmin
                  ? 'Chế độ Admin — Level Lab · RL/QA · Analytics/ML · GenAI'
                  : 'Trò chơi phân loại màu nước thư giãn & rèn trí não'}
              </p>
            </div>
          </div>

          {/* Admin-only 5-Tab Studio Navigation */}
          {isAdmin && (
            <nav
              aria-label="Admin Studio Navigation"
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
          )}

          {/* Right Controls: Player Quick Theme Picker + Subtle Admin Gate */}
          <div className="flex items-center gap-2 text-xs font-bold">
            {/* Public theme selector so regular players can enjoy different bottle themes */}
            <label className="flex items-center gap-1.5 rounded-full border-2 border-[#EAE1D5] bg-[#FFFBF5] px-3 py-1.5 text-slate-700">
              <Palette className="h-3.5 w-3.5 text-rose-500 shrink-0" />
              <select
                aria-label="Chọn giao diện màu"
                value={activeTheme.name}
                onChange={(e) => {
                  const found = themePresets.find((p) => p.name === e.target.value);
                  if (found) setActiveTheme(found);
                }}
                className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
              >
                {themePresets.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            {isAdmin ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full border-2 border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" /> Admin
                </span>
                <button
                  type="button"
                  onClick={logoutAdmin}
                  className="tactile-btn flex items-center gap-1 rounded-full border-2 border-slate-200 bg-white px-3 py-1.5 text-slate-600 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 cursor-pointer"
                  title="Thoát chế độ Admin về góc nhìn người chơi"
                >
                  <LogOut className="h-3.5 w-3.5" /> Thoát
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setLoginError('');
                  setShowLoginModal(true);
                }}
                className="tactile-btn flex items-center gap-1 rounded-full border-2 border-[#EAE1D5] bg-white px-3 py-1.5 text-slate-500 hover:border-sky-300 hover:text-sky-700 cursor-pointer"
                title="Đăng nhập Studio Admin (dành cho quản trị & nhà tuyển dụng)"
              >
                <Lock className="h-3.5 w-3.5" /> Admin
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>

      {/* Admin Login Modal */}
      {showLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleLoginSubmit}
            className="w-full max-w-sm rounded-3xl border-2 border-[#EAE1D5] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-600">
                <KeyRound className="h-6 w-6" />
              </div>
              <h2 className="mt-3 font-display text-lg font-bold text-slate-900">Đăng nhập Studio Admin</h2>
              <p className="mt-1 text-xs font-medium text-slate-500">
                Mở khóa các công cụ nội bộ: Level Lab, AI/RL Tester, Analytics & ML Churn, và GenAI Video Ad.
              </p>
            </div>

            <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">
              Mật khẩu quản trị (Passcode)
              <input
                type="password"
                autoFocus
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Nhập passcode Admin..."
                className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-sky-400 focus:outline-none"
              />
            </label>

            {loginError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {loginError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowLoginModal(false)}
                className="tactile-btn rounded-xl border-2 border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={loggingIn || !passcode.trim()}
                className="tactile-btn rounded-xl bg-sky-500 shadow-[0_3px_0_#0284c7] px-5 py-2 text-xs font-extrabold text-white hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
              >
                {loggingIn ? 'Đang kiểm tra...' : 'Mở khóa Studio'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

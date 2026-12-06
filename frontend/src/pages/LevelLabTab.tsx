import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FlaskConical,
  Play,
  Plus,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { TubeView } from '../components/TubeView';
import { useStudio } from '../context/StudioContext';

export const LevelLabTab: React.FC = () => {
  const { activeTheme, playerId, refreshLevels, playCustomLevel } = useStudio();

  const [levelName, setLevelName] = useState('Custom Lab Level');
  const [tubes, setTubes] = useState<number[][]>([
    [0, 1, 2, 0],
    [1, 2, 0, 1],
    [2, 0, 1, 2],
    [],
    [],
  ]);
  const [mysteryCounts, setMysteryCounts] = useState<number[]>([0, 0, 0, 0, 0]);
  const [selectedColor, setSelectedColor] = useState<number>(0);

  // Generator controls
  const [genColors, setGenColors] = useState(5);
  const [genEmpty, setGenEmpty] = useState(2);
  const [genTier, setGenTier] = useState<'easy' | 'medium' | 'hard' | 'expert'>('medium');
  const [genMystery, setGenMystery] = useState(false);

  // Analysis & Auto-balance state
  const [analysis, setAnalysis] = useState<any>(null);
  const [balanceTarget, setBalanceTarget] = useState(60);
  const [balanceResult, setBalanceResult] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');

  const notify = (type: 'ok' | 'err', text: string) => setMessage({ type, text });

  const pushColorToTube = (idx: number) => {
    setTubes((prev) =>
      prev.map((t, i) => (i === idx && t.length < 4 ? [...t, selectedColor] : t)),
    );
    setAnalysis(null);
    setBalanceResult(null);
  };

  const popTube = (idx: number) => {
    setTubes((prev) => prev.map((t, i) => (i === idx ? t.slice(0, -1) : t)));
    setMysteryCounts((prev) =>
      prev.map((m, i) => (i === idx ? Math.min(m, Math.max(0, (tubes[idx]?.length || 1) - 2)) : m)),
    );
    setAnalysis(null);
  };

  const cycleMystery = (idx: number) => {
    const maxM = Math.max(0, (tubes[idx]?.length || 0) - 1);
    setMysteryCounts((prev) => prev.map((m, i) => (i === idx ? (m >= maxM ? 0 : m + 1) : m)));
  };

  const addTube = () => {
    if (tubes.length >= 14) return;
    setTubes((prev) => [...prev, []]);
    setMysteryCounts((prev) => [...prev, 0]);
  };

  const removeLastTube = () => {
    if (tubes.length <= 4) return;
    setTubes((prev) => prev.slice(0, -1));
    setMysteryCounts((prev) => prev.slice(0, -1));
  };

  const handleGenerate = async () => {
    setBusy('generate');
    setMessage(null);
    try {
      const res = await api.generateLevel({
        num_colors: genColors,
        empty_tubes: genEmpty,
        target_difficulty: genTier,
        mystery_enabled: genMystery,
      });
      setTubes(res.tubes);
      setMysteryCounts(res.mystery_counts);
      setLevelName(res.name);
      setAnalysis(null);
      setBalanceResult(null);
      notify('ok', `Generated solvable ${genColors}-color level (Difficulty ${res.ai_difficulty_score}/100, Optimal ${res.optimal_moves} moves).`);
    } catch (e: any) {
      notify('err', e.message || 'Generation failed');
    } finally {
      setBusy(null);
    }
  };

  const handleAnalyze = async () => {
    setBusy('analyze');
    setMessage(null);
    try {
      const res = await api.analyzeLevel({ tubes, mystery_counts: mysteryCounts });
      setAnalysis(res);
      notify('ok', res.solvable ? `Solvable in ${res.optimal_moves} optimal moves!` : 'Board is UNSOLVABLE.');
    } catch (e: any) {
      notify('err', e.message || 'Invalid board');
    } finally {
      setBusy(null);
    }
  };

  const handleBalance = async () => {
    setBusy('balance');
    setMessage(null);
    try {
      const res = await api.balanceLevel({
        tubes,
        mystery_counts: mysteryCounts,
        target_score: balanceTarget,
      });
      setBalanceResult(res);
      notify(
        'ok',
        `Auto-Balanced: Difficulty ${res.before.difficulty_score} → ${res.after.difficulty_score} (Target ${balanceTarget}).`,
      );
    } catch (e: any) {
      notify('err', e.message || 'Auto-balance failed');
    } finally {
      setBusy(null);
    }
  };

  const applyBalanced = () => {
    if (!balanceResult) return;
    setTubes(balanceResult.balanced_tubes);
    setMysteryCounts(balanceResult.mystery_counts);
    setAnalysis(null);
    notify('ok', 'Applied balanced board to editor!');
  };

  const handleSave = async () => {
    setBusy('save');
    setMessage(null);
    try {
      const saved = await api.saveLevel({
        name: levelName.trim() || 'Custom Level',
        difficulty_tier: 'custom',
        tubes,
        mystery_counts: mysteryCounts,
        owner_player_id: playerId,
      });
      await refreshLevels();
      notify('ok', `Saved "${saved.name}" to your personal library! You can play it now.`);
    } catch (e: any) {
      notify('err', e.message || 'Save failed');
    } finally {
      setBusy(null);
    }
  };

  const handlePlayNow = () => {
    playCustomLevel({
      id: Date.now(),
      name: levelName || 'Lab Draft',
      difficulty_tier: 'custom',
      capacity: 4,
      tubes,
      mystery_counts: mysteryCounts,
      optimal_moves: analysis?.optimal_moves ?? 0,
      ai_difficulty_score: analysis?.difficulty_score ?? 50,
      is_custom: true,
    });
  };

  const openExportJson = () => {
    setJsonText(JSON.stringify({ name: levelName, capacity: 4, tubes, mystery_counts: mysteryCounts }, null, 2));
    setJsonModalOpen(true);
  };

  const importJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed.tubes)) throw new Error('JSON must include a "tubes" array.');
      setTubes(parsed.tubes);
      setMysteryCounts(
        Array.isArray(parsed.mystery_counts) && parsed.mystery_counts.length === parsed.tubes.length
          ? parsed.mystery_counts
          : parsed.tubes.map(() => 0),
      );
      if (parsed.name) setLevelName(String(parsed.name));
      setJsonModalOpen(false);
      notify('ok', 'Imported level JSON.');
    } catch (e: any) {
      notify('err', e.message || 'Invalid JSON');
    }
  };

  // Compute color counts for live validation hint
  const colorCounts: Record<number, number> = {};
  tubes.forEach((t) => t.forEach((c) => { colorCounts[c] = (colorCounts[c] || 0) + 1; }));

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Visual Editor Canvas */}
      <section className="lg:col-span-7 flex flex-col gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-sky-400" />
              <input
                value={levelName}
                onChange={(e) => setLevelName(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-bold text-white focus:border-sky-400 focus:outline-none"
                placeholder="Level Name"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openExportJson}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> JSON
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={busy !== null}
                className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
              <button
                type="button"
                onClick={handlePlayNow}
                className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Play Level
              </button>
            </div>
          </div>

          {/* Color Palette Swatch Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">Brush:</span>
              {activeTheme.palette.map((hex, cIdx) => {
                const cnt = colorCounts[cIdx] || 0;
                const bad = cnt > 0 && cnt % 4 !== 0;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setSelectedColor(cIdx)}
                    style={{ backgroundColor: hex }}
                    className={`relative h-8 w-8 rounded-lg border-2 transition-transform cursor-pointer ${
                      selectedColor === cIdx ? 'scale-110 border-white ring-2 ring-sky-400' : 'border-black/30'
                    }`}
                    title={`${activeTheme.liquid_names[cIdx]} (${cnt} units)`}
                  >
                    {cnt > 0 && (
                      <span
                        className={`absolute -right-1.5 -top-1.5 rounded-full px-1 text-[10px] font-bold ${
                          bad ? 'bg-rose-500 text-white' : 'bg-slate-950 text-emerald-300 border border-emerald-500/50'
                        }`}
                      >
                        {cnt}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={addTube}
                disabled={tubes.length >= 14}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Tube
              </button>
              <button
                type="button"
                onClick={removeLastTube}
                disabled={tubes.length <= 4}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            </div>
          </div>

          <p className="mt-2 text-[11px] text-slate-400">
            Click a tube to add the selected liquid color (each color must total a multiple of 4). Use Pop or ? under each tube to adjust.
          </p>

          {/* Editable Tubes Grid */}
          <div
            style={{ background: activeTheme.background_css }}
            className="mt-4 flex flex-wrap items-end justify-center gap-x-5 gap-y-6 rounded-2xl border border-slate-700/70 p-6 min-h-[260px]"
          >
            {tubes.map((t, idx) => {
              const mc = mysteryCounts[idx] || 0;
              const vis = t.map((c, ci) => (ci < mc ? -1 : c));
              return (
                <div key={idx} className="flex flex-col items-center gap-1.5">
                  <TubeView
                    index={idx}
                    visibleCells={vis}
                    capacity={4}
                    theme={activeTheme}
                    compact
                    onClick={() => pushColorToTube(idx)}
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => popTube(idx)}
                      className="rounded bg-slate-900/90 border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800 cursor-pointer"
                    >
                      Pop
                    </button>
                    <button
                      type="button"
                      onClick={() => cycleMystery(idx)}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                        mc > 0
                          ? 'border-purple-400/60 bg-purple-500/30 text-purple-200'
                          : 'border-slate-700 bg-slate-900/90 text-slate-400'
                      }`}
                    >
                      ?{mc}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {message && (
            <div
              className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                message.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              {message.text}
            </div>
          )}
        </div>
      </section>

      {/* Right: Procedural Generator, Instant Solvability & Auto-Balancer */}
      <aside className="lg:col-span-5 flex flex-col gap-4">
        {/* Procedural Level Generator */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Wand2 className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-bold text-white">Procedural Level Generator</h3>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="flex flex-col gap-1 text-slate-300">
              Colors ({genColors})
              <input
                type="range"
                min={3}
                max={9}
                value={genColors}
                onChange={(e) => setGenColors(Number(e.target.value))}
                className="accent-sky-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              Empty Tubes ({genEmpty})
              <input
                type="range"
                min={2}
                max={3}
                value={genEmpty}
                onChange={(e) => setGenEmpty(Number(e.target.value))}
                className="accent-sky-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              Target Tier
              <select
                value={genTier}
                onChange={(e) => setGenTier(e.target.value as any)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              >
                <option value="easy">Easy (15–35)</option>
                <option value="medium">Medium (36–58)</option>
                <option value="hard">Hard (59–78)</option>
                <option value="expert">Expert (75–95)</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-4 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={genMystery}
                onChange={(e) => setGenMystery(e.target.checked)}
                className="h-4 w-4 accent-purple-500"
              />
              Enable Mystery (?)
            </label>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={busy !== null}
            className="w-full rounded-xl bg-sky-500 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
          >
            {busy === 'generate' ? 'Generating & Verifying via A*...' : 'Generate Solvable Level'}
          </button>
        </div>

        {/* Instant Solvability & ML Predictor */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" /> Instant AI & ML Evaluator
            </h3>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={busy !== null}
              className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {busy === 'analyze' ? 'Analyzing...' : 'Analyze Level'}
            </button>
          </div>

          {analysis ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-950 p-2.5 border border-slate-800">
                  <div className="flex justify-center">
                    {analysis.solvable ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-400" />
                    )}
                  </div>
                  <p className="mt-1 text-xs font-bold text-white">
                    {analysis.solvable ? 'Solvable' : 'Unsolvable'}
                  </p>
                  <p className="text-[10px] text-slate-400">{analysis.solver_ms}ms A*</p>
                </div>
                <div className="rounded-xl bg-slate-950 p-2.5 border border-slate-800">
                  <p className="text-lg font-extrabold text-sky-400">{analysis.optimal_moves}</p>
                  <p className="text-[10px] text-slate-400">Optimal Moves</p>
                </div>
                <div className="rounded-xl bg-slate-950 p-2.5 border border-slate-800">
                  <p className="text-lg font-extrabold text-amber-300">{analysis.difficulty_score}</p>
                  <p className="text-[10px] text-slate-400">AI Difficulty /100</p>
                </div>
              </div>

              {analysis.ml_prediction && (
                <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3 text-xs space-y-1">
                  <p className="font-bold text-indigo-200">ML Pre-Release Player Forecast</p>
                  <div className="flex justify-between text-slate-300">
                    <span>Predicted Player Fail Rate:</span>
                    <strong className="text-rose-300">
                      {(analysis.ml_prediction.expected_fail_rate * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Predicted +1 Tube Booster Rate:</span>
                    <strong className="text-amber-300">
                      {(analysis.ml_prediction.expected_extra_tube_rate * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Color Entropy / Buried Depth:</span>
                    <strong>
                      {analysis.structural_features.color_entropy} / {analysis.structural_features.buried_depth_mean}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Click <strong>Analyze Level</strong> to verify 100% solvability via Canonical A*, run fog-of-war bots,
              and forecast real player fail & booster rates with our RandomForest ML model.
            </p>
          )}
        </div>

        {/* Auto-Balancer */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">AI Auto-Balancer</h3>
          </div>
          <label className="flex flex-col gap-1 text-xs text-slate-300">
            Target Difficulty Score: <strong className="text-emerald-300">{balanceTarget} / 100</strong>
            <input
              type="range"
              min={15}
              max={90}
              value={balanceTarget}
              onChange={(e) => setBalanceTarget(Number(e.target.value))}
              className="accent-emerald-400"
            />
          </label>
          <button
            type="button"
            onClick={handleBalance}
            disabled={busy !== null}
            className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            {busy === 'balance' ? 'Optimizing Board Swaps...' : 'Auto-Balance to Target'}
          </button>

          {balanceResult && (
            <div className="rounded-xl border border-emerald-500/30 bg-slate-950 p-3 text-xs space-y-2">
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-slate-900 p-2">
                  <p className="text-[10px] text-slate-400">BEFORE</p>
                  <p className="text-sm font-bold text-slate-200">
                    Diff {balanceResult.before.difficulty_score}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Casual Win {(balanceResult.before.casual_win_rate * 100).toFixed(0)}%
                  </p>
                </div>
                <div className="rounded-lg bg-emerald-950/60 border border-emerald-500/30 p-2">
                  <p className="text-[10px] text-emerald-300">AFTER</p>
                  <p className="text-sm font-bold text-emerald-300">
                    Diff {balanceResult.after.difficulty_score}
                  </p>
                  <p className="text-[10px] text-emerald-200/80">
                    Casual Win {(balanceResult.after.casual_win_rate * 100).toFixed(0)}%
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={applyBalanced}
                className="w-full rounded-lg border border-emerald-400/50 bg-emerald-500/20 py-1.5 font-bold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
              >
                Apply Balanced Level to Editor
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* JSON Import/Export Modal */}
      {jsonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Upload className="h-4 w-4 text-sky-400" /> Level JSON Import / Export
            </h3>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={10}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-sky-200"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJsonModalOpen(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={importJson}
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
              >
                Import into Editor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

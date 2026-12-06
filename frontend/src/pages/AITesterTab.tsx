import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bot, Cpu, Download, Play, Zap } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { useStudio } from '../context/StudioContext';

export const AITesterTab: React.FC = () => {
  const { levels } = useStudio();
  const [selectedId, setSelectedId] = useState<number>(12);
  const [episodes, setEpisodes] = useState<number>(8);
  const [arenaResult, setArenaResult] = useState<any>(null);
  const [batchResult, setBatchResult] = useState<any>(null);
  const [ppoMetrics, setPpoMetrics] = useState<any>(null);
  const [busyArena, setBusyArena] = useState(false);
  const [busyBatch, setBusyBatch] = useState(false);

  useEffect(() => {
    api.ppoMetrics().then(setPpoMetrics).catch(() => {});
  }, []);

  const runSingleArena = async () => {
    const lvl = levels.find((l) => l.id === selectedId) || levels[0];
    if (!lvl) return;
    setBusyArena(true);
    try {
      const res = await api.playtest({
        tubes: lvl.tubes,
        mystery_counts: lvl.mystery_counts,
        episodes_per_bot: episodes,
      });
      setArenaResult({ level: lvl, ...res });
    } finally {
      setBusyArena(false);
    }
  };

  const runBatchAll = async () => {
    setBusyBatch(true);
    try {
      const res = await api.batchQA({ episodes_per_bot: 4, include_ppo: true });
      setBatchResult(res);
    } finally {
      setBusyBatch(false);
    }
  };

  const downloadReport = async (fmt: 'csv' | 'json' | 'markdown') => {
    if (!batchResult) return;
    const content = await api.exportQAReport(batchResult, fmt);
    const ext = fmt === 'markdown' ? 'md' : fmt;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `watersort_qa_report.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const botChartData = arenaResult
    ? Object.entries(arenaResult.bots).map(([key, val]: [string, any]) => ({
        agent: key.toUpperCase(),
        winRate: Math.round((val.win_rate || 0) * 100),
        deadlockRate: Math.round((val.deadlock_rate || 0) * 100),
        avgMoves: val.avg_moves,
        avgMs: val.avg_ms,
      }))
    : [];

  return (
    <div className="space-y-5">
      {/* Section 1: Single-Level Head-to-Head Arena */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Bot className="h-5 w-5 text-sky-400" /> AI & RL Playtest Arena (Head-to-Head)
            </h2>
            <p className="text-xs text-slate-400">
              Benchmark Canonical A* Solver, PyTorch Maskable PPO RL Agent, and Fog-of-War Player Personas (Newbie / Casual / Pro).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            >
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} (Diff {l.ai_difficulty_score})
                </option>
              ))}
            </select>
            <select
              value={episodes}
              onChange={(e) => setEpisodes(Number(e.target.value))}
              className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
            >
              <option value={5}>5 runs/bot</option>
              <option value={10}>10 runs/bot</option>
              <option value={20}>20 runs/bot</option>
            </select>
            <button
              type="button"
              onClick={runSingleArena}
              disabled={busyArena}
              className="flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {busyArena ? 'Simulating...' : 'Run Arena'}
            </button>
          </div>
        </div>

        {arenaResult && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-6 h-64 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={botChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="agent" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} unit="%" />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="winRate" name="Win Rate %" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="deadlockRate" name="Deadlock %" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="lg:col-span-6 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-bold text-white">{arenaResult.level.name}</span>
                <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-bold text-amber-300">
                  AI Difficulty: {arenaResult.difficulty_score}/100 · Optimal: {arenaResult.optimal_moves} moves
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2">Agent</th>
                    <th className="py-2">Win %</th>
                    <th className="py-2">Deadlock %</th>
                    <th className="py-2">Avg Moves</th>
                    <th className="py-2">Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {botChartData.map((row) => (
                    <tr key={row.agent} className="border-b border-slate-800/50 text-slate-200">
                      <td className="py-2 font-bold text-sky-300">{row.agent}</td>
                      <td className="py-2 text-emerald-300 font-semibold">{row.winRate}%</td>
                      <td className="py-2 text-rose-300">{row.deadlockRate}%</td>
                      <td className="py-2">{row.avgMoves}</td>
                      <td className="py-2 text-slate-400">{row.avgMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Batch Playtest All 30 Campaign Levels + Spike Detector */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-400" /> Automated Batch QA & Difficulty Spike Detector (Levels 1–30)
            </h2>
            <p className="text-xs text-slate-400">
              Runs automated Python playtesting across all 30 campaign levels, flags unfair difficulty spikes, and exports QA reports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={runBatchAll}
              disabled={busyBatch}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {busyBatch ? 'Running 30-Level QA Suite...' : 'Run Full 30-Level Batch QA'}
            </button>
            {batchResult && (
              <>
                <button
                  type="button"
                  onClick={() => downloadReport('csv')}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadReport('markdown')}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> Report.md
                </button>
                <button
                  type="button"
                  onClick={() => downloadReport('json')}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> JSON
                </button>
              </>
            )}
          </div>
        </div>

        {batchResult && (
          <div className="space-y-4">
            <div className="h-72 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={batchResult.levels.map((l: any) => ({
                    level: `L${l.level_id}`,
                    difficulty: l.difficulty_score,
                    casualWinPct: Math.round(l.casual_win_rate * 100),
                    proWinPct: Math.round(l.pro_win_rate * 100),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="level" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="difficulty" name="AI Difficulty Score" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="casualWinPct" name="Casual Bot Win %" stroke="#38bdf8" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="proWinPct" name="Pro Bot Win %" stroke="#10b981" strokeWidth={1.8} strokeDasharray="4 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {batchResult.spikes.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" /> Flagged Difficulty Spikes ({batchResult.spikes.length})
                </h3>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {batchResult.spikes.map((sp: any) => (
                    <div
                      key={sp.level_id}
                      className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <strong className="text-rose-200">{sp.name}</strong>
                        <span className="rounded bg-rose-500/30 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-200">
                          +{sp.delta_score} pts · -{Math.round(sp.casual_win_drop * 100)}% win
                        </span>
                      </div>
                      <p className="mt-1 text-slate-300">{sp.suggestion}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 3: Maskable PPO Training Telemetry */}
      {ppoMetrics && ppoMetrics.history?.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Cpu className="h-5 w-5 text-purple-400" /> Maskable PPO Reinforcement Learning — Training Curve
              </h2>
              <p className="text-xs text-slate-400">
                {ppoMetrics.algorithm} · Best Holdout Win Rate:{' '}
                <strong className="text-emerald-300">{Math.round(ppoMetrics.best_eval_win_rate * 100)}%</strong> (vs
                Newbie {Math.round(ppoMetrics.newbie_baseline_win_rate * 100)}%) · Weights: {ppoMetrics.checkpoint_kb} KB
              </p>
            </div>
          </div>

          <div className="h-56 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={ppoMetrics.history.map((h: any) => ({
                  step: `${(h.step / 1000).toFixed(1)}k`,
                  winPct: Math.round(h.eval_win_rate * 100),
                  avgSteps: h.avg_steps,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="step" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="winPct" name="PPO Holdout Win Rate %" stroke="#a855f7" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
};

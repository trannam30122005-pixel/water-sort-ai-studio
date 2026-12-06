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

const LIGHT_TOOLTIP = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E6DBCC',
  borderRadius: '12px',
  color: '#1E293B',
  fontSize: 12,
  boxShadow: '0 8px 20px rgba(0,0,0,0.08)',
};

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
      <section className="studio-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Bot className="h-5 w-5 text-violet-500" /> Đấu trường kiểm thử AI & RL
            </h2>
            <p className="text-xs font-medium text-slate-500">
              So sánh trực tiếp A* Exact Solver, PyTorch Maskable PPO RL Agent và 3 nhóm Bot giả lập người chơi (Newbie / Casual / Pro).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3 py-2 text-xs font-bold text-slate-800"
            >
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} (Độ khó {l.ai_difficulty_score})
                </option>
              ))}
            </select>
            <select
              value={episodes}
              onChange={(e) => setEpisodes(Number(e.target.value))}
              className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-2.5 py-2 text-xs font-bold text-slate-800"
            >
              <option value={5}>5 ván/bot</option>
              <option value={10}>10 ván/bot</option>
              <option value={20}>20 ván/bot</option>
            </select>
            <button
              type="button"
              onClick={runSingleArena}
              disabled={busyArena}
              className="tactile-btn flex items-center gap-1.5 rounded-xl bg-violet-500 shadow-[0_3px_0_#6d28d9] px-4 py-2 text-xs font-extrabold text-white hover:bg-violet-400 disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {busyArena ? 'Đang giả lập...' : 'Chạy đối kháng'}
            </button>
          </div>
        </div>

        {arenaResult && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-6 h-64 studio-well p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={botChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2D8C8" />
                  <XAxis dataKey="agent" stroke="#475569" fontSize={11} />
                  <YAxis stroke="#475569" fontSize={11} unit="%" />
                  <Tooltip contentStyle={LIGHT_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="winRate" name="Tỷ lệ thắng %" fill="#10b981" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="deadlockRate" name="Tỷ lệ kẹt %" fill="#f43f5e" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="lg:col-span-6 overflow-x-auto studio-well p-3.5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-display text-sm font-bold text-slate-900">{arenaResult.level.name}</span>
                <span className="rounded-full bg-amber-100 border border-amber-200 px-3 py-0.5 font-extrabold text-amber-800">
                  Độ khó AI: {arenaResult.difficulty_score}/100 · Tối ưu: {arenaResult.optimal_moves} bước
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-[#E6DBCC] text-slate-500">
                    <th className="py-2">Agent</th>
                    <th className="py-2">Thắng %</th>
                    <th className="py-2">Kẹt %</th>
                    <th className="py-2">Bước TB</th>
                    <th className="py-2">Thời gian</th>
                  </tr>
                </thead>
                <tbody>
                  {botChartData.map((row) => (
                    <tr key={row.agent} className="border-b border-[#EFE7DC] text-slate-800 font-semibold">
                      <td className="py-2 font-extrabold text-violet-700">{row.agent}</td>
                      <td className="py-2 text-emerald-700 font-extrabold">{row.winRate}%</td>
                      <td className="py-2 text-rose-600">{row.deadlockRate}%</td>
                      <td className="py-2">{row.avgMoves}</td>
                      <td className="py-2 text-slate-500">{row.avgMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Batch Playtest All 30 Campaign Levels + Spike Detector */}
      <section className="studio-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" /> Kiểm thử hàng loạt 30 màn & Cảnh báo đột biến độ khó
            </h2>
            <p className="text-xs font-medium text-slate-500">
              Tự động playtest cả 30 màn bằng Python, phát hiện điểm tăng độ khó đột ngột (Difficulty Spike) và xuất báo cáo QA.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={runBatchAll}
              disabled={busyBatch}
              className="tactile-btn rounded-xl bg-amber-400 shadow-[0_3px_0_#d97706] px-4 py-2 text-xs font-extrabold text-slate-900 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {busyBatch ? 'Đang chạy QA 30 màn...' : 'Chạy Batch QA 30 màn'}
            </button>
            {batchResult && (
              <>
                <button
                  type="button"
                  onClick={() => downloadReport('csv')}
                  className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-sky-500" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadReport('markdown')}
                  className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-500" /> Report.md
                </button>
                <button
                  type="button"
                  onClick={() => downloadReport('json')}
                  className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-violet-500" /> JSON
                </button>
              </>
            )}
          </div>
        </div>

        {batchResult && (
          <div className="space-y-4">
            <div className="h-72 studio-well p-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={batchResult.levels.map((l: any) => ({
                    level: `L${l.level_id}`,
                    difficulty: l.difficulty_score,
                    casualWinPct: Math.round(l.casual_win_rate * 100),
                    proWinPct: Math.round(l.pro_win_rate * 100),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2D8C8" />
                  <XAxis dataKey="level" stroke="#475569" fontSize={10} />
                  <YAxis stroke="#475569" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={LIGHT_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="difficulty" name="Điểm độ khó AI" stroke="#f59e0b" strokeWidth={3} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="casualWinPct" name="Casual Bot Win %" stroke="#0ea5e9" strokeWidth={2.2} dot={false} />
                  <Line type="monotone" dataKey="proWinPct" name="Pro Bot Win %" stroke="#10b981" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {batchResult.spikes.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-rose-600 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" /> Phát hiện {batchResult.spikes.length} điểm đột biến độ khó (Difficulty Spikes)
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {batchResult.spikes.map((sp: any) => (
                    <div
                      key={sp.level_id}
                      className="rounded-2xl border-2 border-rose-200 bg-rose-50 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="font-display text-sm text-rose-900">{sp.name}</strong>
                        <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          +{sp.delta_score} điểm · -{Math.round(sp.casual_win_drop * 100)}% win
                        </span>
                      </div>
                      <p className="mt-1.5 font-medium text-rose-800">{sp.suggestion}</p>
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
        <section className="studio-card p-5 space-y-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Cpu className="h-5 w-5 text-violet-500" /> Biểu đồ huấn luyện Maskable PPO (Reinforcement Learning)
            </h2>
            <p className="text-xs font-medium text-slate-500">
              {ppoMetrics.algorithm} · Holdout Win Rate cao nhất:{' '}
              <strong className="text-emerald-600">{Math.round(ppoMetrics.best_eval_win_rate * 100)}%</strong> (so với
              Newbie {Math.round(ppoMetrics.newbie_baseline_win_rate * 100)}%) · Trọng số: {ppoMetrics.checkpoint_kb} KB
            </p>
          </div>

          <div className="h-56 studio-well p-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={ppoMetrics.history.map((h: any) => ({
                  step: `${(h.step / 1000).toFixed(1)}k`,
                  winPct: Math.round(h.eval_win_rate * 100),
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2D8C8" />
                <XAxis dataKey="step" stroke="#475569" fontSize={11} />
                <YAxis stroke="#475569" fontSize={11} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={LIGHT_TOOLTIP} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="winPct" name="PPO Holdout Win Rate %" stroke="#8b5cf6" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
};

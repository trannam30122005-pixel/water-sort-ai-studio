import React, { useEffect, useState } from 'react';
import { Activity, AlertCircle, BarChart3, Brain, RefreshCw, ShieldAlert, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { api } from '../api/client';
import { useStudio } from '../context/StudioContext';

const ARCHETYPES = {
  engaged: {
    label: 'Engaged Casual',
    recent_loss_streak: 1,
    recent_win_rate: 0.82,
    avg_moves_over_optimal: 1.18,
    deadlock_rate: 0.12,
    undo_per_level: 1.0,
    restart_per_level: 0.3,
    extra_tube_used_rate: 0.15,
    avg_duration_sec: 42,
    highest_level_reached: 18,
  },
  frustrated: {
    label: 'Frustrated Stuck Player',
    recent_loss_streak: 6,
    recent_win_rate: 0.18,
    avg_moves_over_optimal: 2.05,
    deadlock_rate: 0.78,
    undo_per_level: 4.5,
    restart_per_level: 3.8,
    extra_tube_used_rate: 0.1,
    avg_duration_sec: 145,
    highest_level_reached: 12,
  },
  booster: {
    label: 'Booster Power User',
    recent_loss_streak: 2,
    recent_win_rate: 0.72,
    avg_moves_over_optimal: 1.4,
    deadlock_rate: 0.45,
    undo_per_level: 2.4,
    restart_per_level: 0.9,
    extra_tube_used_rate: 0.8,
    avg_duration_sec: 68,
    highest_level_reached: 24,
  },
};

export const AnalyticsMLTab: React.FC = () => {
  const { levels } = useStudio();
  const [source, setSource] = useState<'all' | 'human' | 'synthetic'>('all');
  const [overview, setOverview] = useState<any>(null);
  const [modelInfo, setModelInfo] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  // Level ML Predictor state
  const [predLevelId, setPredLevelId] = useState<number>(12);
  const [lvlPred, setLvlPred] = useState<any>(null);
  const [busyLvlPred, setBusyLvlPred] = useState(false);

  // Churn ML Simulator state
  const [profile, setProfile] = useState<Record<string, number>>({
    recent_loss_streak: ARCHETYPES.frustrated.recent_loss_streak,
    recent_win_rate: ARCHETYPES.frustrated.recent_win_rate,
    avg_moves_over_optimal: ARCHETYPES.frustrated.avg_moves_over_optimal,
    deadlock_rate: ARCHETYPES.frustrated.deadlock_rate,
    undo_per_level: ARCHETYPES.frustrated.undo_per_level,
    restart_per_level: ARCHETYPES.frustrated.restart_per_level,
    extra_tube_used_rate: ARCHETYPES.frustrated.extra_tube_used_rate,
    avg_duration_sec: ARCHETYPES.frustrated.avg_duration_sec,
    highest_level_reached: ARCHETYPES.frustrated.highest_level_reached,
  });
  const [churnPred, setChurnPred] = useState<any>(null);

  const loadAnalytics = async (src: 'all' | 'human' | 'synthetic') => {
    setLoading(true);
    try {
      const [ov, info] = await Promise.all([api.analyticsOverview(src), api.mlModelInfo()]);
      setOverview(ov);
      setModelInfo(info);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics(source);
  }, [source]);

  useEffect(() => {
    api.predictChurn(profile).then(setChurnPred).catch(() => {});
  }, [profile]);

  const runLevelPrediction = async (lvlId = predLevelId) => {
    const lvl = levels.find((l) => l.id === lvlId) || levels[0];
    if (!lvl) return;
    setBusyLvlPred(true);
    try {
      const res = await api.predictLevel({ tubes: lvl.tubes, mystery_counts: lvl.mystery_counts });
      setLvlPred({ levelName: lvl.name, ...res });
    } finally {
      setBusyLvlPred(false);
    }
  };

  useEffect(() => {
    if (levels.length > 0 && !lvlPred) {
      void runLevelPrediction(levels.find((l) => l.id === 12)?.id || levels[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levels.length]);

  const summary = overview?.summary;

  return (
    <div className="space-y-5">
      {/* Header & Source Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-sky-400" /> Game Data, Live Telemetry & ML Behavior Predictors
          </h2>
          <p className="text-xs text-slate-400">
            Play any level in Tab 1, then switch filter to <strong>Real Web Players</strong> to inspect your live telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-700 bg-slate-950 p-1 text-xs">
            {(
              [
                ['all', 'All (Real + Baseline)'],
                ['human', 'Real Web Players'],
                ['synthetic', 'Baseline (5k)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSource(k)}
                className={`rounded-lg px-2.5 py-1.5 font-semibold cursor-pointer ${
                  source === k ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => loadAnalytics(source)}
            className="rounded-xl border border-slate-700 bg-slate-950 p-2 text-slate-300 hover:bg-slate-800 cursor-pointer"
            title="Refresh Telemetry"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <p className="text-[11px] text-slate-400">Total Sessions</p>
            <p className="mt-1 text-2xl font-extrabold text-white">{summary.total_sessions.toLocaleString()}</p>
            <p className="text-[11px] text-emerald-300">{summary.human_sessions} live web plays</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <p className="text-[11px] text-slate-400">Overall Win Rate</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-400">
              {(summary.overall_win_rate * 100).toFixed(1)}%
            </p>
            <p className="text-[11px] text-slate-400">Across active levels</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <p className="text-[11px] text-slate-400">Avg Moves / Optimal</p>
            <p className="mt-1 text-2xl font-extrabold text-sky-400">{summary.avg_moves_ratio}x</p>
            <p className="text-[11px] text-slate-400">Efficiency index</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <p className="text-[11px] text-slate-400">+1 Tube Booster Rate</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-400">
              {(summary.booster_trigger_rate * 100).toFixed(1)}%
            </p>
            <p className="text-[11px] text-slate-400">Rewarded Ad trigger</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <p className="text-[11px] text-slate-400">AI vs Actual Fail R²</p>
            <p className="mt-1 text-2xl font-extrabold text-purple-400">{summary.ai_actual_r2}</p>
            <p className="text-[11px] text-slate-400">Bot-to-human fidelity</p>
          </div>
        </div>
      )}

      {/* Charts Row */}
      {overview && overview.level_funnel.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Funnel Reach & Sessions */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-sky-400" /> Level Progression Funnel (Sessions & Drop-Off)
            </h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={overview.level_funnel.map((d: any) => ({
                    lvl: `L${d.level_id}`,
                    sessions: d.sessions,
                    failPct: Math.round(d.fail_rate * 100),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="lvl" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="sessions" name="Sessions Reached" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* AI Difficulty vs Actual Player Fail Rate Scatter */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-purple-400" /> AI Difficulty Score vs. Actual Player Fail Rate (R² ={' '}
              {summary?.ai_actual_r2})
            </h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    type="number"
                    dataKey="aiDiff"
                    name="AI Difficulty"
                    stroke="#94a3b8"
                    fontSize={10}
                    domain={[0, 100]}
                  />
                  <YAxis
                    type="number"
                    dataKey="failPct"
                    name="Actual Fail %"
                    unit="%"
                    stroke="#94a3b8"
                    fontSize={10}
                    domain={[0, 100]}
                  />
                  <ZAxis dataKey="boosterPct" range={[50, 220]} name="Booster %" />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }}
                  />
                  <Scatter
                    name="Campaign Levels"
                    data={overview.ai_vs_actual.map((d: any) => ({
                      aiDiff: d.ai_difficulty_score,
                      failPct: Math.round(d.actual_fail_rate * 100),
                      boosterPct: Math.round(d.booster_rate * 100),
                      level: d.name,
                    }))}
                    fill="#a855f7"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Win Rate vs Booster Rate per Level */}
          <div className="lg:col-span-12 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              Win Rate vs. +1 Tube Booster Monetization Rate by Level
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={overview.level_funnel.map((d: any) => ({
                    lvl: `L${d.level_id}`,
                    winPct: Math.round(d.win_rate * 100),
                    boosterPct: Math.round(d.booster_rate * 100),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="lvl" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} unit="%" />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="winPct" name="Win Rate %" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="boosterPct" name="+1 Tube Booster %" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-center text-xs text-slate-400">
          No telemetry sessions recorded yet for filter <strong>{source}</strong>. Play a round in Tab 1 (Play Game)
          to see live human data appear here!
        </div>
      )}

      {/* ML Models Workbench */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* ML Model 1: Pre-Release Level Fail & Booster Predictor */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Brain className="h-4 w-4 text-sky-400" /> ML Model 1: Level Fail & Booster Predictor
              </h3>
              {modelInfo?.level_predictor && (
                <p className="text-[11px] text-slate-400">
                  Trained on {modelInfo.level_predictor.corpus_size} diverse levels · Holdout R²:{' '}
                  <strong className="text-emerald-300">{modelInfo.level_predictor.fail_rate_r2}</strong> · MAE:{' '}
                  {modelInfo.level_predictor.fail_rate_mae}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <select
                value={predLevelId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setPredLevelId(id);
                  void runLevelPrediction(id);
                }}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white max-w-[200px]"
              >
                {levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {lvlPred && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                  <p className="text-[10px] text-slate-400">PREDICTED FAIL RATE</p>
                  <p className="mt-1 text-xl font-extrabold text-rose-400">
                    {(lvlPred.expected_fail_rate * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                  <p className="text-[10px] text-slate-400">PREDICTED +1 TUBE</p>
                  <p className="mt-1 text-xl font-extrabold text-amber-400">
                    {(lvlPred.expected_extra_tube_rate * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                  <p className="text-[10px] text-slate-400">RISK TIER</p>
                  <p className="mt-1 text-sm font-extrabold uppercase text-sky-300">
                    {String(lvlPred.risk_tier).replace('_', ' ')}
                  </p>
                </div>
              </div>

              <div className="h-44 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <p className="mb-1 text-[10px] font-bold uppercase text-slate-400">
                  Permutation Feature Importance {busyLvlPred ? '(updating...)' : ''}
                </p>
                <ResponsiveContainer width="100%" height="88%">
                  <BarChart
                    layout="vertical"
                    data={lvlPred.feature_importances.slice(0, 6).map((f: any) => ({
                      feature: f.feature.replace(/_/g, ' '),
                      imp: Number((f.importance * 100).toFixed(1)),
                    }))}
                  >
                    <XAxis type="number" stroke="#94a3b8" fontSize={10} />
                    <YAxis type="category" dataKey="feature" stroke="#cbd5e1" fontSize={10} width={115} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 11 }} />
                    <Bar dataKey="imp" name="Importance" fill="#38bdf8" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </section>

        {/* ML Model 2: Interactive Player Churn Predictor */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-400" /> ML Model 2: Player Churn Risk Simulator
              </h3>
              {modelInfo?.churn_predictor && (
                <p className="text-[11px] text-slate-400">
                  RandomForestClassifier ({modelInfo.churn_predictor.corpus_size} profiles) · ROC-AUC:{' '}
                  <strong className="text-emerald-300">{modelInfo.churn_predictor.roc_auc}</strong> · F1:{' '}
                  {modelInfo.churn_predictor.f1_score}
                </p>
              )}
            </div>
            <div className="flex gap-1.5">
              {Object.entries(ARCHETYPES).map(([key, arch]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    const { label: _, ...nums } = arch;
                    setProfile(nums);
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:border-sky-400 hover:text-white cursor-pointer"
                >
                  {arch.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="flex flex-col gap-1 text-slate-300">
              Recent Loss Streak: <strong>{profile.recent_loss_streak}</strong>
              <input
                type="range"
                min={0}
                max={9}
                step={1}
                value={profile.recent_loss_streak}
                onChange={(e) => setProfile({ ...profile, recent_loss_streak: Number(e.target.value) })}
                className="accent-rose-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              Recent Win Rate: <strong>{Math.round(profile.recent_win_rate * 100)}%</strong>
              <input
                type="range"
                min={0.05}
                max={0.98}
                step={0.05}
                value={profile.recent_win_rate}
                onChange={(e) => setProfile({ ...profile, recent_win_rate: Number(e.target.value) })}
                className="accent-emerald-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              Deadlock Rate: <strong>{Math.round(profile.deadlock_rate * 100)}%</strong>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={profile.deadlock_rate}
                onChange={(e) => setProfile({ ...profile, deadlock_rate: Number(e.target.value) })}
                className="accent-amber-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              Restarts / Level: <strong>{profile.restart_per_level}</strong>
              <input
                type="range"
                min={0}
                max={6}
                step={0.2}
                value={profile.restart_per_level}
                onChange={(e) => setProfile({ ...profile, restart_per_level: Number(e.target.value) })}
                className="accent-sky-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              +1 Tube Booster Rate: <strong>{Math.round(profile.extra_tube_used_rate * 100)}%</strong>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={profile.extra_tube_used_rate}
                onChange={(e) => setProfile({ ...profile, extra_tube_used_rate: Number(e.target.value) })}
                className="accent-purple-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              Highest Level Reached: <strong>L{profile.highest_level_reached}</strong>
              <input
                type="range"
                min={1}
                max={30}
                step={1}
                value={profile.highest_level_reached}
                onChange={(e) => setProfile({ ...profile, highest_level_reached: Number(e.target.value) })}
                className="accent-sky-400"
              />
            </label>
          </div>

          {churnPred && (
            <div
              className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                churnPred.risk_level === 'high'
                  ? 'border-rose-500/50 bg-rose-950/35'
                  : churnPred.risk_level === 'medium'
                    ? 'border-amber-500/50 bg-amber-950/30'
                    : 'border-emerald-500/50 bg-emerald-950/30'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4" /> 7-Day Churn Risk:{' '}
                  <span className="uppercase">{churnPred.risk_level}</span>
                </span>
                <span className="text-xl font-extrabold text-white">
                  {(churnPred.churn_probability * 100).toFixed(1)}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  style={{ width: `${Math.round(churnPred.churn_probability * 100)}%` }}
                  className={`h-full transition-all duration-300 ${
                    churnPred.risk_level === 'high'
                      ? 'bg-rose-500'
                      : churnPred.risk_level === 'medium'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                  }`}
                />
              </div>
              <p className="text-slate-200">
                <strong>Retention Action:</strong> {churnPred.recommended_action}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

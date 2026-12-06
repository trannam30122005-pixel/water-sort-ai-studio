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

const LIGHT_TOOLTIP = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E6DBCC',
  borderRadius: '12px',
  color: '#1E293B',
  fontSize: 12,
  boxShadow: '0 8px 20px rgba(0,0,0,0.08)',
};

const ARCHETYPES = {
  engaged: {
    label: 'Chơi đều tay',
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
    label: 'Đang kẹt & nản',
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
    label: 'Hay dùng Booster',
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

  const [predLevelId, setPredLevelId] = useState<number>(12);
  const [lvlPred, setLvlPred] = useState<any>(null);
  const [busyLvlPred, setBusyLvlPred] = useState(false);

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
      <div className="studio-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-amber-500" /> Phân tích chỉ số Game & Mô hình dự đoán ML
          </h2>
          <p className="text-xs font-medium text-slate-500">
            Chơi thử 1 màn ở Tab 1 rồi bấm <strong>Người chơi thật</strong> để thấy dữ liệu của chính bạn xuất hiện trực tiếp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border-2 border-[#E6DBCC] bg-[#F6F0E6] p-1 text-xs">
            {(
              [
                ['all', 'Tất cả (Thật + Nền)'],
                ['human', 'Người chơi thật'],
                ['synthetic', 'Dữ liệu nền (5k)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSource(k)}
                className={`rounded-lg px-3 py-1.5 font-extrabold cursor-pointer ${
                  source === k ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => loadAnalytics(source)}
            className="tactile-btn rounded-xl border-2 border-[#E6DBCC] bg-white p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <div className="studio-card p-4">
            <p className="text-[11px] font-bold text-slate-500">Tổng phiên chơi</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900">
              {summary.total_sessions.toLocaleString()}
            </p>
            <p className="text-[11px] font-bold text-emerald-600">{summary.human_sessions} lượt chơi web thật</p>
          </div>
          <div className="studio-card p-4">
            <p className="text-[11px] font-bold text-slate-500">Tỷ lệ thắng chung</p>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-600">
              {(summary.overall_win_rate * 100).toFixed(1)}%
            </p>
            <p className="text-[11px] font-medium text-slate-500">Trên toàn bộ màn</p>
          </div>
          <div className="studio-card p-4">
            <p className="text-[11px] font-bold text-slate-500">Bước đi / Tối ưu</p>
            <p className="mt-1 font-display text-2xl font-bold text-sky-600">{summary.avg_moves_ratio}x</p>
            <p className="text-[11px] font-medium text-slate-500">Hiệu suất giải màn</p>
          </div>
          <div className="studio-card p-4">
            <p className="text-[11px] font-bold text-slate-500">Tỷ lệ dùng +1 Ống</p>
            <p className="mt-1 font-display text-2xl font-bold text-amber-600">
              {(summary.booster_trigger_rate * 100).toFixed(1)}%
            </p>
            <p className="text-[11px] font-medium text-slate-500">Chỉ số Rewarded Ad</p>
          </div>
          <div className="studio-card p-4">
            <p className="text-[11px] font-bold text-slate-500">Tương quan AI vs Thực tế</p>
            <p className="mt-1 font-display text-2xl font-bold text-violet-600">R² = {summary.ai_actual_r2}</p>
            <p className="text-[11px] font-medium text-slate-500">Độ sát của AI Playtest</p>
          </div>
        </div>
      )}

      {/* Charts Row */}
      {overview && overview.level_funnel.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6 studio-card p-4">
            <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-sky-500" /> Phễu người chơi qua 30 màn (Level Funnel)
            </h3>
            <div className="h-60 studio-well p-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={overview.level_funnel.map((d: any) => ({
                    lvl: `L${d.level_id}`,
                    sessions: d.sessions,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2D8C8" />
                  <XAxis dataKey="lvl" stroke="#475569" fontSize={10} />
                  <YAxis stroke="#475569" fontSize={10} />
                  <Tooltip contentStyle={LIGHT_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="sessions" name="Lượt chơi đạt tới" stroke="#0ea5e9" strokeWidth={2.5} fill="#38bdf8" fillOpacity={0.25} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-6 studio-card p-4">
            <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-violet-500" /> Độ khó AI chấm vs. Tỷ lệ thua thực tế (R² ={' '}
              {summary?.ai_actual_r2})
            </h3>
            <div className="h-60 studio-well p-2">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2D8C8" />
                  <XAxis type="number" dataKey="aiDiff" name="Độ khó AI" stroke="#475569" fontSize={10} domain={[0, 100]} />
                  <YAxis type="number" dataKey="failPct" name="Tỷ lệ thua %" unit="%" stroke="#475569" fontSize={10} domain={[0, 100]} />
                  <ZAxis dataKey="boosterPct" range={[55, 220]} name="Booster %" />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={LIGHT_TOOLTIP} />
                  <Scatter
                    name="Các màn Campaign"
                    data={overview.ai_vs_actual.map((d: any) => ({
                      aiDiff: d.ai_difficulty_score,
                      failPct: Math.round(d.actual_fail_rate * 100),
                      boosterPct: Math.round(d.booster_rate * 100),
                      level: d.name,
                    }))}
                    fill="#8b5cf6"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-12 studio-card p-4">
            <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Tỷ lệ thắng vs. Tỷ lệ dùng Booster +1 Ống theo từng màn
            </h3>
            <div className="h-56 studio-well p-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={overview.level_funnel.map((d: any) => ({
                    lvl: `L${d.level_id}`,
                    winPct: Math.round(d.win_rate * 100),
                    boosterPct: Math.round(d.booster_rate * 100),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2D8C8" />
                  <XAxis dataKey="lvl" stroke="#475569" fontSize={10} />
                  <YAxis stroke="#475569" fontSize={10} unit="%" />
                  <Tooltip contentStyle={LIGHT_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="winPct" name="Tỷ lệ thắng %" fill="#10b981" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="boosterPct" name="Dùng +1 Ống %" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="studio-card p-6 text-center text-xs font-semibold text-slate-500">
          Chưa có phiên chơi nào cho bộ lọc <strong>{source}</strong>. Hãy chơi 1 ván ở Tab 1 để xem dữ liệu thật!
        </div>
      )}

      {/* ML Models Workbench */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* ML Model 1 */}
        <section className="lg:col-span-6 studio-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Brain className="h-4 w-4 text-sky-500" /> ML Model 1: Dự báo độ khó & Booster
              </h3>
              {modelInfo?.level_predictor && (
                <p className="text-[11px] font-semibold text-slate-500">
                  Huấn luyện trên {modelInfo.level_predictor.corpus_size} màn đa dạng · Holdout R²:{' '}
                  <strong className="text-emerald-600">{modelInfo.level_predictor.fail_rate_r2}</strong> · MAE:{' '}
                  {modelInfo.level_predictor.fail_rate_mae}
                </p>
              )}
            </div>
            <select
              value={predLevelId}
              onChange={(e) => {
                const id = Number(e.target.value);
                setPredLevelId(id);
                void runLevelPrediction(id);
              }}
              className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-2.5 py-1.5 text-xs font-bold text-slate-800 max-w-[200px]"
            >
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          {lvlPred && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="studio-well p-3">
                  <p className="text-[10px] font-bold text-slate-500">DỰ BÁO THUA</p>
                  <p className="mt-1 font-display text-xl font-bold text-rose-600">
                    {(lvlPred.expected_fail_rate * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="studio-well p-3">
                  <p className="text-[10px] font-bold text-slate-500">DỰ BÁO +1 ỐNG</p>
                  <p className="mt-1 font-display text-xl font-bold text-amber-600">
                    {(lvlPred.expected_extra_tube_rate * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="studio-well p-3">
                  <p className="text-[10px] font-bold text-slate-500">MỨC RỦI RO</p>
                  <p className="mt-1 font-display text-sm font-bold uppercase text-sky-700">
                    {String(lvlPred.risk_tier).replace('_', ' ')}
                  </p>
                </div>
              </div>

              <div className="h-44 studio-well p-2.5">
                <p className="mb-1 text-[10px] font-extrabold uppercase text-slate-500">
                  Mức ảnh hưởng đặc trưng (Permutation Importance) {busyLvlPred ? '...' : ''}
                </p>
                <ResponsiveContainer width="100%" height="88%">
                  <BarChart
                    layout="vertical"
                    data={lvlPred.feature_importances.slice(0, 6).map((f: any) => ({
                      feature: f.feature.replace(/_/g, ' '),
                      imp: Number((f.importance * 100).toFixed(1)),
                    }))}
                  >
                    <XAxis type="number" stroke="#475569" fontSize={10} />
                    <YAxis type="category" dataKey="feature" stroke="#334155" fontSize={10} width={115} />
                    <Tooltip contentStyle={LIGHT_TOOLTIP} />
                    <Bar dataKey="imp" name="Độ quan trọng" fill="#0ea5e9" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </section>

        {/* ML Model 2 */}
        <section className="lg:col-span-6 studio-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-500" /> ML Model 2: Dự đoán người chơi bỏ game (Churn)
              </h3>
              {modelInfo?.churn_predictor && (
                <p className="text-[11px] font-semibold text-slate-500">
                  RandomForestClassifier ({modelInfo.churn_predictor.corpus_size} hồ sơ) · ROC-AUC:{' '}
                  <strong className="text-emerald-600">{modelInfo.churn_predictor.roc_auc}</strong> · F1:{' '}
                  {modelInfo.churn_predictor.f1_score}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(ARCHETYPES).map(([key, arch]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    const { label: _, ...nums } = arch;
                    setProfile(nums);
                  }}
                  className="tactile-btn rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-2.5 py-1 text-[10px] font-extrabold text-slate-700 hover:border-sky-400 cursor-pointer"
                >
                  {arch.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs font-bold text-slate-700">
            <label className="flex flex-col gap-1">
              Chuỗi thua liên tiếp: <strong className="text-rose-600">{profile.recent_loss_streak}</strong>
              <input
                type="range"
                min={0}
                max={9}
                step={1}
                value={profile.recent_loss_streak}
                onChange={(e) => setProfile({ ...profile, recent_loss_streak: Number(e.target.value) })}
                className="accent-rose-500"
              />
            </label>
            <label className="flex flex-col gap-1">
              Tỷ lệ thắng gần đây: <strong className="text-emerald-600">{Math.round(profile.recent_win_rate * 100)}%</strong>
              <input
                type="range"
                min={0.05}
                max={0.98}
                step={0.05}
                value={profile.recent_win_rate}
                onChange={(e) => setProfile({ ...profile, recent_win_rate: Number(e.target.value) })}
                className="accent-emerald-500"
              />
            </label>
            <label className="flex flex-col gap-1">
              Tỷ lệ bị kẹt: <strong className="text-amber-600">{Math.round(profile.deadlock_rate * 100)}%</strong>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={profile.deadlock_rate}
                onChange={(e) => setProfile({ ...profile, deadlock_rate: Number(e.target.value) })}
                className="accent-amber-500"
              />
            </label>
            <label className="flex flex-col gap-1">
              Số lần chơi lại / màn: <strong className="text-sky-600">{profile.restart_per_level}</strong>
              <input
                type="range"
                min={0}
                max={6}
                step={0.2}
                value={profile.restart_per_level}
                onChange={(e) => setProfile({ ...profile, restart_per_level: Number(e.target.value) })}
                className="accent-sky-500"
              />
            </label>
            <label className="flex flex-col gap-1">
              Tỷ lệ dùng +1 Ống: <strong className="text-violet-600">{Math.round(profile.extra_tube_used_rate * 100)}%</strong>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={profile.extra_tube_used_rate}
                onChange={(e) => setProfile({ ...profile, extra_tube_used_rate: Number(e.target.value) })}
                className="accent-violet-500"
              />
            </label>
            <label className="flex flex-col gap-1">
              Màn cao nhất đã tới: <strong className="text-sky-600">L{profile.highest_level_reached}</strong>
              <input
                type="range"
                min={1}
                max={30}
                step={1}
                value={profile.highest_level_reached}
                onChange={(e) => setProfile({ ...profile, highest_level_reached: Number(e.target.value) })}
                className="accent-sky-500"
              />
            </label>
          </div>

          {churnPred && (
            <div
              className={`rounded-2xl border-2 p-4 text-xs space-y-2 ${
                churnPred.risk_level === 'high'
                  ? 'border-rose-300 bg-rose-50'
                  : churnPred.risk_level === 'medium'
                    ? 'border-amber-300 bg-amber-50'
                    : 'border-emerald-300 bg-emerald-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4" /> Nguy cơ bỏ game 7 ngày:{' '}
                  <span className="uppercase">{churnPred.risk_level}</span>
                </span>
                <span className="font-display text-2xl font-bold text-slate-900">
                  {(churnPred.churn_probability * 100).toFixed(1)}%
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-white border border-slate-200">
                <div
                  style={{ width: `${Math.round(churnPred.churn_probability * 100)}%` }}
                  className={`h-full transition-all duration-300 rounded-full ${
                    churnPred.risk_level === 'high'
                      ? 'bg-rose-500'
                      : churnPred.risk_level === 'medium'
                        ? 'bg-amber-400'
                        : 'bg-emerald-500'
                  }`}
                />
              </div>
              <p className="font-semibold text-slate-700">
                <strong>Đề xuất giữ chân:</strong> {churnPred.recommended_action}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

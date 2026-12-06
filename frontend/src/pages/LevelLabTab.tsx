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

  const [levelName, setLevelName] = useState('Màn chơi tự thiết kế');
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
  const isDarkStage =
    0.299 * (activeTheme.background_rgb_top?.[0] ?? 240) +
      0.587 * (activeTheme.background_rgb_top?.[1] ?? 240) +
      0.114 * (activeTheme.background_rgb_top?.[2] ?? 240) <
    130;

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
      notify(
        'ok',
        `Đã sinh màn ${genColors} màu chắc chắn giải được (Độ khó ${res.ai_difficulty_score}/100, Tối ưu ${res.optimal_moves} bước).`,
      );
    } catch (e: any) {
      notify('err', e.message || 'Không thể sinh màn chơi');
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
      notify('ok', res.solvable ? `Giải được tối ưu trong ${res.optimal_moves} bước!` : 'Bàn chơi này VÔ NGHIỆM.');
    } catch (e: any) {
      notify('err', e.message || 'Cấu trúc màn chưa hợp lệ');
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
        `Đã cân bằng tự động: Độ khó ${res.before.difficulty_score} → ${res.after.difficulty_score} (Mục tiêu ${balanceTarget}).`,
      );
    } catch (e: any) {
      notify('err', e.message || 'Cân bằng thất bại');
    } finally {
      setBusy(null);
    }
  };

  const applyBalanced = () => {
    if (!balanceResult) return;
    setTubes(balanceResult.balanced_tubes);
    setMysteryCounts(balanceResult.mystery_counts);
    setAnalysis(null);
    notify('ok', 'Đã áp dụng bàn chơi sau cân bằng vào trình chỉnh sửa!');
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
      notify('ok', `Đã lưu "${saved.name}" vào thư viện riêng của bạn!`);
    } catch (e: any) {
      notify('err', e.message || 'Lưu thất bại');
    } finally {
      setBusy(null);
    }
  };

  const handlePlayNow = () => {
    playCustomLevel({
      id: 0,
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
      if (!Array.isArray(parsed.tubes)) throw new Error('JSON cần có trường "tubes".');
      setTubes(parsed.tubes);
      setMysteryCounts(
        Array.isArray(parsed.mystery_counts) && parsed.mystery_counts.length === parsed.tubes.length
          ? parsed.mystery_counts
          : parsed.tubes.map(() => 0),
      );
      if (parsed.name) setLevelName(String(parsed.name));
      setJsonModalOpen(false);
      notify('ok', 'Đã nhập màn chơi từ JSON.');
    } catch (e: any) {
      notify('err', e.message || 'JSON không hợp lệ');
    }
  };

  const colorCounts: Record<number, number> = {};
  tubes.forEach((t) => t.forEach((c) => { colorCounts[c] = (colorCounts[c] || 0) + 1; }));

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Visual Editor Canvas */}
      <section className="lg:col-span-7 flex flex-col gap-4">
        <div className="studio-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#F1E9DD] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
                <FlaskConical className="h-5 w-5" />
              </div>
              <input
                value={levelName}
                onChange={(e) => setLevelName(e.target.value)}
                className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3 py-1.5 text-sm font-bold text-slate-900 focus:border-emerald-400 focus:outline-none"
                placeholder="Tên màn chơi"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openExportJson}
                className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> JSON
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={busy !== null}
                className="tactile-btn flex items-center gap-1 rounded-xl bg-emerald-500 shadow-[0_3px_0_#059669] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-400 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" /> Lưu màn
              </button>
              <button
                type="button"
                onClick={handlePlayNow}
                className="tactile-btn flex items-center gap-1 rounded-xl bg-sky-500 shadow-[0_3px_0_#0284c7] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-sky-400 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Chơi thử ngay
              </button>
            </div>
          </div>

          {/* Color Palette Swatch Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500">Chọn màu rót:</span>
              {activeTheme.palette.map((hex, cIdx) => {
                const cnt = colorCounts[cIdx] || 0;
                const bad = cnt > 0 && cnt % 4 !== 0;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setSelectedColor(cIdx)}
                    style={{ backgroundColor: hex }}
                    className={`relative h-8 w-8 rounded-xl border-2 transition-transform cursor-pointer shadow-sm ${
                      selectedColor === cIdx ? 'scale-115 border-slate-900 ring-2 ring-sky-400' : 'border-white'
                    }`}
                    title={`${activeTheme.liquid_names[cIdx]} (${cnt} lớp)`}
                  >
                    {cnt > 0 && (
                      <span
                        className={`absolute -right-1.5 -top-1.5 rounded-full px-1.5 text-[10px] font-extrabold shadow ${
                          bad ? 'bg-rose-500 text-white' : 'bg-white text-emerald-700 border border-emerald-300'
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
                className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm ống
              </button>
              <button
                type="button"
                onClick={removeLastTube}
                disabled={tubes.length <= 4}
                className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-500" /> Bớt ống
              </button>
            </div>
          </div>

          <p className="mt-2.5 text-xs font-medium text-slate-500">
            Bấm trực tiếp vào ống để đổ thêm lớp màu đang chọn (mỗi màu cần đủ bội số của 4 lớp). Dùng nút <strong>Pop</strong> hoặc <strong>?</strong> bên dưới để bớt lớp / bật lớp ẩn.
          </p>

          {/* Editable Tubes Grid */}
          <div
            style={{ background: activeTheme.background_css }}
            className="mt-4 flex flex-wrap items-end justify-center gap-x-5 gap-y-6 rounded-3xl border-2 border-[#E6DBCC] p-6 min-h-[260px]"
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
                    isDarkStage={isDarkStage}
                    compact
                    onClick={() => pushColorToTube(idx)}
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => popTube(idx)}
                      className="rounded-lg bg-white/95 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100 shadow-sm cursor-pointer"
                    >
                      Pop
                    </button>
                    <button
                      type="button"
                      onClick={() => cycleMystery(idx)}
                      className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold shadow-sm cursor-pointer ${
                        mc > 0
                          ? 'border-violet-400 bg-violet-500 text-white'
                          : 'border-slate-200 bg-white/95 text-slate-500'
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
              className={`mt-4 rounded-2xl border-2 px-4 py-2.5 text-xs font-bold ${
                message.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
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
        <div className="studio-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-600">
              <Wand2 className="h-4 w-4" />
            </div>
            <h3 className="font-display text-base font-bold text-slate-900">Sinh màn chơi tự động</h3>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs font-bold text-slate-700">
            <label className="flex flex-col gap-1">
              Số màu ({genColors})
              <input
                type="range"
                min={3}
                max={9}
                value={genColors}
                onChange={(e) => setGenColors(Number(e.target.value))}
                className="accent-sky-500"
              />
            </label>
            <label className="flex flex-col gap-1">
              Ống trống ({genEmpty})
              <input
                type="range"
                min={2}
                max={3}
                value={genEmpty}
                onChange={(e) => setGenEmpty(Number(e.target.value))}
                className="accent-sky-500"
              />
            </label>
            <label className="flex flex-col gap-1">
              Độ khó mục tiêu
              <select
                value={genTier}
                onChange={(e) => setGenTier(e.target.value as any)}
                className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-2.5 py-1.5 text-slate-800"
              >
                <option value="easy">Dễ (15–35)</option>
                <option value="medium">Vừa (36–58)</option>
                <option value="hard">Khó (59–78)</option>
                <option value="expert">Cực khó (75–95)</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-4 text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={genMystery}
                onChange={(e) => setGenMystery(e.target.checked)}
                className="h-4 w-4 accent-violet-500"
              />
              Bật lớp ẩn (?)
            </label>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={busy !== null}
            className="tactile-btn w-full rounded-xl bg-sky-500 shadow-[0_3px_0_#0284c7] py-2.5 text-xs font-extrabold text-white hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
          >
            {busy === 'generate' ? 'Đang sinh & kiểm chứng A*...' : 'Sinh màn chơi giải được 100%'}
          </button>
        </div>

        {/* Instant Solvability & ML Predictor */}
        <div className="studio-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" /> Chấm độ khó AI & ML
            </h3>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={busy !== null}
              className="tactile-btn rounded-xl bg-amber-400 shadow-[0_3px_0_#d97706] px-3.5 py-1.5 text-xs font-extrabold text-slate-900 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {busy === 'analyze' ? 'Đang chấm...' : 'Phân tích ngay'}
            </button>
          </div>

          {analysis ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="studio-well p-2.5">
                  <div className="flex justify-center">
                    {analysis.solvable ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-500" />
                    )}
                  </div>
                  <p className="mt-1 text-xs font-extrabold text-slate-900">
                    {analysis.solvable ? 'Giải được' : 'Vô nghiệm'}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-500">{analysis.solver_ms}ms A*</p>
                </div>
                <div className="studio-well p-2.5">
                  <p className="font-display text-xl font-bold text-sky-600">{analysis.optimal_moves}</p>
                  <p className="text-[10px] font-bold text-slate-500">Bước tối ưu</p>
                </div>
                <div className="studio-well p-2.5">
                  <p className="font-display text-xl font-bold text-amber-600">{analysis.difficulty_score}</p>
                  <p className="text-[10px] font-bold text-slate-500">Độ khó AI /100</p>
                </div>
              </div>

              {analysis.ml_prediction && (
                <div className="rounded-2xl border-2 border-violet-200 bg-violet-50 p-3.5 text-xs space-y-1.5">
                  <p className="font-display font-bold text-violet-900">Dự báo người chơi trước phát hành (ML)</p>
                  <div className="flex justify-between text-slate-700 font-semibold">
                    <span>Tỷ lệ thua dự kiến:</span>
                    <strong className="text-rose-600">
                      {(analysis.ml_prediction.expected_fail_rate * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-700 font-semibold">
                    <span>Tỷ lệ dùng Booster +1 Ống:</span>
                    <strong className="text-amber-700">
                      {(analysis.ml_prediction.expected_extra_tube_rate * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-700 font-semibold">
                    <span>Entropy màu / Độ chôn sâu:</span>
                    <strong>
                      {analysis.structural_features.color_entropy} / {analysis.structural_features.buried_depth_mean}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs font-medium text-slate-500 leading-relaxed">
              Bấm <strong>Phân tích ngay</strong> để kiểm tra 100% tính giải được bằng Canonical A*, chạy bot giả lập người chơi và dự báo tỷ lệ thua bằng mô hình RandomForest ML.
            </p>
          )}
        </div>

        {/* Auto-Balancer */}
        <div className="studio-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <Sliders className="h-4 w-4" />
            </div>
            <h3 className="font-display text-base font-bold text-slate-900">AI Cân bằng độ khó tự động</h3>
          </div>
          <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
            Điểm độ khó mong muốn: <strong className="text-emerald-600">{balanceTarget} / 100</strong>
            <input
              type="range"
              min={15}
              max={90}
              value={balanceTarget}
              onChange={(e) => setBalanceTarget(Number(e.target.value))}
              className="accent-emerald-500"
            />
          </label>
          <button
            type="button"
            onClick={handleBalance}
            disabled={busy !== null}
            className="tactile-btn w-full rounded-xl bg-emerald-500 shadow-[0_3px_0_#059669] py-2.5 text-xs font-extrabold text-white hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            {busy === 'balance' ? 'Đang tối ưu hoán đổi màu...' : 'Cân bằng tự động về mục tiêu'}
          </button>

          {balanceResult && (
            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-2.5">
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] font-bold text-slate-400">TRƯỚC</p>
                  <p className="font-display text-base font-bold text-slate-700">
                    Độ khó {balanceResult.before.difficulty_score}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-500">
                    Casual Win {(balanceResult.before.casual_win_rate * 100).toFixed(0)}%
                  </p>
                </div>
                <div className="rounded-xl bg-white border-2 border-emerald-300 p-2.5">
                  <p className="text-[10px] font-bold text-emerald-600">SAU CÂN BẰNG</p>
                  <p className="font-display text-base font-bold text-emerald-700">
                    Độ khó {balanceResult.after.difficulty_score}
                  </p>
                  <p className="text-[10px] font-semibold text-emerald-700">
                    Casual Win {(balanceResult.after.casual_win_rate * 100).toFixed(0)}%
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={applyBalanced}
                className="tactile-btn w-full rounded-xl bg-emerald-600 py-2 font-extrabold text-white hover:bg-emerald-500 cursor-pointer"
              >
                Áp dụng bàn chơi sau cân bằng
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* JSON Import/Export Modal */}
      {jsonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border-2 border-[#EAE1D5] bg-white p-5 space-y-3 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Upload className="h-4 w-4 text-sky-500" /> Nhập / Xuất JSON màn chơi
            </h3>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={10}
              className="w-full rounded-2xl border-2 border-[#E6DBCC] bg-[#FFFDF9] p-3 font-mono text-xs text-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJsonModalOpen(false)}
                className="tactile-btn rounded-xl border-2 border-slate-200 px-3.5 py-1.5 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={importJson}
                className="tactile-btn rounded-xl bg-sky-500 shadow-[0_3px_0_#0284c7] px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
              >
                Nạp vào Editor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

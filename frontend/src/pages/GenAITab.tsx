import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  Film,
  KeyRound,
  Palette,
  Send,
  Settings2,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { api, ThemeDTO } from '../api/client';
import { TubeView } from '../components/TubeView';
import { DEFAULT_THEME, useStudio } from '../context/StudioContext';

export const GenAITab: React.FC = () => {
  const { levels, activeTheme, setActiveTheme, setActiveTab } = useStudio();

  const [presets, setPresets] = useState<ThemeDTO[]>([DEFAULT_THEME]);
  const [prompt, setPrompt] = useState('Matcha Boba Cafe');
  const [provider, setProvider] = useState<'offline' | 'gemini' | 'groq'>('offline');
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem('ws_llm_api_key') || '');
  const [comfyUrl, setComfyUrl] = useState(
    () => sessionStorage.getItem('ws_comfy_url') || 'http://127.0.0.1:8188',
  );
  const [showApiPanel, setShowApiPanel] = useState(false);

  const [draftTheme, setDraftTheme] = useState<ThemeDTO>(activeTheme);
  const [includeRmbg, setIncludeRmbg] = useState(false);
  const [comfyStatus, setComfyStatus] = useState<string>('');
  const [busyTheme, setBusyTheme] = useState(false);
  const [appliedToast, setAppliedToast] = useState(false);

  // Video Ad Generator state
  const [adLevelId, setAdLevelId] = useState<number>(6);
  const [adStyle, setAdStyle] = useState<'fail_ad' | 'pro_showcase'>('fail_ad');
  const [hookText, setHookText] = useState(activeTheme.ad_hook);
  const [busyVideo, setBusyVideo] = useState(false);
  const [videoResult, setVideoResult] = useState<any>(null);
  const [videoError, setVideoError] = useState<string>('');

  useEffect(() => {
    api
      .themePresets()
      .then((list) => setPresets([DEFAULT_THEME, ...list]))
      .catch(() => setPresets([DEFAULT_THEME]));
  }, []);

  const draftIsDark =
    0.299 * (draftTheme.background_rgb_top?.[0] ?? 240) +
      0.587 * (draftTheme.background_rgb_top?.[1] ?? 240) +
      0.114 * (draftTheme.background_rgb_top?.[2] ?? 240) <
    130;

  const persistSessionSettings = (key: string, url: string) => {
    setApiKey(key);
    setComfyUrl(url);
    try {
      sessionStorage.setItem('ws_llm_api_key', key);
      sessionStorage.setItem('ws_comfy_url', url);
    } catch {
      // ignore
    }
  };

  const handleGenerateTheme = async (customPrompt?: string) => {
    const p = customPrompt ?? prompt;
    setBusyTheme(true);
    try {
      const theme = await api.generateTheme({
        prompt: p,
        provider,
        api_key: provider === 'offline' ? null : apiKey,
      });
      setDraftTheme(theme);
      setHookText(theme.ad_hook);
    } finally {
      setBusyTheme(false);
    }
  };

  const applyToGame = () => {
    setActiveTheme(draftTheme);
    setAppliedToast(true);
    setTimeout(() => setAppliedToast(false), 2200);
  };

  const downloadComfyJson = async (kind: 'ui' | 'api') => {
    const res = await api.comfyuiWorkflow({
      sdxl_prompt: draftTheme.sdxl_prompt,
      negative_prompt: draftTheme.sdxl_negative_prompt,
      include_rmbg: includeRmbg,
    });
    const payload = kind === 'ui' ? res.ui_workflow : res.api_prompt;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      kind === 'ui' ? 'watersort_comfyui_ui_workflow.json' : 'watersort_comfyui_api_prompt.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const dispatchToLocalComfy = async () => {
    setComfyStatus('Đang gửi trực tiếp từ trình duyệt tới ComfyUI local...');
    try {
      const { api_prompt } = await api.comfyuiWorkflow({
        sdxl_prompt: draftTheme.sdxl_prompt,
        negative_prompt: draftTheme.sdxl_negative_prompt,
        include_rmbg: includeRmbg,
        seed: Math.floor(Math.random() * 100000),
      });
      const resp = await fetch(`${comfyUrl.replace(/\/$/, '')}/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: api_prompt }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      setComfyStatus(`Đã đưa vào hàng đợi ComfyUI! prompt_id = ${data.prompt_id || 'OK'}`);
    } catch (err: any) {
      setComfyStatus(
        `Không kết nối được ${comfyUrl} (${err?.message || 'CORS/chưa bật ComfyUI'}). Chạy ComfyUI với cờ: python main.py --enable-cors-header`,
      );
    }
  };

  const handleRenderVideo = async () => {
    const lvl = levels.find((l) => l.id === adLevelId) || levels[0];
    if (!lvl) return;
    setBusyVideo(true);
    setVideoError('');
    try {
      const res = await api.renderVideoAd({
        tubes: lvl.tubes,
        mystery_counts: lvl.mystery_counts,
        theme: draftTheme,
        style: adStyle,
        hook_text: hookText,
      });
      setVideoResult(res);
    } catch (e: any) {
      setVideoError(e?.message || 'Xuất video thất bại');
    } finally {
      setBusyVideo(false);
    }
  };

  const downloadScriptJson = () => {
    if (!videoResult) return;
    const blob = new Blob([JSON.stringify(videoResult, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `watersort_ad_script_${adStyle}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Section 1: Theme Reskin & Art Direction Pipeline */}
      <section className="studio-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Palette className="h-5 w-5 text-rose-500" /> GenAI Đổi chủ đề Asset & ComfyUI Pipeline
            </h2>
            <p className="text-xs font-medium text-slate-500">
              Tạo bảng màu, tên chất lỏng, prompt SDXL & áp skin trực tiếp lên game — chạy ngay không cần key hoặc cắm Gemini/Groq API.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowApiPanel((v) => !v)}
            className="tactile-btn flex items-center gap-1.5 rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Settings2 className="h-4 w-4 text-sky-500" /> Cài đặt API / ComfyUI
          </button>
        </div>

        {showApiPanel && (
          <div className="grid grid-cols-1 gap-3 studio-well p-4 md:grid-cols-3 text-xs font-bold text-slate-700">
            <label className="flex flex-col gap-1">
              Nguồn LLM
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as any)}
                className="rounded-xl border-2 border-[#E6DBCC] bg-white px-2.5 py-2 text-slate-800"
              >
                <option value="offline">Chế độ Offline miễn phí (không cần key)</option>
                <option value="gemini">Google Gemini (gemini-2.0-flash)</option>
                <option value="groq">Groq (llama-3.3-70b-versatile)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="flex items-center gap-1">
                <KeyRound className="h-3.5 w-3.5 text-amber-500" /> API Key (chỉ lưu tạm trên trình duyệt)
              </span>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => persistSessionSettings(e.target.value, comfyUrl)}
                placeholder="Để trống nếu dùng chế độ Offline"
                className="rounded-xl border-2 border-[#E6DBCC] bg-white px-2.5 py-2 text-slate-800"
              />
            </label>
            <label className="flex flex-col gap-1">
              Địa chỉ ComfyUI Local
              <input
                value={comfyUrl}
                onChange={(e) => persistSessionSettings(apiKey, e.target.value)}
                placeholder="http://127.0.0.1:8188"
                className="rounded-xl border-2 border-[#E6DBCC] bg-white px-2.5 py-2 text-slate-800"
              />
            </label>
          </div>
        )}

        {/* Prompt Bar + Quick Presets */}
        <div className="flex flex-wrap gap-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Nhập chủ đề bất kỳ (vd: Quán Trà Sữa Matcha, Vườn Hoa Anh Đào, Đại Dương Xanh)..."
            className="flex-1 min-w-[240px] rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-rose-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleGenerateTheme()}
            disabled={busyTheme}
            className="tactile-btn flex items-center gap-1.5 rounded-xl bg-rose-500 shadow-[0_3px_0_#be123c] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" /> {busyTheme ? 'Đang tạo...' : 'Tạo chủ đề mới'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-500 mr-1">Mẫu có sẵn:</span>
          {presets.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => {
                setPrompt(p.name);
                setDraftTheme(p);
                setHookText(p.ad_hook);
              }}
              className={`tactile-btn rounded-full border-2 px-3 py-1 text-xs font-bold cursor-pointer ${
                draftTheme.name === p.name
                  ? 'border-rose-400 bg-rose-50 text-rose-700'
                  : 'border-[#EAE1D5] bg-white text-slate-600 hover:border-rose-300'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {draftTheme.used_fallback && draftTheme.fallback_reason && (
          <div className="rounded-xl border-2 border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800">
            {draftTheme.fallback_reason}
          </div>
        )}

        {/* Live Theme Preview Card */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div
            style={{ background: draftTheme.background_css }}
            className="lg:col-span-5 rounded-3xl border-2 border-[#E6DBCC] p-5 flex flex-col items-center justify-between gap-4 shadow-inner"
          >
            <div className="text-center">
              <span
                className={`rounded-full px-3 py-0.5 text-[10px] font-extrabold uppercase ${
                  draftIsDark ? 'bg-white/20 text-white' : 'bg-white/90 text-slate-700 shadow-sm'
                }`}
              >
                Kiểu ống: {draftTheme.tube_style}
              </span>
              <h3
                className={`mt-1.5 font-display text-xl font-bold ${
                  draftIsDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {draftTheme.name}
              </h3>
            </div>
            <div className="flex items-end justify-center gap-4">
              <TubeView index={0} visibleCells={[0, 1, 2, 3]} capacity={4} theme={draftTheme} isDarkStage={draftIsDark} compact label="Trộn" />
              <TubeView index={1} visibleCells={[4, 4, 4, 4]} capacity={4} theme={draftTheme} isDarkStage={draftIsDark} compact isComplete label="Xong" />
              <TubeView index={2} visibleCells={[-1, 5, 6]} capacity={4} theme={draftTheme} isDarkStage={draftIsDark} compact label="Lớp ẩn" />
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={applyToGame}
                className="tactile-btn flex items-center gap-1.5 rounded-xl bg-emerald-500 shadow-[0_3px_0_#059669] px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-400 cursor-pointer"
              >
                {appliedToast ? <Check className="h-4 w-4" /> : <Palette className="h-4 w-4" />}
                {appliedToast ? 'Đã áp dụng!' : 'Áp vào Game'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTheme(draftTheme);
                  setActiveTab('play');
                }}
                className="tactile-btn rounded-xl border-2 border-white bg-white/90 px-3.5 py-2 text-xs font-extrabold text-slate-800 shadow-sm hover:bg-white cursor-pointer"
              >
                Chơi với chủ đề này →
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3 studio-well p-4 text-xs">
            <p className="text-slate-700 font-medium">
              <strong className="text-slate-900">Định hướng Art Direction:</strong> {draftTheme.art_direction}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {draftTheme.palette.map((hex, i) => (
                <div key={i} className="flex items-center gap-1.5 rounded-xl border border-[#E6DBCC] bg-white p-1.5 shadow-xs">
                  <span style={{ backgroundColor: hex }} className="h-5 w-5 shrink-0 rounded-md shadow-inner" />
                  <span className="truncate text-[10px] font-bold text-slate-700">{draftTheme.liquid_names[i]}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="font-extrabold text-sky-700 mb-1">SDXL / ComfyUI Prompt</p>
              <p className="rounded-xl border border-[#E6DBCC] bg-white p-2.5 font-mono text-[11px] text-slate-700">
                {draftTheme.sdxl_prompt}
              </p>
            </div>

            {/* ComfyUI Dual-Format Export & Local Bridge */}
            <div className="border-t border-[#E6DBCC] pt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Workflow className="h-4 w-4 text-emerald-600" /> Xuất Workflow ComfyUI
                </span>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeRmbg}
                    onChange={(e) => setIncludeRmbg(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  Thêm node tách nền RemBG
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadComfyJson('ui')}
                  className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-sky-500" /> Tải UI Workflow (.json)
                </button>
                <button
                  type="button"
                  onClick={() => downloadComfyJson('api')}
                  className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-violet-500" /> Tải API Prompt (.json)
                </button>
                <button
                  type="button"
                  onClick={dispatchToLocalComfy}
                  className="tactile-btn flex items-center gap-1 rounded-xl bg-emerald-500 shadow-[0_3px_0_#059669] px-3 py-1.5 font-extrabold text-white hover:bg-emerald-400 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" /> Gửi tới ComfyUI Local
                </button>
              </div>
              {comfyStatus && <p className="text-[11px] font-bold text-amber-800">{comfyStatus}</p>}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Automated 9:16 Video Ad Generator */}
      <section className="studio-card p-5 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Film className="h-5 w-5 text-amber-500" /> Tự động render Video Quảng cáo 9:16 (Python + PyAV)
          </h2>
          <p className="text-xs font-medium text-slate-500">
            AI tự viết kịch bản <strong>"Fail Ad"</strong> (cố tình đi vào ngõ cụt gây ức chế) hoặc <strong>"Pro Showcase"</strong> và xuất file <strong>MP4 / GIF</strong> dọc 540×960 cho TikTok/Reels.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-3 text-xs font-bold text-slate-700">
            <label className="flex flex-col gap-1">
              Chọn màn chơi làm quảng cáo
              <select
                value={adLevelId}
                onChange={(e) => setAdLevelId(Number(e.target.value))}
                className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3 py-2 text-slate-800"
              >
                {levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} (Độ khó {l.ai_difficulty_score})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              Định dạng kịch bản Ad
              <select
                value={adStyle}
                onChange={(e) => setAdStyle(e.target.value as any)}
                className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3 py-2 text-slate-800"
              >
                <option value="fail_ad">Fail Ad — Cố tình rót kẹt ở phút cuối (CTR cao nhất)</option>
                <option value="pro_showcase">Pro Showcase — Giải siêu mượt bằng A*</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              Câu Hook banner đầu video
              <input
                value={hookText}
                onChange={(e) => setHookText(e.target.value)}
                className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3 py-2 text-slate-800"
              />
            </label>

            <button
              type="button"
              onClick={handleRenderVideo}
              disabled={busyVideo}
              className="tactile-btn w-full rounded-xl bg-amber-400 shadow-[0_4px_0_#d97706] py-3 text-xs font-extrabold text-slate-900 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {busyVideo ? 'Đang render Video MP4 + GIF 9:16...' : 'Render Video Ad 9:16 (MP4 + GIF)'}
            </button>

            {videoError && (
              <div className="rounded-xl border-2 border-rose-200 bg-rose-50 p-2.5 text-rose-700">{videoError}</div>
            )}

            {videoResult && (
              <div className="studio-well p-3.5 space-y-2.5">
                <p className="font-extrabold text-emerald-700">
                  Đã render {videoResult.frames_count} khung hình ({videoResult.duration_sec}s @ 9:16) ·{' '}
                  {videoResult.script_moves.length} bước rót
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={api.videoUrl(videoResult.mp4_url)}
                    download={videoResult.mp4_filename}
                    className="tactile-btn flex items-center gap-1 rounded-xl bg-sky-500 shadow-[0_3px_0_#0284c7] px-3.5 py-1.5 font-extrabold text-white hover:bg-sky-400"
                  >
                    <Download className="h-3.5 w-3.5" /> Tải MP4
                  </a>
                  <a
                    href={api.videoUrl(videoResult.gif_url)}
                    download={videoResult.gif_filename}
                    className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Tải GIF
                  </a>
                  <button
                    type="button"
                    onClick={downloadScriptJson}
                    className="tactile-btn flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Kịch bản JSON
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 flex items-center justify-center studio-well p-4 min-h-[380px]">
            {videoResult ? (
              <video
                key={videoResult.mp4_filename}
                src={api.videoUrl(videoResult.mp4_url)}
                controls
                autoPlay
                loop
                muted
                className="max-h-[440px] rounded-2xl border-2 border-white shadow-xl"
              />
            ) : (
              <div className="text-center text-xs font-medium text-slate-500 max-w-xs space-y-2">
                <Film className="mx-auto h-10 w-10 text-amber-400" />
                <p>
                  Bấm <strong>Render Video Ad 9:16</strong> để xem pipeline Python (Pillow + PyAV) dựng video quảng cáo dọc ngay tại đây.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

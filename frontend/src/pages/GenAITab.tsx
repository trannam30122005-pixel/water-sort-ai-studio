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
import { useStudio } from '../context/StudioContext';

export const GenAITab: React.FC = () => {
  const { levels, activeTheme, setActiveTheme, setActiveTab } = useStudio();

  const [presets, setPresets] = useState<ThemeDTO[]>([]);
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
    api.themePresets().then(setPresets).catch(() => {});
  }, []);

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

  // Browser-direct local ComfyUI dispatch (zero SSRF risk on cloud backend!)
  const dispatchToLocalComfy = async () => {
    setComfyStatus('Building API prompt and dispatching directly from browser to local ComfyUI...');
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
      setComfyStatus(`Queued on local ComfyUI! prompt_id = ${data.prompt_id || 'OK'}`);
    } catch (err: any) {
      setComfyStatus(
        `Could not reach ${comfyUrl} (${err?.message || 'network/CORS'}). Start ComfyUI locally with: python main.py --enable-cors-header`,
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
      setVideoError(e?.message || 'Video render failed');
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
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Palette className="h-5 w-5 text-pink-400" /> GenAI Theme Reskin & Art Asset Pipeline
            </h2>
            <p className="text-xs text-slate-400">
              Generate cohesive game color palettes, flavor names, SDXL art prompts & live game skins — works offline or with Gemini/Groq API.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowApiPanel((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Settings2 className="h-4 w-4 text-sky-400" /> API / ComfyUI Settings
          </button>
        </div>

        {/* Collapsible Session-Only API & ComfyUI Settings */}
        {showApiPanel && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-700 bg-slate-950/90 p-4 md:grid-cols-3 text-xs">
            <label className="flex flex-col gap-1 text-slate-300">
              LLM Provider
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as any)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                <option value="offline">Zero-Setup Offline Theme Engine (Free)</option>
                <option value="gemini">Google Gemini (gemini-2.0-flash)</option>
                <option value="groq">Groq (llama-3.3-70b-versatile)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              <span className="flex items-center gap-1">
                <KeyRound className="h-3.5 w-3.5 text-amber-400" /> API Key (browser sessionStorage only)
              </span>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => persistSessionSettings(e.target.value, comfyUrl)}
                placeholder="Optional — leave blank for offline mode"
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-300">
              Local ComfyUI Endpoint (Browser-Direct)
              <input
                value={comfyUrl}
                onChange={(e) => persistSessionSettings(apiKey, e.target.value)}
                placeholder="http://127.0.0.1:8188"
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              />
            </label>
          </div>
        )}

        {/* Prompt Bar + Quick Presets */}
        <div className="flex flex-wrap gap-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe any theme (e.g., Sakura Tea House, Underwater Atlantis, Retro Arcade)..."
            className="flex-1 min-w-[240px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleGenerateTheme()}
            disabled={busyTheme}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-500 to-purple-500 px-4 py-2.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" /> {busyTheme ? 'Generating...' : 'Generate Theme'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 mr-1">Presets:</span>
          {presets.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => {
                setPrompt(p.name);
                setDraftTheme(p);
                setHookText(p.ad_hook);
              }}
              className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 hover:border-pink-400 hover:text-white cursor-pointer"
            >
              {p.name}
            </button>
          ))}
        </div>

        {draftTheme.used_fallback && draftTheme.fallback_reason && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {draftTheme.fallback_reason}
          </div>
        )}

        {/* Live Theme Preview Card */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div
            style={{ background: draftTheme.background_css }}
            className="lg:col-span-5 rounded-2xl border border-slate-700/70 p-5 flex flex-col items-center justify-between gap-4"
          >
            <div className="text-center">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                {draftTheme.tube_style} style
              </span>
              <h3 className="mt-1.5 text-lg font-bold text-white">{draftTheme.name}</h3>
            </div>
            <div className="flex items-end justify-center gap-4">
              <TubeView index={0} visibleCells={[0, 1, 2, 3]} capacity={4} theme={draftTheme} compact label="Mix" />
              <TubeView index={1} visibleCells={[4, 4, 4, 4]} capacity={4} theme={draftTheme} compact isComplete label="Done" />
              <TubeView index={2} visibleCells={[-1, 5, 6]} capacity={4} theme={draftTheme} compact label="Mystery" />
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={applyToGame}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 cursor-pointer"
              >
                {appliedToast ? <Check className="h-4 w-4" /> : <Palette className="h-4 w-4" />}
                {appliedToast ? 'Applied to Game!' : 'Apply Theme to Game'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTheme(draftTheme);
                  setActiveTab('play');
                }}
                className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                Play with Theme →
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-xs">
            <p className="text-slate-300">
              <strong className="text-white">Art Direction:</strong> {draftTheme.art_direction}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {draftTheme.palette.map((hex, i) => (
                <div key={i} className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 p-1.5">
                  <span style={{ backgroundColor: hex }} className="h-5 w-5 shrink-0 rounded-md" />
                  <span className="truncate text-[10px] text-slate-300">{draftTheme.liquid_names[i]}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="font-bold text-sky-300 mb-1">SDXL / ComfyUI Positive Prompt</p>
              <p className="rounded-lg border border-slate-800 bg-slate-900 p-2.5 font-mono text-[11px] text-slate-300">
                {draftTheme.sdxl_prompt}
              </p>
            </div>

            {/* ComfyUI Dual-Format Export & Local Bridge */}
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Workflow className="h-4 w-4 text-emerald-400" /> ComfyUI Studio Integration
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeRmbg}
                    onChange={(e) => setIncludeRmbg(e.target.checked)}
                    className="accent-emerald-400"
                  />
                  Include RemBG Cutout Node
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadComfyJson('ui')}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-sky-400" /> Export UI Workflow (.json)
                </button>
                <button
                  type="button"
                  onClick={() => downloadComfyJson('api')}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-purple-400" /> Export API Prompt (.json)
                </button>
                <button
                  type="button"
                  onClick={dispatchToLocalComfy}
                  className="flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 font-bold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" /> Send to Local ComfyUI
                </button>
              </div>
              {comfyStatus && <p className="text-[11px] text-amber-200">{comfyStatus}</p>}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Automated 9:16 Video Ad Generator (Python Pillow + PyAV) */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Film className="h-5 w-5 text-amber-400" /> Automated 9:16 UA Video Ad Generator (Python + PyAV)
          </h2>
          <p className="text-xs text-slate-400">
            Automatically scripts a viral <strong>"Fail Ad"</strong> (deliberately steering into a dramatic deadlock) or{' '}
            <strong>"Pro Showcase"</strong> and renders real 540×960 vertical H.264 MP4 & GIF creatives for TikTok/Reels/Shorts.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-3 text-xs">
            <label className="flex flex-col gap-1 text-slate-300">
              Source Level
              <select
                value={adLevelId}
                onChange={(e) => setAdLevelId(Number(e.target.value))}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                {levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} (Diff {l.ai_difficulty_score})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-slate-300">
              Creative Ad Format
              <select
                value={adStyle}
                onChange={(e) => setAdStyle(e.target.value as any)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="fail_ad">Fail Ad — AI Deliberately Gets Stuck (High CTR Format)</option>
                <option value="pro_showcase">Pro Showcase — Satisfying Fast A* Solve</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-slate-300">
              Top Banner Hook Copy
              <input
                value={hookText}
                onChange={(e) => setHookText(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </label>

            <button
              type="button"
              onClick={handleRenderVideo}
              disabled={busyVideo}
              className="w-full rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {busyVideo ? 'Rendering 9:16 MP4 + GIF Frames...' : 'Render 9:16 Video Ad (MP4 + GIF)'}
            </button>

            {videoError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-200">{videoError}</div>
            )}

            {videoResult && (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2">
                <p className="font-bold text-emerald-300">
                  Rendered {videoResult.frames_count} frames ({videoResult.duration_sec}s @ 9:16) ·{' '}
                  {videoResult.script_moves.length} scripted pours
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={api.videoUrl(videoResult.mp4_url)}
                    download={videoResult.mp4_filename}
                    className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-sky-400"
                  >
                    <Download className="h-3.5 w-3.5" /> Download MP4
                  </a>
                  <a
                    href={api.videoUrl(videoResult.gif_url)}
                    download={videoResult.gif_filename}
                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" /> Download GIF
                  </a>
                  <button
                    type="button"
                    onClick={downloadScriptJson}
                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Ad Script JSON
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 flex items-center justify-center rounded-2xl border border-slate-800 bg-slate-950/80 p-4 min-h-[380px]">
            {videoResult ? (
              <video
                key={videoResult.mp4_filename}
                src={api.videoUrl(videoResult.mp4_url)}
                controls
                autoPlay
                loop
                muted
                className="max-h-[440px] rounded-2xl border border-slate-700 shadow-2xl"
              />
            ) : (
              <div className="text-center text-xs text-slate-500 max-w-xs space-y-2">
                <Film className="mx-auto h-10 w-10 text-slate-600" />
                <p>
                  Click <strong>Render 9:16 Video Ad</strong> to watch the Python Pillow + PyAV pipeline generate a
                  vertical mobile game ad live right here.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

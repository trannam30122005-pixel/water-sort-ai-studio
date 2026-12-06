import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Lightbulb,
  Play,
  PlusCircle,
  RotateCcw,
  Sparkles,
  Square,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, LevelDTO, ThemeDTO } from '../api/client';
import { TubeView } from '../components/TubeView';
import { useStudio } from '../context/StudioContext';
import { soundEngine } from '../engine/sound';
import {
  addEmptyTube,
  applyMove,
  canPour,
  cloneState,
  isDeadlock,
  isTubeComplete,
  isWon,
  visibleTubes,
  WaterSortState,
} from '../engine/watersort';

interface PourAnimState {
  src: number;
  dst: number;
  colorHex: string;
  phase: 'travel' | 'pour' | 'return';
  dx: number;
  dy: number;
  angle: number;
  streamStart: { x: number; y: number };
  streamEnd: { x: number; y: number };
}

function levelToState(lvl: LevelDTO): WaterSortState {
  return {
    tubes: lvl.tubes.map((t) => [...t]),
    mysteryCounts: lvl.mystery_counts.length === lvl.tubes.length ? [...lvl.mystery_counts] : lvl.tubes.map(() => 0),
    capacity: lvl.capacity || 4,
  };
}

function isThemeDark(theme: ThemeDTO): boolean {
  const [r = 240, g = 240, b = 240] = theme.background_rgb_top || [240, 240, 240];
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum < 130;
}

const CONFETTI_COLORS = ['#FF5E7E', '#38BDF8', '#22C55E', '#F59E0B', '#A855F7', '#F97316'];

export const PlayTab: React.FC = () => {
  const { isAdmin, levels, selectedLevel, setSelectedLevel, activeTheme, playerId, completedIds, markCompleted } =
    useStudio();

  const [board, setBoard] = useState<WaterSortState | null>(null);
  const [history, setHistory] = useState<WaterSortState[]>([]);
  const [selectedTube, setSelectedTube] = useState<number | null>(null);
  const [pourAnim, setPourAnim] = useState<PourAnimState | null>(null);
  const [justCompletedTube, setJustCompletedTube] = useState<number | null>(null);
  const [hintPair, setHintPair] = useState<[number, number] | null>(null);
  const [soundOn, setSoundOn] = useState(true);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const tubeRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const isAnimatingRef = useRef(false);

  // Session telemetry counters
  const [movesCount, setMovesCount] = useState(0);
  const [undoCount, setUndoCount] = useState(0);
  const [restartCount, setRestartCount] = useState(0);
  const [hintCount, setHintCount] = useState(0);
  const [extraTubeUsed, setExtraTubeUsed] = useState(0);
  const [deadlockHit, setDeadlockHit] = useState(false);
  const [sessionLogged, setSessionLogged] = useState(false);
  const startTimeRef = useRef<number>(Date.now());

  // Modals & AI Auto-Play
  const [showAdModal, setShowAdModal] = useState(false);
  const [adCountdown, setAdCountdown] = useState(0);
  const [aiAgent, setAiAgent] = useState<'astar' | 'ppo'>('astar');
  const [aiSpeed, setAiSpeed] = useState<number>(1);
  const [aiPlaying, setAiPlaying] = useState(false);
  const [aiTookOver, setAiTookOver] = useState(false);
  const [aiStatus, setAiStatus] = useState<string>('');
  const aiStopRef = useRef(false);

  const darkStage = isThemeDark(activeTheme);

  const loadLevel = (lvl: LevelDTO, isRestart = false) => {
    aiStopRef.current = true;
    isAnimatingRef.current = false;
    setAiPlaying(false);
    setAiTookOver(false);
    setAiStatus('');
    setPourAnim(null);
    setJustCompletedTube(null);
    setBoard(levelToState(lvl));
    setHistory([]);
    setSelectedTube(null);
    setHintPair(null);
    setMovesCount(0);
    setUndoCount(0);
    setHintCount(0);
    setExtraTubeUsed(0);
    setDeadlockHit(false);
    setSessionLogged(false);
    if (isRestart) {
      setRestartCount((c) => c + 1);
    } else {
      setRestartCount(0);
    }
    startTimeRef.current = Date.now();
  };

  useEffect(() => {
    if (selectedLevel) {
      loadLevel(selectedLevel, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLevel?.id, selectedLevel?.name]);

  const won = board ? isWon(board) : false;
  const deadlocked = board ? isDeadlock(board) : false;

  // Send telemetry silently when winning or hitting deadlock (skip AI-assisted & unsaved draft runs)
  useEffect(() => {
    if (!selectedLevel || !board || sessionLogged) return;
    if (won) {
      soundEngine.playWin();
      if (selectedLevel.id > 0 && !aiTookOver) {
        markCompleted(selectedLevel.id);
      }
      setSessionLogged(true);
      if (selectedLevel.id > 0 && !aiTookOver) {
        void api
          .recordSession({
            player_id: playerId,
            level_id: selectedLevel.id,
            won: true,
            gave_up: false,
            deadlock_hit: deadlockHit,
            moves_count: movesCount,
            optimal_moves: selectedLevel.optimal_moves || movesCount,
            duration_sec: (Date.now() - startTimeRef.current) / 1000,
            undo_count: undoCount,
            restart_count: restartCount,
            hint_count: hintCount,
            extra_tube_used: extraTubeUsed,
          })
          .catch(() => {});
      }
    } else if (deadlocked && !deadlockHit) {
      setDeadlockHit(true);
    }
  }, [
    won,
    deadlocked,
    deadlockHit,
    selectedLevel,
    board,
    sessionLogged,
    aiTookOver,
    playerId,
    movesCount,
    undoCount,
    restartCount,
    hintCount,
    extraTubeUsed,
    markCompleted,
  ]);

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // Physical 3-phase pour choreography: travel to dst -> tilt & stream liquid -> spring back home
  const animateMove = async (
    currentBoard: WaterSortState,
    src: number,
    dst: number,
    speedMultiplier = 1,
    recordHistory = true,
  ): Promise<WaterSortState> => {
    if (!canPour(currentBoard, src, dst)) return currentBoard;
    isAnimatingRef.current = true;
    const prev = cloneState(currentBoard);
    const { next, poured, color } = applyMove(currentBoard, src, dst);
    const colorHex = activeTheme.palette[color % activeTheme.palette.length];

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const srcEl = tubeRefs.current[src];
    const dstEl = tubeRefs.current[dst];
    const stageEl = stageRef.current;

    if (reducedMotion || !srcEl || !dstEl || !stageEl) {
      soundEngine.playPour(poured);
      if (recordHistory) setHistory((h) => [...h, prev]);
      setBoard(next);
      setMovesCount((m) => m + 1);
      setSelectedTube(null);
      setHintPair(null);
      if (isTubeComplete(next, dst)) {
        soundEngine.playTubeComplete();
        setJustCompletedTube(dst);
        setTimeout(() => setJustCompletedTube(null), 800);
      }
      isAnimatingRef.current = false;
      return next;
    }

    const srcRect = srcEl.getBoundingClientRect();
    const dstRect = dstEl.getBoundingClientRect();
    const stageRect = stageEl.getBoundingClientRect();

    // Tilt clockwise (+62deg) when pouring from the left side of dst, counter-clockwise (-62deg) from the right
    const pourSide = srcRect.left <= dstRect.left ? -1 : 1;
    const angle = pourSide === -1 ? 62 : -62;

    const dstMouthX = dstRect.left - stageRect.left + dstRect.width / 2;
    const dstMouthY = dstRect.top - stageRect.top + 8;
    const srcCenterX = srcRect.left - stageRect.left + srcRect.width / 2;
    const srcCenterY = srcRect.top - stageRect.top + srcRect.height / 2;

    // Align rotated spout lip directly above the mouth of dst
    const dx = dstMouthX - srcCenterX + pourSide * (srcRect.height * 0.43);
    const dy = dstMouthY - 14 - (srcCenterY - srcRect.height * 0.23);

    const dstFillRatio = currentBoard.tubes[dst].length / currentBoard.capacity;
    const dstLiquidSurfaceY =
      dstRect.bottom - stageRect.top - 16 - dstFillRatio * (dstRect.height - 34);

    const baseAnim: PourAnimState = {
      src,
      dst,
      colorHex,
      phase: 'travel',
      dx,
      dy,
      angle,
      streamStart: { x: dstMouthX + pourSide * 3, y: dstMouthY - 12 },
      streamEnd: { x: dstMouthX, y: Math.max(dstMouthY + 18, dstLiquidSurfaceY) },
    };

    const tTravel = Math.max(110, Math.round(250 / speedMultiplier));
    const tPourPre = Math.max(80, Math.round(170 / speedMultiplier));
    const tPourPost = Math.max(80, Math.round(170 / speedMultiplier));
    const tReturn = Math.max(100, Math.round(230 / speedMultiplier));

    setSelectedTube(null);
    setHintPair(null);

    // Phase 1: Fly source bottle over to destination rim and tilt
    setPourAnim(baseAnim);
    await sleep(tTravel);

    // Phase 2: Pour glowing liquid stream + play pour SFX + update levels mid-stream
    setPourAnim({ ...baseAnim, phase: 'pour' });
    soundEngine.playPour(poured);
    await sleep(tPourPre);

    if (recordHistory) setHistory((h) => [...h, prev]);
    setBoard(next);
    setMovesCount((m) => m + 1);
    await sleep(tPourPost);

    // Phase 3: Stop stream and glide source bottle back to its resting slot
    setPourAnim({ ...baseAnim, phase: 'return', dx: 0, dy: 0, angle: 0 });
    if (isTubeComplete(next, dst)) {
      soundEngine.playTubeComplete();
      setJustCompletedTube(dst);
      setTimeout(() => setJustCompletedTube(null), 850);
    }
    await sleep(tReturn);

    setPourAnim(null);
    isAnimatingRef.current = false;
    return next;
  };

  const handleTubeClick = (idx: number) => {
    if (!board || won || aiPlaying || isAnimatingRef.current) return;
    if (selectedTube === null) {
      if (board.tubes[idx].length === 0) return;
      soundEngine.playSelect();
      setSelectedTube(idx);
      return;
    }
    if (selectedTube === idx) {
      setSelectedTube(null);
      return;
    }
    if (canPour(board, selectedTube, idx)) {
      void animateMove(board, selectedTube, idx, 1, true);
    } else if (board.tubes[idx].length > 0) {
      soundEngine.playSelect();
      setSelectedTube(idx);
    } else {
      setSelectedTube(null);
    }
  };

  const handleUndo = () => {
    if (!history.length || aiPlaying || isAnimatingRef.current) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBoard(prev);
    setUndoCount((u) => u + 1);
    setSelectedTube(null);
    setHintPair(null);
  };

  const handleRestart = () => {
    if (!selectedLevel) return;
    if (!won && movesCount >= 2 && !sessionLogged && !aiTookOver && selectedLevel.id > 0) {
      void api
        .recordSession({
          player_id: playerId,
          level_id: selectedLevel.id,
          won: false,
          gave_up: true,
          deadlock_hit: deadlockHit,
          moves_count: movesCount,
          optimal_moves: selectedLevel.optimal_moves || 8,
          duration_sec: (Date.now() - startTimeRef.current) / 1000,
          undo_count: undoCount,
          restart_count: restartCount + 1,
          hint_count: hintCount,
          extra_tube_used: extraTubeUsed,
        })
        .catch(() => {});
    }
    loadLevel(selectedLevel, true);
  };

  const handleHint = async () => {
    if (!board || won || aiPlaying || isAnimatingRef.current) return;
    try {
      const res = await api.hint({ tubes: board.tubes, mystery_counts: board.mysteryCounts });
      if (res.move) {
        setHintPair(res.move);
        setHintCount((c) => c + 1);
      } else {
        setAiStatus('Hết nước đi hợp lệ — thử bấm Undo hoặc mở khóa +1 Ống trống nhé!');
      }
    } catch {
      setAiStatus('Chưa kết nối được máy chủ AI để tính gợi ý.');
    }
  };

  const triggerExtraTubeAd = () => {
    if (!board || extraTubeUsed >= 2 || board.tubes.length >= 14 || isAnimatingRef.current) return;
    setShowAdModal(true);
    setAdCountdown(2);
    const interval = setInterval(() => {
      setAdCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 800);
  };

  const claimExtraTube = () => {
    if (!board) return;
    setBoard(addEmptyTube(board));
    setHistory((prev) => prev.map((snap) => addEmptyTube(snap)));
    setExtraTubeUsed((e) => e + 1);
    setShowAdModal(false);
    setAiStatus('Đã mở khóa +1 Ống trống! Tiếp tục chiến thắng nào.');
  };

  const startWatchAI = async () => {
    if (!board || won || aiPlaying || isAnimatingRef.current) return;
    aiStopRef.current = false;
    setAiPlaying(true);
    setAiTookOver(true);
    setAiStatus(`Đang tính đường đi với ${aiAgent === 'astar' ? 'A* Exact Solver' : 'Maskable PPO RL'}...`);
    try {
      const res = await api.solve({
        tubes: board.tubes,
        mystery_counts: board.mysteryCounts,
        agent: aiAgent,
      });
      if (aiStopRef.current) return;
      const moves: [number, number][] = res.moves || [];
      if (!moves.length) {
        setAiStatus(res.won ? 'Bàn chơi đã hoàn thành!' : 'AI không tìm được lời giải từ trạng thái hiện tại.');
        setAiPlaying(false);
        return;
      }
      setAiStatus(
        `${aiAgent === 'astar' ? 'A* Solver' : 'PPO RL'} đang tự rót ${moves.length} bước (${res.elapsed_ms}ms)`,
      );

      let cur = cloneState(board);
      for (let i = 0; i < moves.length; i++) {
        if (aiStopRef.current) break;
        const [s, d] = moves[i];
        if (!canPour(cur, s, d)) break;
        cur = await animateMove(cur, s, d, Math.max(1, aiSpeed * 1.15), false);
      }
    } catch (err: any) {
      setAiStatus(`Lỗi AI: ${err?.message || 'không kết nối được'}`);
    } finally {
      setAiPlaying(false);
    }
  };

  const goNextLevel = () => {
    if (!selectedLevel) return;
    const idx = levels.findIndex((l) => l.id === selectedLevel.id);
    if (idx >= 0 && idx + 1 < levels.length) {
      setSelectedLevel(levels[idx + 1]);
    }
  };

  const vis = board ? visibleTubes(board) : [];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Friendly Level Selector Rail */}
      <aside className="lg:col-span-3 studio-card p-4 flex flex-col gap-3 max-h-[780px]">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">Danh sách màn chơi</h2>
          <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
            {completedIds.length}/{levels.length}
          </span>
        </div>

        <div className="overflow-y-auto space-y-2 pr-1">
          {levels.map((lvl) => {
            const active = selectedLevel?.id === lvl.id;
            const done = completedIds.includes(lvl.id);
            const hasMystery = lvl.mystery_counts.some((m) => m > 0);
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSelectedLevel(lvl)}
                className={`tactile-btn w-full rounded-2xl border-2 px-3 py-2.5 text-left cursor-pointer ${
                  active
                    ? 'border-sky-400 bg-sky-50 shadow-[0_3px_0_#bae6fd] text-slate-900'
                    : 'border-[#EFE7DC] bg-[#FFFDF9] text-slate-700 hover:border-sky-200 hover:bg-sky-50/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-extrabold">{lvl.name}</span>
                  {done && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span
                    className={`rounded-full px-2 py-0.5 uppercase ${
                      lvl.difficulty_tier === 'expert'
                        ? 'bg-rose-100 text-rose-700'
                        : lvl.difficulty_tier === 'hard'
                          ? 'bg-amber-100 text-amber-800'
                          : lvl.difficulty_tier === 'easy'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {lvl.difficulty_tier}
                  </span>
                  <span className="text-slate-500">
                    {isAdmin ? `Độ khó ${lvl.ai_difficulty_score}` : `${lvl.tubes.length} ống`}
                  </span>
                  {hasMystery && (
                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-violet-700">Ẩn ?</span>
                  )}
                  {lvl.is_custom && (
                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-teal-700">Tự tạo</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Center/Right: Interactive Tactile Game Stage */}
      <section className="lg:col-span-9 flex flex-col gap-4">
        <div
          ref={stageRef}
          style={{ background: activeTheme.background_css }}
          className="relative overflow-hidden rounded-[2rem] border-2 border-[#E6DBCC] p-5 sm:p-7 shadow-[0_14px_34px_-10px_rgba(120,95,65,0.18)]"
        >
          {/* SVG Liquid Pouring Stream Overlay */}
          {pourAnim && pourAnim.phase === 'pour' && (
            <svg
              className="pointer-events-none absolute inset-0 z-30 h-full w-full"
              aria-hidden="true"
            >
              {/* Soft outer glow stream */}
              <line
                x1={pourAnim.streamStart.x}
                y1={pourAnim.streamStart.y}
                x2={pourAnim.streamEnd.x}
                y2={pourAnim.streamEnd.y}
                stroke={pourAnim.colorHex}
                strokeWidth={12}
                strokeLinecap="round"
                opacity={0.35}
              />
              {/* Main flowing liquid stream */}
              <line
                x1={pourAnim.streamStart.x}
                y1={pourAnim.streamStart.y}
                x2={pourAnim.streamEnd.x}
                y2={pourAnim.streamEnd.y}
                stroke={pourAnim.colorHex}
                strokeWidth={7}
                strokeLinecap="round"
              />
              {/* Animated shimmering flow highlight */}
              <line
                x1={pourAnim.streamStart.x}
                y1={pourAnim.streamStart.y}
                x2={pourAnim.streamEnd.x}
                y2={pourAnim.streamEnd.y}
                stroke="#FFFFFF"
                strokeWidth={2.5}
                strokeLinecap="round"
                opacity={0.65}
                className="pour-stream-line"
              />
            </svg>
          )}

          {/* Celebration Confetti Overlay on Level Win */}
          {won && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-64 overflow-hidden">
              {Array.from({ length: 24 }).map((_, i) => (
                <span
                  key={i}
                  style={{
                    left: `${(i * 4.2 + 2) % 98}%`,
                    backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                    animationDelay: `${(i % 6) * 0.12}s`,
                  }}
                  className="confetti-piece absolute top-0 h-3 w-2 rounded-sm"
                />
              ))}
            </div>
          )}

          {/* Stage HUD */}
          <div
            className={`relative z-20 flex flex-wrap items-center justify-between gap-3 border-b pb-4 ${
              darkStage ? 'border-white/15' : 'border-slate-900/10'
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  className={`font-display text-xl sm:text-2xl font-bold ${
                    darkStage ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {selectedLevel?.name || 'Đang tải màn chơi...'}
                </h2>
                {selectedLevel?.mystery_counts.some((m) => m > 0) && (
                  <span className="rounded-full bg-violet-500 px-2.5 py-0.5 text-xs font-bold text-white shadow-sm">
                    Chế độ lớp ẩn ?
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-bold">
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    darkStage ? 'bg-white/15 text-white' : 'bg-white/80 text-slate-700 border border-slate-200/80'
                  }`}
                >
                  Bước đi: {movesCount}
                </span>
                {isAdmin && (
                  <>
                    <span
                      className={`rounded-full px-2.5 py-0.5 ${
                        darkStage ? 'bg-sky-500/25 text-sky-200' : 'bg-sky-100/90 text-sky-800'
                      }`}
                    >
                      Tối ưu: {selectedLevel?.optimal_moves ?? '-'} bước
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 ${
                        darkStage ? 'bg-amber-500/25 text-amber-200' : 'bg-amber-100/90 text-amber-800'
                      }`}
                    >
                      Độ khó AI: {selectedLevel?.ai_difficulty_score ?? '-'}/100
                    </span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.enabled = !soundOn;
                setSoundOn(!soundOn);
              }}
              className={`tactile-btn rounded-2xl border-2 p-2.5 cursor-pointer ${
                darkStage
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  : 'border-white bg-white/85 text-slate-700 shadow-sm hover:bg-white'
              }`}
              title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>

          {/* Tubes Playfield with Cozy Shelf Backdrop */}
          <div className="relative z-10 my-10 flex min-h-[300px] flex-wrap items-end justify-center gap-x-5 gap-y-12 sm:gap-x-8 px-2">
            {board &&
              vis.map((cells, idx) => {
                const isPourSrc = pourAnim?.src === idx;
                const isPourDst = pourAnim?.dst === idx && pourAnim.phase === 'pour';
                let flyStyle: React.CSSProperties | undefined;
                if (isPourSrc && pourAnim) {
                  const dur =
                    pourAnim.phase === 'travel'
                      ? '240ms'
                      : pourAnim.phase === 'return'
                        ? '230ms'
                        : '120ms';
                  const ease =
                    pourAnim.phase === 'return'
                      ? 'cubic-bezier(0.34, 1.32, 0.64, 1)'
                      : 'cubic-bezier(0.22, 1, 0.36, 1)';
                  flyStyle = {
                    transform: `translate3d(${pourAnim.dx}px, ${pourAnim.dy}px, 0) rotate(${pourAnim.angle}deg)`,
                    transition: `transform ${dur} ${ease}`,
                  };
                }

                return (
                  <TubeView
                    key={idx}
                    index={idx}
                    visibleCells={cells}
                    capacity={board.capacity}
                    theme={activeTheme}
                    isDarkStage={darkStage}
                    selected={selectedTube === idx}
                    isHintSrc={hintPair?.[0] === idx}
                    isHintDst={hintPair?.[1] === idx}
                    isComplete={isTubeComplete(board, idx)}
                    justCompleted={justCompletedTube === idx}
                    isReceivingPour={isPourDst}
                    receivingColor={pourAnim?.colorHex}
                    flyStyle={flyStyle}
                    isFlying={isPourSrc}
                    tubeRef={(el) => {
                      tubeRefs.current[idx] = el;
                    }}
                    onClick={() => handleTubeClick(idx)}
                  />
                );
              })}
          </div>

          {/* Status Message Pill */}
          {aiStatus && (
            <div
              className={`relative z-20 mb-4 rounded-2xl border px-4 py-2 text-center text-xs font-bold ${
                darkStage
                  ? 'border-sky-400/30 bg-slate-950/65 text-sky-200'
                  : 'border-sky-200 bg-white/90 text-sky-800 shadow-sm'
              }`}
            >
              {aiStatus}
            </div>
          )}

          {/* Deadlock Friendly Rescue Alert */}
          {deadlocked && !won && (
            <div className="relative z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-rose-300 bg-rose-50 px-4 py-3 shadow-sm">
              <div>
                <p className="font-display text-sm font-bold text-rose-800">Kẹt mất rồi! Không còn nước rót hợp lệ.</p>
                <p className="text-xs font-medium text-rose-700">
                  Bấm <strong>Undo</strong> lùi lại 1 bước hoặc mở khóa <strong>+1 Ống trống</strong> để giải cứu bàn chơi.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  className="tactile-btn rounded-xl border-2 border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  Lùi bước
                </button>
                <button
                  type="button"
                  onClick={triggerExtraTubeAd}
                  disabled={extraTubeUsed >= 2}
                  className="tactile-btn rounded-xl bg-amber-400 shadow-[0_3px_0_#d97706] px-3.5 py-1.5 text-xs font-extrabold text-slate-900 hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
                >
                  +1 Ống trống
                </button>
              </div>
            </div>
          )}

          {/* Victory Celebration Card */}
          {won && (
            <div className="relative z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-300 bg-white/95 px-5 py-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-500">
                  <Trophy className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-slate-900">
                    Tuyệt vời! Bạn qua màn trong {movesCount} bước!
                  </p>
                  <p className="text-xs font-semibold text-slate-500">
                    {!isAdmin
                      ? 'Sẵn sàng chinh phục màn tiếp theo chưa nào?'
                      : aiTookOver
                        ? 'Ván này do AI giải mẫu (không tính vào thống kê người chơi thật).'
                        : 'Dữ liệu ván chơi thật của bạn đã được cập nhật sang Tab 4 (Analytics & ML)!'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={goNextLevel}
                className="tactile-btn rounded-xl bg-emerald-500 shadow-[0_4px_0_#059669] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-400 cursor-pointer"
              >
                Màn tiếp theo →
              </button>
            </div>
          )}

          {/* Chunky Tactile Control Bar */}
          <div
            className={`relative z-20 flex flex-wrap items-center justify-center gap-3 pt-4 border-t ${
              darkStage ? 'border-white/15' : 'border-slate-900/10'
            }`}
          >
            <button
              type="button"
              onClick={handleUndo}
              disabled={!history.length || aiPlaying}
              className="tactile-btn flex items-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
            >
              <Undo2 className="h-4 w-4 text-sky-500" /> Undo ({undoCount})
            </button>
            <button
              type="button"
              onClick={handleRestart}
              className="tactile-btn flex items-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-700 shadow-[0_3px_0_#cbd5e1] hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-rose-500" /> Chơi lại
            </button>
            <button
              type="button"
              onClick={handleHint}
              disabled={won || aiPlaying}
              className="tactile-btn flex items-center gap-1.5 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-extrabold text-amber-900 shadow-[0_3px_0_#f59e0b] hover:bg-amber-100 disabled:opacity-45 cursor-pointer"
            >
              <Lightbulb className="h-4 w-4 text-amber-500" /> Gợi ý AI
            </button>
            <button
              type="button"
              onClick={triggerExtraTubeAd}
              disabled={won || aiPlaying || extraTubeUsed >= 2 || (board?.tubes.length ?? 0) >= 14}
              className="tactile-btn flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-amber-400 to-orange-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-[0_3px_0_#c2410c] hover:brightness-105 disabled:opacity-45 cursor-pointer"
            >
              <PlusCircle className="h-4 w-4" /> +1 Ống ({2 - extraTubeUsed} lượt)
            </button>
          </div>
        </div>

        {/* Admin-only Watch AI Play Card */}
        {isAdmin && (
          <div className="studio-card p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-100 text-violet-600">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">Xem AI tự giải trực tiếp</h3>
              <p className="text-xs font-medium text-slate-500">
                So sánh A* Exact Solver và Maskable PPO (RL) tự cầm ống rót từng bước ngay trên màn chơi này.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={aiAgent}
              onChange={(e) => setAiAgent(e.target.value as 'astar' | 'ppo')}
              className="rounded-xl border-2 border-[#E6DBCC] bg-[#FFFDF9] px-3 py-2 text-xs font-bold text-slate-800"
            >
              <option value="astar">A* Exact Solver</option>
              <option value="ppo">Maskable PPO (RL)</option>
            </select>

            <div className="flex items-center gap-1 rounded-xl border-2 border-[#E6DBCC] bg-[#F6F0E6] p-1 text-xs">
              {[0.5, 1, 2, 4].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setAiSpeed(spd)}
                  className={`rounded-lg px-2.5 py-1 font-extrabold cursor-pointer ${
                    aiSpeed === spd ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {!aiPlaying ? (
              <button
                type="button"
                onClick={startWatchAI}
                disabled={won}
                className="tactile-btn flex items-center gap-1.5 rounded-xl bg-violet-500 shadow-[0_3px_0_#6d28d9] px-4 py-2 text-xs font-extrabold text-white hover:bg-violet-400 disabled:opacity-45 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Chạy AI
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  aiStopRef.current = true;
                  setAiPlaying(false);
                }}
                className="tactile-btn flex items-center gap-1.5 rounded-xl bg-rose-500 shadow-[0_3px_0_#be123c] px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" /> Dừng lại
              </button>
            )}
          </div>
        </div>
        )}
      </section>

      {/* Friendly Simulated Rewarded Ad Modal */}
      {showAdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border-2 border-amber-300 bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-500">
              <Sparkles className="h-8 w-8" />
            </div>
            <h3 className="mt-3 font-display text-lg font-bold text-slate-900">Mở khóa +1 Ống trống</h3>
            <p className="mt-1.5 text-xs font-medium text-slate-600 leading-relaxed">
              {isAdmin
                ? 'Mô phỏng cơ chế Rewarded Ad của game Hybrid-casual. Lượt dùng booster này sẽ được ghi nhận vào Dashboard phân tích & mô hình ML ở Tab 4.'
                : 'Thêm 1 ống rỗng để có thêm khoảng trống sắp xếp màu dễ dàng hơn!'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowAdModal(false)}
                className="tactile-btn rounded-xl border-2 border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={adCountdown > 0}
                onClick={claimExtraTube}
                className="tactile-btn rounded-xl bg-amber-400 shadow-[0_3px_0_#d97706] px-4 py-2 text-xs font-extrabold text-slate-900 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
              >
                {adCountdown > 0 ? `Chờ ${adCountdown}s...` : 'Nhận +1 Ống ngay'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

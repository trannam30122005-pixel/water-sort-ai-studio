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
import { api, LevelDTO } from '../api/client';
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

function levelToState(lvl: LevelDTO): WaterSortState {
  return {
    tubes: lvl.tubes.map((t) => [...t]),
    mysteryCounts: lvl.mystery_counts.length === lvl.tubes.length ? [...lvl.mystery_counts] : lvl.tubes.map(() => 0),
    capacity: lvl.capacity || 4,
  };
}

export const PlayTab: React.FC = () => {
  const { levels, selectedLevel, setSelectedLevel, activeTheme, playerId, completedIds, markCompleted } =
    useStudio();

  const [board, setBoard] = useState<WaterSortState | null>(null);
  const [history, setHistory] = useState<WaterSortState[]>([]);
  const [selectedTube, setSelectedTube] = useState<number | null>(null);
  const [pouringPair, setPouringPair] = useState<[number, number] | null>(null);
  const [hintPair, setHintPair] = useState<[number, number] | null>(null);
  const [soundOn, setSoundOn] = useState(true);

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

  const loadLevel = (lvl: LevelDTO, isRestart = false) => {
    aiStopRef.current = true;
    setAiPlaying(false);
    setAiTookOver(false);
    setAiStatus('');
    setBoard(levelToState(lvl));
    setHistory([]);
    setSelectedTube(null);
    setPouringPair(null);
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

  const performMove = (src: number, dst: number) => {
    if (!board || !canPour(board, src, dst)) return;
    const prev = cloneState(board);
    const { next, poured } = applyMove(board, src, dst);
    setPouringPair([src, dst]);
    soundEngine.playPour(poured);
    if (isTubeComplete(next, dst)) {
      setTimeout(() => soundEngine.playTubeComplete(), 160);
    }
    setHistory((h) => [...h, prev]);
    setBoard(next);
    setMovesCount((m) => m + 1);
    setSelectedTube(null);
    setHintPair(null);
    setTimeout(() => setPouringPair(null), 220);
  };

  const handleTubeClick = (idx: number) => {
    if (!board || won || aiPlaying) return;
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
      performMove(selectedTube, idx);
    } else if (board.tubes[idx].length > 0) {
      soundEngine.playSelect();
      setSelectedTube(idx);
    } else {
      setSelectedTube(null);
    }
  };

  const handleUndo = () => {
    if (!history.length || aiPlaying) return;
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
    if (!board || won || aiPlaying) return;
    try {
      const res = await api.hint({ tubes: board.tubes, mystery_counts: board.mysteryCounts });
      if (res.move) {
        setHintPair(res.move);
        setHintCount((c) => c + 1);
      } else {
        setAiStatus('No legal moves left — try Undo or +1 Tube booster!');
      }
    } catch {
      setAiStatus('Backend offline — unable to compute AI hint.');
    }
  };

  const triggerExtraTubeAd = () => {
    if (!board || extraTubeUsed >= 2 || board.tubes.length >= 14) return;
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
    // Preserve the unlocked extra empty tube across prior Undo snapshots
    setHistory((prev) => prev.map((snap) => addEmptyTube(snap)));
    setExtraTubeUsed((e) => e + 1);
    setShowAdModal(false);
    setAiStatus('Booster applied: +1 Empty Tube unlocked!');
  };

  const startWatchAI = async () => {
    if (!board || won || aiPlaying) return;
    aiStopRef.current = false;
    setAiPlaying(true);
    setAiTookOver(true);
    setAiStatus(`Computing ${aiAgent === 'astar' ? 'A* Exact Solver' : 'Maskable PPO RL'} path...`);
    try {
      const res = await api.solve({
        tubes: board.tubes,
        mystery_counts: board.mysteryCounts,
        agent: aiAgent,
      });
      if (aiStopRef.current) return;
      const moves: [number, number][] = res.moves || [];
      if (!moves.length) {
        setAiStatus(res.won ? 'Already solved!' : 'AI found no winning sequence from this state.');
        setAiPlaying(false);
        return;
      }
      setAiStatus(
        `${aiAgent.toUpperCase()} playing ${moves.length} moves (${res.elapsed_ms}ms)${res.won ? '' : ' [partial]'}`,
      );

      let cur = cloneState(board);
      for (let i = 0; i < moves.length; i++) {
        if (aiStopRef.current) break;
        const [s, d] = moves[i];
        if (!canPour(cur, s, d)) break;
        setPouringPair([s, d]);
        const step = applyMove(cur, s, d);
        cur = step.next;
        soundEngine.playPour(step.poured);
        setBoard(cloneState(cur));
        setMovesCount((m) => m + 1);
        await new Promise((r) => setTimeout(r, Math.max(90, Math.round(420 / aiSpeed))));
        setPouringPair(null);
      }
    } catch (err: any) {
      setAiStatus(`AI error: ${err?.message || 'request failed'}`);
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
      {/* Left: Level Selector Rail */}
      <aside className="lg:col-span-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col gap-3 max-h-[760px]">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Campaign & Custom Levels</h2>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
            {completedIds.length}/{levels.length}
          </span>
        </div>

        <div className="overflow-y-auto space-y-1.5 pr-1">
          {levels.map((lvl) => {
            const active = selectedLevel?.id === lvl.id;
            const done = completedIds.includes(lvl.id);
            const hasMystery = lvl.mystery_counts.some((m) => m > 0);
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSelectedLevel(lvl)}
                className={`w-full rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold">{lvl.name}</span>
                  {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                  <span
                    className={`rounded px-1.5 py-0.5 font-medium uppercase ${
                      lvl.difficulty_tier === 'expert'
                        ? 'bg-rose-500/20 text-rose-300'
                        : lvl.difficulty_tier === 'hard'
                          ? 'bg-amber-500/20 text-amber-300'
                          : lvl.difficulty_tier === 'easy'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {lvl.difficulty_tier}
                  </span>
                  <span className="text-slate-400">Diff {lvl.ai_difficulty_score}</span>
                  {hasMystery && (
                    <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-purple-300">Mystery ?</span>
                  )}
                  {lvl.is_custom && (
                    <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-300">Custom</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Center/Right: Interactive Game Stage */}
      <section className="lg:col-span-9 flex flex-col gap-4">
        <div
          style={{ background: activeTheme.background_css }}
          className="relative overflow-hidden rounded-3xl border border-slate-700/70 p-5 sm:p-7 shadow-2xl"
        >
          {/* Stage HUD */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  {selectedLevel?.name || 'Loading level...'}
                </h2>
                {selectedLevel?.mystery_counts.some((m) => m > 0) && (
                  <span className="rounded-full bg-purple-500/30 border border-purple-400/50 px-2.5 py-0.5 text-xs font-semibold text-purple-200">
                    Mystery Mode
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300/80 mt-0.5">
                Moves: <strong className="text-white">{movesCount}</strong> · Optimal:{' '}
                <strong className="text-sky-300">{selectedLevel?.optimal_moves ?? '-'}</strong> · AI Difficulty:{' '}
                <strong className="text-amber-300">{selectedLevel?.ai_difficulty_score ?? '-'}/100</strong>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.enabled = !soundOn;
                  setSoundOn(!soundOn);
                }}
                className="rounded-xl border border-white/15 bg-white/10 p-2 text-white hover:bg-white/20 cursor-pointer"
                title={soundOn ? 'Mute sound' : 'Unmute sound'}
              >
                {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Tubes Playfield */}
          <div className="my-8 flex min-h-[290px] flex-wrap items-end justify-center gap-x-5 gap-y-8 sm:gap-x-7">
            {board &&
              vis.map((cells, idx) => (
                <TubeView
                  key={idx}
                  index={idx}
                  visibleCells={cells}
                  capacity={board.capacity}
                  theme={activeTheme}
                  selected={selectedTube === idx}
                  isHintSrc={hintPair?.[0] === idx}
                  isHintDst={hintPair?.[1] === idx}
                  isPourSrc={pouringPair?.[0] === idx}
                  isPourDst={pouringPair?.[1] === idx}
                  isComplete={isTubeComplete(board, idx)}
                  onClick={() => handleTubeClick(idx)}
                />
              ))}
          </div>

          {/* Status Banner */}
          {aiStatus && (
            <div className="mb-4 rounded-xl border border-sky-400/30 bg-slate-950/60 px-3.5 py-2 text-center text-xs text-sky-200">
              {aiStatus}
            </div>
          )}

          {/* Deadlock Alert */}
          {deadlocked && !won && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/50 bg-rose-950/75 px-4 py-3">
              <div>
                <p className="text-sm font-bold text-rose-200">Deadlock! No legal pours remaining.</p>
                <p className="text-xs text-rose-300/80">
                  Undo a step, restart, or trigger the +1 Empty Tube booster to rescue this run.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
                >
                  Undo
                </button>
                <button
                  type="button"
                  onClick={triggerExtraTubeAd}
                  disabled={extraTubeUsed >= 2}
                  className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
                >
                  +1 Tube Booster
                </button>
              </div>
            </div>
          )}

          {/* Victory Banner */}
          {won && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/60 bg-emerald-950/80 px-5 py-4">
              <div className="flex items-center gap-3">
                <Trophy className="h-7 w-7 text-amber-300" />
                <div>
                  <p className="text-base font-bold text-white">Level Cleared in {movesCount} Moves!</p>
                  <p className="text-xs text-emerald-200/80">
                    Your real session telemetry was logged live to Tab 4 (Analytics & ML).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={goNextLevel}
                className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 cursor-pointer"
              >
                Next Level →
              </button>
            </div>
          )}

          {/* Control Bar */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!history.length || aiPlaying}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="h-4 w-4" /> Undo ({undoCount})
            </button>
            <button
              type="button"
              onClick={handleRestart}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" /> Restart
            </button>
            <button
              type="button"
              onClick={handleHint}
              disabled={won || aiPlaying}
              className="flex items-center gap-1.5 rounded-xl border border-yellow-400/40 bg-yellow-400/15 px-3.5 py-2 text-xs font-semibold text-yellow-200 hover:bg-yellow-400/25 disabled:opacity-40 cursor-pointer"
            >
              <Lightbulb className="h-4 w-4" /> AI Hint
            </button>
            <button
              type="button"
              onClick={triggerExtraTubeAd}
              disabled={won || aiPlaying || extraTubeUsed >= 2 || (board?.tubes.length ?? 0) >= 14}
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-500/25 to-orange-500/25 px-3.5 py-2 text-xs font-bold text-amber-200 hover:from-amber-500/35 hover:to-orange-500/35 disabled:opacity-40 cursor-pointer"
            >
              <PlusCircle className="h-4 w-4" /> +1 Tube ({2 - extraTubeUsed} left)
            </button>
          </div>
        </div>

        {/* Watch AI Play Bar */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Watch AI Play Live</h3>
              <p className="text-xs text-slate-400">
                Compare Canonical A* Exact Solver vs. PyTorch Maskable PPO RL Agent directly on this board.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={aiAgent}
              onChange={(e) => setAiAgent(e.target.value as 'astar' | 'ppo')}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white"
            >
              <option value="astar">A* Exact Solver</option>
              <option value="ppo">Maskable PPO (RL Agent)</option>
            </select>

            <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 p-1 text-xs">
              {[0.5, 1, 2, 4].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setAiSpeed(spd)}
                  className={`rounded-lg px-2 py-1 font-semibold cursor-pointer ${
                    aiSpeed === spd ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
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
                className="flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-40 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Run AI
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  aiStopRef.current = true;
                  setAiPlaying(false);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" /> Stop
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Simulated Rewarded Ad Modal for +1 Empty Tube Booster */}
      {showAdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-amber-400/40 bg-slate-900 p-6 text-center shadow-2xl">
            <Sparkles className="mx-auto h-10 w-10 text-amber-400" />
            <h3 className="mt-3 text-lg font-bold text-white">Simulated Rewarded Ad Booster</h3>
            <p className="mt-1 text-xs text-slate-300">
              In Hybrid-casual games, "+1 Empty Tube" is the #1 monetization driver. Using it is tracked in our
              Analytics & ML Booster Predictor!
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowAdModal(false)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={adCountdown > 0}
                onClick={claimExtraTube}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
              >
                {adCountdown > 0 ? `Unlocking in ${adCountdown}s...` : 'Claim +1 Empty Tube'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

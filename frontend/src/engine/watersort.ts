export const CAPACITY = 4;
export const MIN_TUBES = 4;
export const MAX_TUBES = 14;

export interface WaterSortState {
  tubes: number[][];
  mysteryCounts: number[];
  capacity: number;
}

export function cloneState(state: WaterSortState): WaterSortState {
  return {
    tubes: state.tubes.map((t) => [...t]),
    mysteryCounts: [...state.mysteryCounts],
    capacity: state.capacity,
  };
}

export function visibleTubes(state: WaterSortState): number[][] {
  return state.tubes.map((tube, idx) => {
    const mc = state.mysteryCounts[idx] ?? 0;
    return tube.map((color, cellIdx) => (cellIdx < mc ? -1 : color));
  });
}

export function isTubeComplete(state: WaterSortState, idx: number): boolean {
  const tube = state.tubes[idx];
  if (!tube || tube.length !== state.capacity) return false;
  if ((state.mysteryCounts[idx] ?? 0) > 0) return false;
  return tube.every((c) => c === tube[0]);
}

export function isWon(state: WaterSortState): boolean {
  let hasLiquid = false;
  for (const tube of state.tubes) {
    if (tube.length === 0) continue;
    hasLiquid = true;
    if (tube.length !== state.capacity) return false;
    if (!tube.every((c) => c === tube[0])) return false;
  }
  return hasLiquid;
}

export function canPour(state: WaterSortState, src: number, dst: number): boolean {
  if (src === dst) return false;
  if (src < 0 || src >= state.tubes.length || dst < 0 || dst >= state.tubes.length) return false;
  const srcTube = state.tubes[src];
  const dstTube = state.tubes[dst];
  if (srcTube.length === 0 || dstTube.length >= state.capacity) return false;
  if (dstTube.length === 0) return true;
  return dstTube[dstTube.length - 1] === srcTube[srcTube.length - 1];
}

export function legalMoves(state: WaterSortState): [number, number][] {
  const moves: [number, number][] = [];
  for (let src = 0; src < state.tubes.length; src++) {
    for (let dst = 0; dst < state.tubes.length; dst++) {
      if (canPour(state, src, dst)) {
        moves.push([src, dst]);
      }
    }
  }
  return moves;
}

export function isDeadlock(state: WaterSortState): boolean {
  return !isWon(state) && legalMoves(state).length === 0;
}

export function applyMove(
  state: WaterSortState,
  src: number,
  dst: number,
): { next: WaterSortState; poured: number; color: number } {
  if (!canPour(state, src, dst)) {
    throw new Error(`Illegal pour ${src} -> ${dst}`);
  }
  const srcTube = state.tubes[src];
  const dstTube = state.tubes[dst];
  const topColor = srcTube[srcTube.length - 1];
  const srcMc = state.mysteryCounts[src] ?? 0;

  // Strictly pour visible contiguous top units — stop at '?' boundary.
  let block = 0;
  for (let i = srcTube.length - 1; i >= srcMc; i--) {
    if (srcTube[i] === topColor) {
      block += 1;
    } else {
      break;
    }
  }

  const space = state.capacity - dstTube.length;
  const poured = Math.min(block, space);
  const newSrc = srcTube.slice(0, srcTube.length - poured);
  const newDst = [...dstTube, ...Array(poured).fill(topColor)];

  let newSrcMc = srcMc;
  if (newSrc.length === 0) {
    newSrcMc = 0;
  } else if (newSrc.length <= srcMc) {
    newSrcMc = newSrc.length - 1;
  }

  const nextTubes = state.tubes.map((t, idx) => (idx === src ? newSrc : idx === dst ? newDst : [...t]));
  const nextMystery = state.mysteryCounts.map((m, idx) => (idx === src ? newSrcMc : m));

  return {
    next: { tubes: nextTubes, mysteryCounts: nextMystery, capacity: state.capacity },
    poured,
    color: topColor,
  };
}

export function addEmptyTube(state: WaterSortState): WaterSortState {
  if (state.tubes.length >= MAX_TUBES) {
    throw new Error(`Cannot exceed ${MAX_TUBES} tubes`);
  }
  return {
    tubes: [...state.tubes.map((t) => [...t]), []],
    mysteryCounts: [...state.mysteryCounts, 0],
    capacity: state.capacity,
  };
}

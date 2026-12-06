import { describe, expect, it } from 'vitest';
import { addEmptyTube, applyMove, isDeadlock, isWon, legalMoves, visibleTubes } from './watersort';

describe('WaterSort TS engine parity', () => {
  it('enforces visible-only pour boundary on mystery tubes', () => {
    const state = {
      tubes: [[0, 0, 1], [], [1, 1, 1, 0], [0]],
      mysteryCounts: [1, 0, 0, 0],
      capacity: 4,
    };
    expect(visibleTubes(state)[0]).toEqual([-1, 0, 1]);
    const step1 = applyMove(state, 0, 1);
    expect(step1.poured).toBe(1);
    expect(step1.next.mysteryCounts[0]).toBe(1);

    const step2 = applyMove(step1.next, 0, 3);
    expect(step2.poured).toBe(1);
    expect(step2.next.tubes[0]).toEqual([0]);
    expect(step2.next.mysteryCounts[0]).toBe(0);
    expect(visibleTubes(step2.next)[0]).toEqual([0]);
  });

  it('detects win, deadlock, and extra-tube rescue', () => {
    expect(
      isWon({ tubes: [[0, 0, 0, 0], [1, 1, 1, 1], []], mysteryCounts: [0, 0, 0], capacity: 4 }),
    ).toBe(true);
    const stuck = {
      tubes: [[0, 1, 0, 1], [1, 0, 1, 0]],
      mysteryCounts: [0, 0],
      capacity: 4,
    };
    expect(isDeadlock(stuck)).toBe(true);
    expect(isDeadlock(addEmptyTube(stuck))).toBe(false);
    expect(legalMoves({ tubes: [[0, 0, 1, 1], []], mysteryCounts: [0, 0], capacity: 4 })).toEqual([[0, 1]]);
  });
});

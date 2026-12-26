export type PracticeResult = 'missed' | 'got_it';
type PassState = { answers: PracticeResult[]; revealed: boolean; turn: number };
type PassAction = PracticeResult | 'reveal' | 'restart';

export const startPass: PassState = { answers: [], revealed: false, turn: 0 };

/** The next card is always `answers.length`, so a pass cannot repeat or skip one. */
export function passReducer(state: PassState, action: PassAction): PassState {
  if (action === 'restart') return { ...startPass, turn: state.turn + 1 };
  if (action === 'reveal')
    return state.revealed ? state : { ...state, revealed: true };
  if (!state.revealed) return state;
  return {
    answers: [...state.answers, action],
    revealed: false,
    turn: state.turn + 1,
  };
}

/** True when at least three of the last five results are misses. */
export function isRepeatedDifficulty(results: PracticeResult[]) {
  return results.slice(-5).filter((result) => result === 'missed').length >= 3;
}

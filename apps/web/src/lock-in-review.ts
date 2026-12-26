export const requiredPasses = 3;

type ReviewItem = { index: number; passes: number };
type ReviewState = { queue: ReviewItem[]; revealed: boolean; turn: number };
type ReviewAction = 'reveal' | 'missed' | 'got_it';

export function startReview(count: number): ReviewState {
  return {
    queue: Array.from({ length: count }, (_, index) => ({ index, passes: 0 })),
    revealed: false,
    turn: 0,
  };
}

export function reviewReducer(
  state: ReviewState,
  action: ReviewAction,
): ReviewState {
  const [current, ...remaining] = state.queue;
  if (!current) return state;
  if (action === 'reveal')
    return state.revealed ? state : { ...state, revealed: true };
  if (!state.revealed) return state;

  const passes = current.passes + (action === 'got_it' ? 1 : 0);
  return {
    queue:
      passes === requiredPasses
        ? remaining
        : [...remaining, { ...current, passes }],
    revealed: false,
    turn: state.turn + 1,
  };
}

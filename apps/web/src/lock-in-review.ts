import { shuffle } from './practice-cycle';

export const requiredPasses = 3;

type ReviewItem = { index: number; passes: number };
/** The queue holds the rest of this round, then the cards due next round. */
type ReviewState = {
  queue: ReviewItem[];
  leftInRound: number;
  revealed: boolean;
  turn: number;
};
type ReviewAction = 'reveal' | 'missed' | 'got_it';

export function startReview(count: number, random: () => number): ReviewState {
  const cards = Array.from({ length: count }, (_, index) => ({
    index,
    passes: 0,
  }));
  return {
    queue: shuffle(cards, random),
    leftInRound: count,
    revealed: false,
    turn: 0,
  };
}

export function advanceReview(
  state: ReviewState,
  action: ReviewAction,
  random: () => number,
): ReviewState {
  const [current, ...remaining] = state.queue;
  if (!current) return state;
  if (action === 'reveal')
    return state.revealed ? state : { ...state, revealed: true };
  if (!state.revealed) return state;

  const passes = current.passes + (action === 'got_it' ? 1 : 0);
  const answered = { ...current, passes };
  const queue =
    passes === requiredPasses ? remaining : [...remaining, answered];
  const roundOver = state.leftInRound === 1;
  return {
    // Each round has a new order that never opens with the card just shown,
    // unless it is the only one left.
    queue: roundOver ? shuffle(queue, random, answered) : queue,
    leftInRound: roundOver ? queue.length : state.leftInRound - 1,
    revealed: false,
    turn: state.turn + 1,
  };
}

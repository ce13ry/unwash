# ADR-019 — Practice attempts are saved once per pass

- **Status** Accepted
- **Date** 2026-12-26
- **Decision owner** Project owner
- **Required by** P4-A, P4-B, and P4-C

## Decision

The client keeps practice answers locally and submits them in one batch when a pass ends or the learner leaves it. Each batch is one idempotent operation under [ADR-011](011-s02-operation-idempotency.md), and its operation ID identifies the pass.

Today's Flashcards opens only after today's lesson is complete.

## Context

The specification asked for one request per practice card and also set a budget of 23 API requests per learner per day. Two passes of ten cards would have used 20 of them.

## Options considered

| Option | Advantage | Trade-off |
| --- | --- | --- |
| One batch per pass | Opening a deck and completing two passes takes three requests at any deck size. | Closing the browser mid-pass loses that pass's answers. |
| One request per card | Every answer is saved immediately. | Twenty-one requests for the same session, which leaves almost nothing for the lesson. |

## Consequences

- P4-C must show the difficulty prompt immediately after the third miss. The client will count misses from recent results supplied with the deck, and the server will confirm the decision.
- All Flashcards does not store answers (project owner, 2026-12-26). Practice there has no natural end, never changes learned state, and starts each session with a fresh shuffle. The difficulty prompt can therefore count only misses within one sitting of that deck.
- Losing an unfinished pass is acceptable because practice never changes what a learner has learned.

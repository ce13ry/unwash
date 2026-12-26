# ADR-019 — Practice attempts are saved in batches

- **Status** Accepted
- **Date** 2026-12-26, revised the same day for This Week's Flashcards
- **Decision owner** Project owner
- **Required by** P4-A, P4-B, P4-C, and the weekly deck

## Decision

The client keeps practice answers locally and submits them in batches: every ten answers, at the end of a pass, when the learner leaves, and immediately after a difficulty decision. Each batch is one idempotent operation under [ADR-011](011-s02-operation-idempotency.md). `pass_id` stores its operation ID, so a long pass has several.

This Week's Flashcards replaces Today's Flashcards (project owner, 2026-12-26). It holds characters from lessons completed since Monday in the learner's timezone. Each batch names the Monday of its deck, and the server checks the characters against that week.

## Context

The specification asked for one request per practice card and also set a budget of 23 API requests per learner per day. Two passes of ten cards would have used 20 of them.

## Options considered

| Option | Advantage | Trade-off |
| --- | --- | --- |
| One batch per ten answers (chosen) | A full week at ten characters a day takes six save requests per pass, and closing the browser loses at most nine unsent answers. | Requests grow with the deck. |
| One batch per pass (used for the daily deck) | Opening a deck and completing two passes takes three requests at any deck size. | Closing the browser mid-pass loses that pass's answers, which could be a whole week's deck. |
| One request per card | Every answer is saved immediately. | Twenty-one requests for two passes of ten cards, which leaves almost nothing for the lesson. |

## Consequences

- The difficulty prompt appears immediately after the third miss. The client counts misses from recent results supplied with the deck. The decision is saved right away with the answers so far, and the server confirms it.
- All Flashcards has no Missed or Got it answers and no difficulty prompt (project owner, 2026-12-26). It offers only a manual send back and starts each session with a fresh shuffle.
- A deck opened late on Sunday can still be saved after midnight, because its batches name the old week.
- Losing up to nine answers is acceptable because practice never changes what a learner has learned.

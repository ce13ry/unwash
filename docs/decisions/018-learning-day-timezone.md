# ADR-018 — Timezone for the learning day

- **Status** Accepted
- **Date** 2026-12-25
- **Decision owner** Project owner
- **Required by** P2-A and later timezone Settings

## Decision

On first learning access, save the browser-detected IANA timezone automatically after server validation. Ask the learner to select a timezone only if detection fails or the server rejects the value. Apply the same rule to existing onboarded accounts with no stored timezone. A later browser visit leaves the stored timezone in place.

The server computes the local date, weekday, and next midnight from its own clock and the stored timezone. Each assigned lesson retains its local date and timezone. When timezone editing is added to Settings, changes apply to the next unassigned day and preserve existing lessons. [Local day specification](../../specs.md#local-day-and-lesson-lock)

## Options considered

| Option | Advantage | Trade-off |
| --- | --- | --- |
| Save a valid detected timezone automatically | Learners can reach Home without a setup prompt in the common case. | The detected zone becomes the schedule until the learner can edit it in Settings. |
| Ask every learner to confirm the detected timezone | Learners can catch an unexpected device setting before starting. | Adds a step for everyone and requires the same manual fallback if detection fails. |

## Verification

The project owner selected automatic saving in the P2-A prerequisite review. P2-A verifies first access, invalid detection, conflicting first-time writes, UTC to local date boundaries, and both DST transitions. Settings will verify the effective-day rule before enabling timezone edits. [P2-A contract](../../milestone.md#p2-a-implementation-contract)

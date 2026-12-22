# Beta UI Reference Contract

Status: Directional reference; non-binding  
Applies to: The early Canva composite shared during product planning  
Expected repository snapshot: `docs/references/beta-ui-v1.png`

## Artifact inventory

| Artifact | State | Required follow-up |
| --- | --- | --- |
| Canva composite snapshot (`beta-ui-v1.png`) | Present and visually inspected | Retain as the versioned S00 directional reference; use a new filename for materially different concepts |
| Editable Canva source/link | Not recorded | Optional: record an owner-accessible source link without embedding credentials |
| Interpretation contract (this file) | Present | Re-review if the reference is replaced |

The repository snapshot is reference evidence, not a design blueprint. `features.md` Section 5 remains the authoritative visual direction.

## What the reference authorizes

The composite may guide the general visual and interaction direction described in `features.md`:

- A mobile-first, home-led experience with focused screens.
- A warm cream or paper-like surface, charcoal text, muted jade actions/progress, and restrained deep-red feedback.
- Large, legible Chinese characters and a reusable character-writing grid motif.
- Quiet card treatment, generous spacing, strong hierarchy, and limited on-screen choices.
- Clear prominence for pronunciation and deliberate audio controls.
- The general sequence of Home, teaching card, recognition review, revealed response, and in-context reading.

These are mood and composition cues, not component specifications.

## What the reference does not authorize

The composite must not be treated as authority for:

- Exact dimensions, spacing, colors, fonts, icons, breakpoints, or component placement.
- Final navigation, labels, instructional copy, data values, progress calculations, or content.
- Omitting loading, empty, error, retry, confirmation, keyboard, or screen-reader states.
- Small touch targets, low-contrast text, color-only meaning, or any other accessibility compromise.
- Product behavior that differs from `features.md`, accepted technical constraints in `specs.md`, or active scope in `milestone.md`.
- Implementing every depicted screen or pursuing pixel similarity.

## Known reinterpretations for later design work

- Use **Weekly Activity**, not pressure-oriented **Weekly Streak** language.
- Pair red/green feedback with text, shape, or iconography so color is never the sole signal.
- Validate small supporting text, the Already Know action, and all controls against contrast and touch-target requirements.
- Keep tapping sentence characters reserved for marking unknown characters; it must not trigger audio.
- Treat example counts, milestone labels, and copy in the composite as placeholders.

## Authority and replacement rules

Authority order is the user's current explicit decision, `features.md`, accepted decisions in `specs.md`, the active sprint contract in `milestone.md`, and then this reference. If the image conflicts with a higher authority, the image yields.

When `beta-ui-v1.png` is added or replaced, record the export date and source revision below, confirm it still matches this interpretation, and use a new versioned filename for a materially different concept.

| Snapshot | Export date | Source revision/owner | Review state |
| --- | --- | --- | --- |
| `beta-ui-v1.png` | 2026-12-21 | User-provided Canva export | Visually inspected; SHA-256 `24D3DBAE80589AB36F8D5680646FD3A274D87A22179E326DB21978943CDFF8A1` |

# Milestone ranking with drag handles

Status: Approved by the owner on 2026-12-27.

## Intent

Ranking milestones with **Move up** and **Move down** is unintuitive and slow. The live HSK 1–6 release has up to 13 milestones to rank, so moving the last to the top takes 12 presses. Replace the buttons with rows that learners drag into place.

## Goals

- Reorder by dragging a handle with a mouse or finger.
- Move a milestone any distance in one action without dragging.
- Keep ranking fully usable by keyboard and screen reader.
- Start new rankings with the easiest milestones first.

## Non-goals

- Changing how ranking affects lessons, or how it is stored.
- Changing the order of rankings that learners have already saved.
- Adding a milestone-order screen to Settings. The API supports it, but the web app has no screen for it.

## Behavior

```
1 ▾   Read common dishes and drinks on a menu.   ⠿
2 ▾   Read short family messages.                ⠿
3 ▾   Read dates, times, and prices.             ⠿
```

- **Drag:** the handle on the right picks up the row. Other rows shift to show where it will land. The page scrolls when the row nears the top or bottom edge. Only the handle starts a drag, so swiping elsewhere still scrolls the page.
- **Position menu:** the number on the left is a native select listing every position. Choosing one moves the row there. This is the alternative for anyone who cannot or does not want to drag.
- **Keyboard:** on a focused handle, Space or Enter picks up the row, the arrow keys move it, Space or Enter drops it, and Escape cancels. The position menu also works by keyboard.
- **Focus and announcements:** focus stays on the control that was used. Screen readers hear the milestone and its new position, such as "Read a menu. Moved to position 1 of 3."
- **Saving:** nothing is sent until **Save learning plan**. Dragging and the position menus are disabled while saving.
- **One milestone:** show the milestone without a handle or position menu.
- **Reduced motion:** rows move without animation when the learner's device asks for less motion.
- **Layout:** handles and menus are at least 44 by 44 pixels, and the page has no sideways scrolling at 320 pixels wide.

## Starting order

The plan currently offers milestones in the release's order, which is alphabetical by ID. A learner going from HSK 1 to 6 therefore sees an HSK 5–6 milestone first, and saving without changes teaches toward it first.

`getPlan` will return eligible milestones sorted by minimum level, then maximum level, then ID. Saved rankings keep their order.

## Approaches

| Approach | Trade-off |
| --- | --- |
| Tap to pick | Fast for choosing a top few. Changing an early pick means picking again. |
| **Drag handles (chosen by the owner)** | Familiar, with full control. Needs a non-drag method and more testing. |
| "Do this first" button | Smallest change. Learners must work in reverse to build a top three. |

For the dragging itself, use `@dnd-kit/core` and `@dnd-kit/sortable`. They handle touch, keyboard, edge scrolling and announcements, are MIT licensed, and accept React 19. Native HTML drag and drop is unreliable on touch screens. Hand-written pointer code would mean maintaining edge scrolling and keyboard support ourselves. The newer `@dnd-kit/react` is still below version 1.0.

## Where the change lands

- `apps/web/src/RankMilestones.tsx`: the ranking component, moved out of `LearningPlan.tsx`.
- `apps/web/src/styles.css`: the `.plan-rank` styles.
- `apps/web/package.json` and the lockfile: the two packages.
- `apps/api/src/learning-plan.ts`: the starting order in `getPlan`.

There is no database migration or API shape change.

## Checks

- API test: eligible milestones come back easiest first, and a saved ranking keeps its order.
- Browser tests: mouse drag, touch drag, keyboard move and cancel, position menu, focus, announcements, 320-pixel layout and the existing accessibility scan.
- Update `learning-plan.e2e.mjs` and `reading-goals.e2e.mjs`, which use the **Move up** and **Move down** buttons.
- Existing save, retry and stale-plan checks still pass.

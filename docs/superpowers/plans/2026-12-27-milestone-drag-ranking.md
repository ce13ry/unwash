# Milestone Drag Ranking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the **Move up** and **Move down** buttons with drag handles and a position menu, and start new rankings with the easiest milestones first.

**Architecture:** A sort helper in the shared plan rules sets the starting order that `getPlan` returns. The ranking UI moves out of `LearningPlan.tsx` into its own component, built on dnd-kit's sortable list. The order stays in local state and is saved through the existing `rankMilestones` request.

**Tech Stack:** React 19, TypeScript, `@dnd-kit/core` 6.3.1, `@dnd-kit/sortable` 10.0.0, Vitest, Playwright, axe.

**Spec:** [2026-12-27-milestone-drag-ranking-design.md](../specs/2026-12-27-milestone-drag-ranking-design.md)

## Global Constraints

- Add only `@dnd-kit/core` 6.3.1 and `@dnd-kit/sortable` 10.0.0, pinned exactly like the other dependencies.
- No database migration and no API shape change. Saved rankings keep their order.
- Nothing is sent until **Save learning plan**.
- Handles and position menus are at least 44 by 44 pixels. Use `var(--touch-target)`.
- No sideways scrolling at 320 pixels wide.
- Rows move without animation under `prefers-reduced-motion: reduce`.
- Work on a new branch, `feat/milestone-drag-ranking`, from `p5/launch-checks`. Do not add `apply-unwash-migrations.ps1`; it is an unrelated untracked file.
- Do not push. The owner merges.

## Review Focus

1. **Saving with a row still picked up by keyboard:** the screen would show one order and save another. **Save learning plan** and the position menus are disabled until the row is dropped or cancelled. (Task 2, Step 2)
2. **Swiping over the list on a phone:** a swipe that starts on the goal text scrolls the page and does not reorder. (Task 2, Step 2)
3. **Tapping a handle without moving:** nothing is reordered. (Task 2, Step 2)
4. **Dragging from the bottom to the top of a 13-row list:** the page scrolls while the row is held near the edge. (Task 2, Step 2)
5. **A learner with a saved ranking who reopens it:** they see their own order, not the easiest-first order. (Task 1, Step 1)

---

### Task 1: Easiest-first starting order

**Files:**
- Modify: `apps/api/src/learning-plan-rules.ts`
- Modify: `apps/api/src/learning-plan.ts` (`getPlan`)
- Modify: `apps/api/scripts/curriculum/reading-coverage.ts` (`goalsForRange`)
- Test: `apps/api/test/learning-plan-rules.test.ts`
- Test: `apps/api/test/learning-plan.integration.test.ts`

**Interfaces:**
- Produces: `easiestFirst<T extends { id: string; min: number; max: number }>(milestones: readonly T[]): T[]`, which returns a new array. `getPlan().eligible` keeps its `{ id, goal }[]` type and is now in this order.

- [ ] **Step 1: Write the failing tests**

In `learning-plan-rules.test.ts`:

```ts
test('orders milestones by minimum level, maximum level, then ID', () => {
  const milestones = [
    { id: 'compare-reviews', min: 5, max: 6 },
    { id: 'read-signs', min: 1, max: 2 },
    { id: 'read-family', min: 1, max: 2 },
    { id: 'read-dates', min: 1, max: 1 },
  ];
  const before = [...milestones];
  expect(easiestFirst(milestones).map(({ id }) => id)).toEqual([
    'read-dates',
    'read-family',
    'read-signs',
    'compare-reviews',
  ]);
  expect(milestones).toEqual(before);
});
```

In `learning-plan.integration.test.ts`, change the first `state.eligible` assertion (line 223) to expect `['read-first', transit, 'read-second']`. The later assertion `expect(state.ranking).toEqual(ranking)` already proves that a saved ranking keeps its order. Leave it unchanged.

- [ ] **Step 2: Run both files to verify they fail**

Set `TEST_DATABASE_URL` to a disposable PostgreSQL 17 server on `127.0.0.1` first. Without it, the integration tests are skipped, which does not count as a pass.

Run: `corepack pnpm --filter @unwash/api exec vitest run test/learning-plan-rules.test.ts test/learning-plan.integration.test.ts`
Expected: FAIL. `easiestFirst` is not defined, and the eligible order starts with `read-transit-signs`.

- [ ] **Step 3: Implement `easiestFirst` and use it in two places**

Compare IDs with `<`, as `compareTeachingOrder` does. In `getPlan`, sort `eligible` before mapping it to `{ id, goal }`. In `goalsForRange`, sort the result so that the coverage check tests the order learners now start with. Do not change `eligibleMilestones` or the order in Settings, whose contract specifies stable ID order.

- [ ] **Step 4: Run the affected tests**

Run: `corepack pnpm --filter @unwash/api exec vitest run test/learning-plan-rules.test.ts test/learning-plan.integration.test.ts test/reading-coverage.test.ts test/hsk-release.integration.test.ts`
Expected: PASS with no skipped files.

Planning check: in the live HSK 1–6 content, every lesson kept three sentences under this order, for every start and target range at 5, 7 and 10 characters per day.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/learning-plan-rules.ts apps/api/src/learning-plan.ts apps/api/scripts/curriculum/reading-coverage.ts apps/api/test/learning-plan-rules.test.ts apps/api/test/learning-plan.integration.test.ts docs/superpowers
git commit -m "feat: start milestone rankings with the easiest goals"
```

---

### Task 2: Drag handles and position menu

**Files:**
- Create: `apps/web/src/RankMilestones.tsx`
- Modify: `apps/web/src/LearningPlan.tsx` (remove the local `RankMilestones` and any imports it leaves unused)
- Modify: `apps/web/src/styles.css` (`.plan-rank`)
- Modify: `apps/web/package.json`, `pnpm-lock.yaml`
- Test: `apps/web/browser/learning-plan.e2e.mjs`
- Test: `apps/web/browser/reading-goals.e2e.mjs`

**Interfaces:**
- Consumes: `plan.eligible` in easiest-first order from Task 1.
- Produces: `RankMilestones({ eligible, ranking, saving, onSubmit }: { eligible: { id: string; goal: string }[]; ranking: string[] | null; saving: boolean; onSubmit: (ranking: string[]) => void })`. `LearningPlan` keeps passing `key={plan.revision}`.
- Accessible names: handle button `Reorder: ${goal}`; position select `Position of ${goal}`, with option labels and values `1` to `n`.

- [ ] **Step 1: Install the packages**

Run: `corepack pnpm --filter @unwash/web add --save-exact @dnd-kit/core@6.3.1 @dnd-kit/sortable@10.0.0`
Expected: only those two dependencies are added to `apps/web/package.json`.

- [ ] **Step 2: Write the failing browser tests**

In the existing ranking test in `learning-plan.e2e.mjs`, replace the two move-button interactions. The starting order is station, message, menu, and the final order stays message, menu, station.

```js
const status = (text) => page.getByRole('status').filter({ hasText: text });
const handle = page.getByRole('button', {
  name: 'Reorder: Read a family message',
});
await handle.focus();
await page.keyboard.press('Space');
await expect(status('position 2 of 3')).toBeAttached();
await page.keyboard.press('ArrowUp');
await expect(status('Over position 1 of 3')).toBeAttached();
await page.keyboard.press('Space');
await expect(status('Moved to position 1 of 3')).toBeAttached();
await expect(handle).toBeFocused();

const position = page.getByLabel('Position of Read a station sign');
await position.selectOption('3');
await expect(status('Moved to position 3 of 3')).toBeAttached();
await expect(position).toBeFocused();
```

Move the `eligible` fixture and the route setup into a helper, `routePlan(context, eligible)`, that returns `{ plan, rankAttempts }`. Then add these tests. Each reads the order from the `Reorder:` button names, top to bottom.

| Test | Setup and action | Assertions |
| --- | --- | --- |
| `drags a milestone with a mouse` | Drag the third handle above the first row with `page.mouse`, using `steps: 10` | Order is menu, station, message. After saving, the posted `ranking` matches. |
| `drags a milestone by touch and still scrolls from the text` | Context with `hasTouch: true` at 320 by 480 pixels. Send touches with CDP `Input.dispatchTouchEvent`. First swipe up from a goal's text, then drag a handle | The swipe increases `scrollY` and leaves the order unchanged. The handle drag changes the order. |
| `cancels a keyboard move and blocks saving until it ends` | Space, ArrowUp, then check the controls, then Escape | While picked up, **Save learning plan** and every position menu are disabled. After Escape they are enabled, the order is unchanged and the status includes `Returned to position 2 of 3`. |
| `ignores a tap on a handle` | `handle.click()` | Order is unchanged and no status includes `Moved to`. |
| `reaches the top of a long list` | 13 milestones at 320 by 480 pixels. Scroll to the bottom, hold the last handle 10 pixels from the top edge until the first row is visible, then release over it | The last milestone is first. |
| `shows one milestone without reorder controls` | One milestone | The goal is visible, with no `Reorder:` button and no position menu. **Save learning plan** posts that one ID. |
| `moves rows without animation when reduced motion is on` | `page.emulateMedia({ reducedMotion: 'reduce' })`, pick up a row and press ArrowUp | Every `.plan-rank li` has a computed `transitionDuration` of `0s`. |

Add to the existing 320-pixel section: every handle and position menu has a bounding box of at least 44 by 44 pixels. Keep the existing axe scan and scroll-width check there.

In `reading-goals.e2e.mjs`, replace the `Move up` line. Family comes before transit in the starting order:

```js
if (goal === transit)
  await page.getByLabel('Position of ' + transit).selectOption('1');
```

- [ ] **Step 3: Run the ranking tests to verify they fail**

Run: `corepack pnpm --filter @unwash/web test:p1-browser learning-plan.e2e.mjs`
Expected: the ranking tests FAIL because no `Reorder:` button exists. The final-confirmation test still passes.

- [ ] **Step 4: Implement `RankMilestones`**

Decisions the tests do not settle:

- **Sensors:** `PointerSensor` with `activationConstraint: { distance: 4 }` for mouse and touch, and `KeyboardSensor` with `sortableKeyboardCoordinates` and `scrollBehavior: 'auto'`.
- **Context:** `closestCenter` collision detection, `verticalListSortingStrategy`, `autoScroll={{ threshold: { x: 0, y: 0.2 } }}`, and an inline modifier that sets `x` to 0. Do not add `@dnd-kit/modifiers`.
- **Row:** one `SortableMilestone` component per item calls `useSortable({ id, disabled: saving })`. Put `listeners`, `attributes` and `setActivatorNodeRef` on the handle only. Style the row with `translate3d(0, ${y}px, 0)` from the transform, so that rows of different heights are not stretched.
- **Moving:** both drop and position menu call one `move(id: string, position: number)` that uses `arrayMove`. Dropping a row where it started does nothing.
- **Focus:** keep the existing `useLayoutEffect` approach, restoring focus to the select or handle that was used after React reorders the rows.
- **Picked-up state:** set it on drag start and clear it on drag end and cancel. It disables the save button and position menus.
- **Announcements:** pass these to dnd-kit's `accessibility.announcements`. Use the existing `.plan-announcement` status for position menu moves only, and clear it when a drag starts.

```
start:  Picked up. {goal} Position {i} of {n}.
over:   {goal} Over position {i} of {n}.
end:    {goal} Moved to position {i} of {n}.
cancel: {goal} Returned to position {i} of {n}.
```

- **Handle instructions** (`accessibility.screenReaderInstructions.draggable`): "To pick up a milestone, press Space or Enter. Use the arrow keys to move it. Press Space or Enter to drop it, or Escape to cancel."
- **Visible help** above the list: "Drag a milestone by its handle, or choose its position number."

Use a plain `<button type="button">` for the handle, with an `aria-hidden` ⠿ icon.

- [ ] **Step 5: Update the `.plan-rank` styles**

- Each row is a three-column grid: position menu, goal, handle. The goal column is `minmax(0, 1fr)`.
- Remove the list markers and inline padding, because the menu shows the number. Add `role="list"` to the `<ol>` so that Safari still announces a list.
- The handle has `touch-action: none` and `cursor: grab`. The rest of the row keeps the default touch behavior.
- The dragged row has a raised `z-index` and a `var(--surface-card)` background.
- Under `prefers-reduced-motion: reduce`, set `transition: none !important` on rows, because dnd-kit sets transitions inline.
- Share the existing `.plan-choices select` rules with the position menu, and remove `.plan-rank .diagnosis-actions`.

- [ ] **Step 6: Run the browser tests**

These two commands use different ports, so run them at the same time. The second needs `TEST_DATABASE_URL`.

Run: `corepack pnpm --filter @unwash/web test:p1-browser`
Run: `UNWASH_READING_GOALS_PREVIEW=1 P3_BROWSER_WEB_PORT=5183 corepack pnpm --filter @unwash/web test:p3-browser reading-goals.e2e.mjs`
Expected: PASS for both.

- [ ] **Step 7: Run the repository checks**

Run `corepack pnpm tokens:check`, `format:check`, `lint`, `typecheck` and `test` at the same time, each as `corepack pnpm <name>`. Then run `corepack pnpm build`. Together these are everything in `corepack pnpm check`.
Expected: all pass, with the database tests run and not skipped.

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/RankMilestones.tsx apps/web/src/LearningPlan.tsx apps/web/src/styles.css apps/web/package.json pnpm-lock.yaml apps/web/browser/learning-plan.e2e.mjs apps/web/browser/reading-goals.e2e.mjs
git commit -m "feat: rank milestones with drag handles and a position menu"
```

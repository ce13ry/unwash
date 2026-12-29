# Sprint S03 closeout review

- **Sprint** S03 — Design foundation
- **Review date** 2026-12-24
- **Result** Accepted and closed
- **Acceptance authority** The project owner approved the contract, visual treatment, and remaining manual checks, and authorized this closeout.
- **Next permitted work** S04 contract pass with a separate instruction.

## Result

S03 delivered semantic design tokens in TypeScript and generated CSS, reusable web primitives, and a responsive local teaching-card fixture for Simplified/Pinyin and Traditional/Zhuyin. The fixture exercises track and pronunciation as independent inputs and keeps lesson interactions local. Its HTML and subset fonts are excluded from the production build. The implementation merged at `c4e70f4`. [PR #10](https://github.com/ce13ry/unwash/pull/10)

## Acceptance and definition of done

| Requirement                             | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Responsive, touch and zoom              | Both teaching cases fit at 320 × 800 and 390 × 844 at normal text size. Native Firefox 200% text-only zoom kept content usable at 320 and 1440 CSS px. Touch targets met the 44 CSS px minimum. See AT-01 and the screenshot matrix in the [verification report](../evidence/s03/verification.md).                                                                                                                        |
| Keyboard, feedback and component states | Checked keyboard focus and activation, names, progress, audio readiness and inactive states, reduced motion, and contrast. The owner confirmed the spoken screen-reader walkthrough. Feedback keeps its meaning through words and marks. Both rendered accessibility scans returned zero violations under the tested WCAG tags. See AT-02, AT-03 and AT-05 in the [verification report](../evidence/s03/verification.md). |
| Han glyphs and pronunciation            | Long Pinyin and Zhuyin readings wrap. Each Zhuyin syllable retains its tone mark on the same line. Windows fallback and regional glyph checks are recorded from the workspace. The owner separately reported the remaining device fallback checks passed. See AT-04 and the [font observations](../evidence/s03/verification.md#font-findings).                                                                           |
| Visual acceptance                       | The owner approved the compact, paper-and-jade teaching card following the responsive and action styling revisions. The Canva reference remains directional. See the [owner review and screenshots](../evidence/s03/verification.md#screenshots) and the [reference interpretation](../../references/ui-reference.md).                                                                                                       |
| Tests, build and scope                  | The four local browser checks passed. The branch and post-merge CI runs passed, with 47 tests and a successful build on main. Fixture requests are local static assets. S03 introduces no user data or API traffic. [PR CI](https://github.com/ce13ry/unwash/actions/runs/51566704504), [main CI](https://github.com/ce13ry/unwash/actions/runs/51566980800)                                                              |
| Footprint and documentation             | The three fixture WOFF2 responses total 144.2 KiB, within the 150 KiB budget. The subset files stay in the local fixture. License and regeneration inputs are recorded. [Font sources](../../../apps/web/src/fixtures/s03/fonts/README.md), [ADR-015](../decisions/015-s03-font-delivery.md)                                                                                                                                 |
| Critical and high-severity defects      | None known in S03 scope.                                                                                                                                                                                                                                                                                                                                                                                                  |

## Stop gate

Freeze the consumed semantic token names and primitive inputs reviewed in the [verification report](../evidence/s03/verification.md#foundation-interfaces-reviewed). This covers the tokens for surfaces, text, actions, feedback, borders, focus, spacing, radii, type, target size, and motion, plus the presentational inputs for the button, card, grid, character, pronunciation, audio, progress, and shell. Values and styling remain refinable against the acceptance checks. The unconsumed positive surface tint stays outside this freeze.

Gate B now has its S03 design evidence. S04 still owns the real curriculum fixture, pronunciation and audio review, and the broader font coverage and transfer decision. Gate B remains open for that evidence. S04 has not begun.

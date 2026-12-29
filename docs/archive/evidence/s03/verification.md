# S03 design foundation verification

- **Date** 2026-12-24
- **Branch** s03/contract
- **Status** Local checks, owner review, and CI passed. See the [S03 closeout](../../reviews/s03-closeout.md).
- **Owner review** The owner approved the visuals after seeing the darker feedback buttons, underlined Already Know action, and compact mobile layout. See the [S03 contract](../../contracts/s03-contract.md).

## Acceptance checklist

| Check                                 | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AT-01 · Reflow and touch              | Passed on Windows Chrome 159.0.8154.113 and Firefox 162.0.1. Both teaching cards and their lesson actions fit at 320 × 800 and 390 × 844 at normal size in Chrome. Native Firefox text-only zoom doubled the heading from 24px to 48px at 320 and 1440 CSS px. Page width stayed fixed, glyphs stayed inside the grid, and controls remained available through vertical scrolling. The smallest interactive dimension was 44px at normal size and 48px at 200% text zoom. See the [Firefox measurements](./firefox-text-zoom.json).                                                                                               |
| AT-02 · Keyboard and accessible names | Keyboard and accessibility-tree checks passed in Chrome. Tested forward and reverse focus, Enter on fixture links, and Enter or Space on the teaching controls. The tree exposed headings, names and **Card 1 of 10**. Inactive audio samples had descriptions and suppressed activation. Activating ready audio showed the fixture acknowledgment without a media request. All 11 tab stops showed outlines in forced-colors emulation. The owner reported that the spoken screen-reader walkthrough passed. See the [Chrome observations](./chromium-observations.json) and [forced-colors capture](./forced-colors-focus.png). |
| AT-03 · Contrast and feedback         | Both fixtures, including their component samples, passed axe with zero violations under the configured WCAG 2.0–2.2 A/AA tags. Checked rendered contrast in idle, hover and pressed states, plus focus outlines. **Got it**, **Missed**, and **Unknown** keep their labels and marks in [grayscale](./feedback-grayscale.png).                                                                                                                                                                                                                                                                                                    |
| AT-04 · Chinese and long readings     | Windows checks passed on Windows 11 25H2, build 26200. Compared bundled Han outlines against their pinned sources and reviewed Pinyin tone vowels, long readings, and the Zhuyin neutral dot. A tone mark could wrap separately with Windows fallback. The fix keeps each space-delimited Zhuyin syllable together, and the blocked-font regression test passed. The owner reported that the remaining device fallback checks passed.                                                                                                                                                                                             |
| AT-05 · Reduced motion and loading    | Passed in Chrome. Reduced motion set transition duration to zero while activation and announcements continued. Held WOFF2 responses until fallback rendered, then released them. At 320px each case kept the same page width before and after the swap. Blocked WOFF2 files and checked the fallback layouts. The three WOFF2 bodies total 147,696 bytes (144.2 KiB) per cold fixture case, including component samples. The budget is 150 KiB.                                                                                                                                                                                   |
| AT-06 · Owner review                  | The owner approved the updated visual treatment. The screenshots below cover all three requested viewports, native text zoom, keyboard focus, and Windows fallback.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| AT-07 · Scope and reuse               | The repository check ran 47 tests with disposable PostgreSQL 17.12. All four browser checks passed. The local production outputs exclude fixture HTML, fixture code and WOFF2 files. The fixture made no auth, API, media, or third-party font requests.                                                                                                                                                                                                                                                                                                                                                                          |

## Screenshots

| View                             | Simplified / Pinyin                                           | Traditional / Zhuyin                                           |
| -------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------- |
| 320 × 800                        | [Simplified 320px](./hans-pinyin-320x800.png)                 | [Traditional 320px](./hant-zhuyin-320x800.png)                 |
| 390 × 844                        | [Simplified 390px](./hans-pinyin-390x844.png)                 | [Traditional 390px](./hant-zhuyin-390x844.png)                 |
| 1440 × 900                       | [Simplified desktop](./hans-pinyin-1440x900.png)              | [Traditional desktop](./hant-zhuyin-1440x900.png)              |
| Firefox text-only zoom at 320px  | [Simplified 200%](./firefox-200-hans-pinyin-320.png)          | [Traditional 200%](./firefox-200-hant-zhuyin-320.png)          |
| Firefox text-only zoom at 1440px | [Simplified desktop 200%](./firefox-200-hans-pinyin-1440.png) | [Traditional desktop 200%](./firefox-200-hant-zhuyin-1440.png) |
| Keyboard focus                   | [Simplified focus](./hans-pinyin-keyboard-focus.png)          | [Traditional focus](./hant-zhuyin-keyboard-focus.png)          |
| Windows fallback at 320px        | [Simplified fallback](./windows-fallback-hans-pinyin.png)     | [Traditional fallback](./windows-fallback-hant-zhuyin.png)     |

The Firefox measurements used the browser's native text-only zoom in an isolated profile with full-page zoom at 100%. The audio label wraps across lines at the narrowest zoomed size. It keeps its full accessible name and keyboard activation.

## Rendered contrast

| Control or pair                   |             Idle |   Hover | Pressed |
| --------------------------------- | ---------------: | ------: | ------: |
| Next and Got it text              |           7.55:1 |  9.92:1 |  9.92:1 |
| Missed text                       |           8.70:1 |  9.82:1 |  9.82:1 |
| Audio text                        |          14.40:1 | 12.78:1 | 12.78:1 |
| Already Know text on card         |           7.55:1 |  9.92:1 |  9.92:1 |
| Unknown text on tint              |           7.41:1 |       — |       — |
| Supporting text on paper and card |  6.24:1 / 7.03:1 |       — |       — |
| Audio boundary on card            |           4.34:1 |  4.34:1 |  4.34:1 |
| Focus outline on paper and card   | 9.52:1 / 10.73:1 |       — |       — |

## Font findings

| Run             | Bundled face                                                    | Windows with WOFF2 blocked |
| --------------- | --------------------------------------------------------------- | -------------------------- |
| Simplified Han  | Unwash Noto Serif SC                                            | SimSun                     |
| Traditional Han | Unwash Noto Serif TC                                            | Microsoft JhengHei         |
| Pinyin          | Unwash Inter                                                    | Segoe UI                   |
| Zhuyin          | Unwash Noto Serif TC with system-rendered inter-syllable spaces | Microsoft JhengHei         |

The subsets preserve pinned upstream outlines and advance widths for 汉, 漢, and 骨 in both regions. The cold-load sizes are 120,300 bytes for Inter, 5,712 for SC, and 21,684 for TC. See the [font source and licenses](../../../../apps/web/src/fixtures/s03/fonts/README.md) and [rendered font observations](./chromium-observations.json).

## Foundation interfaces reviewed

The web consumes the paper/card, charcoal/muted, jade/hover, missed/tint, border and focus roles, along with spacing, control/card/full radii, the 44px target, UI/pronunciation/heading/Han type sizes, body leading, and motion timing. The positive surface tint has no current consumer after the feedback buttons moved to solid fills. It can stay outside the closeout freeze.

The reusable inputs are button variant and native attributes, card content and heading ID, writing grid children, character text/script/size, pronunciation text/system, audio status and activation callback, progress value/max/label/value text, and page shell title/header/content slots. Focus uses a shared style. See the [primitives](../../../../apps/web/src/design/primitives.tsx) and [typed tokens](../../../../packages/design-tokens/src/index.ts).

## Owner-reported and CI evidence

- The owner confirmed the requested spoken screen-reader walkthrough and device fallback checks passed on 2026-12-24. The report records the owner confirmation. The locally captured browser and font observations above are from Windows.
- GitHub CI passed on [PR #10](https://github.com/ce13ry/unwash/pull/10) and again after merge to main. The post-merge run passed all 47 tests and built the application. [PR CI](https://github.com/ce13ry/unwash/actions/runs/51566704504), [main CI](https://github.com/ce13ry/unwash/actions/runs/51566980800)

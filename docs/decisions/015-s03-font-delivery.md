# ADR-015: Self-host teaching fixture fonts

- **Status:** Accepted
- **Date:** 2026-12-24
- **Decision owner:** Project owner
- **Required by:** S03 implementation
- **Affected authority:** [Visual direction](../../features.md#5-visual--interaction-direction), [design system implementation](../../specs.md#10-design-system-implementation), and [S03](../../milestone.md#s03--design-foundation)

## Context

The current diagnostic names Inter in its CSS and loads no font asset. The teaching fixture needs stable glyphs for both Han scripts and readable Pinyin and Zhuyin on devices with different installed fonts. The size and coverage of the eventual curriculum are still open. S03 can measure a bounded fixture before S04 makes a delivery choice for published content.

## Decision

Use same-origin Inter WOFF2 and Noto Serif CJK SC and TC Regular WOFF2 subsets for the local teaching fixture. Use the Taiwan face as the Traditional reference for the fixture. Select Han faces by script and select the pronunciation face by notation. Display fallback text while faces load and keep system stacks usable when they fail. Keep fixture assets outside the production build. Pin source releases and record original copyright notices, licenses, subset commands and character inputs. Check any Reserved Font Names for the chosen source and rename modified fonts where the OFL requires it. See the [Inter license](https://github.com/rsms/inter/blob/master/LICENSE.txt), [Noto Serif CJK license](https://github.com/notofonts/noto-cjk/blob/main/Serif/LICENSE), and [OFL guidance](https://openfontlicense.org/ofl-faq/).

## Options considered

| Option                    | Advantages                                                                                      | Costs and trade-offs                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Self-host bounded subsets | Stable glyph reference and same-origin loading. Can test the two script variants independently. | Keep a reproducible subset and license record. Measure cold requests and fallback behavior.    |
| System fonts only         | Zero font transfer and minimal setup.                                                           | Glyphs, serif availability, and Bopomofo coverage vary with browser and installed fonts.       |
| Hosted font service       | Ready-made subsets and simplified asset upkeep.                                                 | Adds browser requests to another origin and makes font loading depend on service availability. |

## Consequences

The implementation must account for both the first render and the post-swap layout. Native clients may choose platform equivalents. Expanding the subset or serving Chinese fonts on product pages requires coverage and bandwidth evidence with curriculum in S04.

## Validation and acceptance evidence

- Pinned source versions, subset inputs, and license notices are recorded with the fixture. The WOFF2 response bodies total 144.2 KiB per cold case against the 150 KiB budget. See the [font provenance](../../apps/web/src/fixtures/s03/fonts/README.md).
- The S03 report records the regional glyph comparison, Pinyin and Zhuyin checks, Windows font resolution, and the owner's passing device review. See the [verification report](../evidence/s03/verification.md).
- The project owner approved the S03 contract and font approach on 2026-12-24. The [closeout review](../reviews/s03-closeout.md) records acceptance.

## Reversal or migration path

Change the web font declarations and assets and rerun layout, glyph and loading checks. Character text, track IDs, pronunciation strings and primitive inputs can continue to use their existing representations.

## Follow-ups

- [x] Link the implementation and verification report.
- [x] Record the approved decision in the register.
- [ ] Reassess production coverage and transfer with S04 curriculum evidence.

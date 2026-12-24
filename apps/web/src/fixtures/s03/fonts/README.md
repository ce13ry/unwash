# S03 fixture fonts

`build_subsets.py` creates the three WOFF2 files for the local fixture. Inter covers English UI and Pinyin. Noto Serif CJK SC and TC supply the featured Han glyphs. The TC subset also supplies Bopomofo and tone marks. All three modified families use the `Unwash` prefix in their names. The font files keep the original copyright and license records.

| Source file                  | Release and download                                                                                                                               | SHA-256                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `InterVariable.woff2`        | [Inter v4.1](https://raw.githubusercontent.com/rsms/inter/v4.1/docs/font-files/InterVariable.woff2)                                                | `693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3` |
| `NotoSerifCJKsc-Regular.otf` | [Noto Serif CJK 2.003 SC](https://raw.githubusercontent.com/notofonts/noto-cjk/Serif2.003/Serif/OTF/SimplifiedChinese/NotoSerifCJKsc-Regular.otf)  | `2a2eae2628df83556c54018c41e20fa532c1b862c5256ae8b3f23feb918d12ca` |
| `NotoSerifCJKtc-Regular.otf` | [Noto Serif CJK 2.003 TC](https://raw.githubusercontent.com/notofonts/noto-cjk/Serif2.003/Serif/OTF/TraditionalChinese/NotoSerifCJKtc-Regular.otf) | `234301038e76e7c35c43113785024700c4e4fe7bdce1d1fbbc42fca7e6683798` |

Download the three sources into one scratch directory. From the repository root, use Python 3.12 with `fonttools[woff]==4.61.1` and `brotli==1.2.0` installed in a virtual environment, then run `python apps/web/src/fixtures/s03/fonts/build_subsets.py <scratch-directory>`. The script defines the glyph inventory and validates required characters against the source faces. Keep the CSS `unicode-range` declarations in sync if the Han inventory changes. Routine web builds use the checked-in WOFF2 files.

Inter copyright (c) 2016 The Inter Project Authors. [Inter OFL 1.1](./Inter-OFL.txt)

Noto Serif CJK copyright © 2017–2024 Adobe. [Noto Serif CJK OFL 1.1](./Noto-OFL.txt)

# S04 curriculum review fonts

The four WOFF2 files are same-origin subsets generated from the pinned Inter v4.1 and Noto Serif CJK 2.003 files in the [S03 font provenance](../../s03/fonts/README.md). That record contains the original copyright and [Inter license](../../s03/fonts/Inter-OFL.txt) and [Noto license](../../s03/fonts/Noto-OFL.txt). The subsets keep the copyright and license naming records and use new family names.

Run this command with Python 3.12, `fonttools[woff]==4.61.1` and `brotli==1.2.0` after updating reviewed curriculum text:

```powershell
python apps/web/src/fixtures/s04/fonts/build_subsets.py <directory-with-pinned-sources>
```

The script checks the three upstream hashes and coverage before generating the faces. Inter covers the UI and Pinyin, SC and TC cover each track's Han and punctuation, and the Bopomofo face covers Zhuyin symbols and tone marks. The current cold sums based on file sizes are 67,432 bytes for Simplified/Pinyin, 76,628 bytes for Traditional/Pinyin, and 83,956 bytes for Traditional/Zhuyin. Browser checks measure actual WOFF2 responses and exercise fallback. The review HTML and its subsets are local development assets.

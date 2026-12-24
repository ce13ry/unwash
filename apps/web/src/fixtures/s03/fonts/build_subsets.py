"""Build the fixture WOFF2 files from the pinned upstream files in README.md."""

from pathlib import Path
from sys import argv

from fontTools import subset
from fontTools.ttLib import TTFont


def write_subset(source, destination, name, codepoints, required):
    font = TTFont(source, recalcTimestamp=False)
    available = font.getBestCmap()
    missing = sorted(set(map(ord, required)) - available.keys())
    if missing:
        raise ValueError(f"Missing fixture glyphs in {source.name}: {missing}")

    options = subset.Options()
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17, 25]
    options.recalc_timestamp = False
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(font)

    # Give each modified family its own names while retaining copyright and license data.
    names = font["name"]
    for record in list(names.names):
        family = name.replace(" ", "")
        replacements = {1: name, 3: f"{family}-{record.platformID}", 4: name,
                        6: family, 16: name, 25: family}
        if record.nameID in replacements:
            names.setName(replacements[record.nameID], record.nameID, record.platformID,
                          record.platEncID, record.langID)

    font.flavor = "woff2"
    font.save(destination)


sources = Path(argv[1])
output = Path(__file__).parent
pinyin = "āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü"
simplified = "汉字语好水平考试骨"
traditional = "漢字語好水平考試骨媽"
zhuyin = "ㄏㄢˋㄗㄩˇㄠㄕㄨㄟㄆㄧㄥˊㄎㄇㄚ˙"
latin = set(range(0x20, 0x250)) | set(range(0x300, 0x370)) | set(map(ord, "’…✓×"))
phonetic = set(range(0x3105, 0x3130)) | set(range(0x31A0, 0x31C0)) | set(map(ord, "ˇˊˋ˙"))

write_subset(sources / "InterVariable.woff2", output / "unwash-inter-latin.woff2",
             "Unwash Inter", latin, pinyin + "’…✓×")
write_subset(sources / "NotoSerifCJKsc-Regular.otf", output / "unwash-noto-serif-sc.woff2",
             "Unwash Noto Serif SC", set(map(ord, simplified)), simplified)
write_subset(sources / "NotoSerifCJKtc-Regular.otf", output / "unwash-noto-serif-tc.woff2",
             "Unwash Noto Serif TC", set(map(ord, traditional)) | phonetic, traditional + zhuyin)

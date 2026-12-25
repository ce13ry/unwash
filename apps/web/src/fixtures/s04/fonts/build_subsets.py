"""Build the S04 review fonts from the pinned S03 upstream sources."""

import hashlib
import json
from pathlib import Path
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

output = Path(__file__).resolve().parent
root = output.parents[5]
source = Path(sys.argv[1])
expected = {
    "InterVariable.woff2": "693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3",
    "NotoSerifCJKsc-Regular.otf": "2a2eae2628df83556c54018c41e20fa532c1b862c5256ae8b3f23feb918d12ca",
    "NotoSerifCJKtc-Regular.otf": "234301038e76e7c35c43113785024700c4e4fe7bdce1d1fbbc42fca7e6683798",
}


def write_face(filename, output_name, family, characters):
    original = source / filename
    if hashlib.sha256(original.read_bytes()).hexdigest() != expected[filename]:
        raise ValueError(f"Source hash mismatch for {filename}")
    font = TTFont(original, recalcTimestamp=False)
    codepoints = set(map(ord, characters))
    missing = codepoints - font.getBestCmap().keys()
    if missing:
        raise ValueError(f"Missing coverage in {filename}: {sorted(missing)}")
    options = subset.Options()
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17, 25]
    options.recalc_timestamp = False
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(font)
    names = font["name"]
    postscript = family.replace(" ", "")
    for record in list(names.names):
        replacements = {1: family, 3: postscript, 4: family, 6: postscript,
                        16: family, 25: postscript}
        if record.nameID in replacements:
            names.setName(replacements[record.nameID], record.nameID, record.platformID,
                          record.platEncID, record.langID)
    font.flavor = "woff2"
    destination = output / output_name
    font.save(destination)
    print(f"{output_name}: {len(codepoints)} code points, {destination.stat().st_size} bytes")


def inventory(script):
    release = root / "curriculum" / "releases" / f"mandarin-{script}" / "s04-transit-v1"
    items = []
    notations = []
    for name, field in [("characters", "glyph"), ("compounds", "text"), ("sentences", "text")]:
        rows = json.loads((release / f"{name}.json").read_text(encoding="utf8"))
        items.extend(row[field] for row in rows)
        if name == "compounds":
            notations.extend(rows)
    notations.extend(json.loads((release / "readings.json").read_text(encoding="utf8")))
    return "".join(items), notations


sc, sc_notation = inventory("simplified")
tc, tc_notation = inventory("traditional")
notation = sc_notation + tc_notation
latin = "".join(map(chr, range(0x20, 0x7F))) + "‘’“”–—…·"
write_face("InterVariable.woff2", "review-latin.woff2", "Unwash Review Inter",
           latin + "".join(row["pinyin"] for row in notation))
write_face("NotoSerifCJKsc-Regular.otf", "review-sc.woff2", "Unwash Review SC", sc)
write_face("NotoSerifCJKtc-Regular.otf", "review-tc.woff2", "Unwash Review TC", tc)
write_face("NotoSerifCJKtc-Regular.otf", "review-zhuyin.woff2", "Unwash Review Zhuyin",
           "".join(row["zhuyin"] for row in notation))


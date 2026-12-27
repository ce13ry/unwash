"""Extract the pinned HSK 3.0 reading inventory to a private local JSON file."""

import argparse
import hashlib
import json
import re
from pathlib import Path

from pypdf import PdfReader


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("syllabus", type=Path)
    parser.add_argument("output", type=Path, help="Local path outside the repository")
    args = parser.parse_args()
    edition = json.loads(
        Path(__file__).with_name("hsk-3-reading-edition.json").read_text(encoding="utf-8")
    )
    digest = hashlib.sha256(args.syllabus.read_bytes()).hexdigest()
    if digest != edition["sha256"]:
        parser.error("The PDF does not match the pinned syllabus edition.")

    pdf = PdfReader(args.syllabus)
    levels = {}
    seen = set()
    for band in edition["levels"]:
        text = "\n".join(
            pdf.pages[page - 1].extract_text()
            for page in range(band["firstPdfPage"], band["lastPdfPage"] + 1)
        )
        rows = re.findall(r"^\s*(\d+)\.[^\S\r\n]*(\S)[^\S\r\n]*$", text, re.M)
        glyphs = [glyph for _, glyph in rows]
        expected = list(range(1, band["required"] + 1))
        if [int(index) for index, _ in rows] != expected or len(set(glyphs)) != len(expected):
            parser.error(f"Unexpected entry numbers or duplicates at HSK {band['level']}.")
        if seen.intersection(glyphs):
            parser.error("A character appears in more than one HSK level.")
        levels[str(band["level"])] = glyphs
        seen.update(glyphs)
    args.output.write_text(
        json.dumps({"sha256": digest, "levels": levels}, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()

"""Build the two CJK supplement fonts that sit behind Noto Sans TC.

The bundled Noto Sans TC subset covers Traditional Chinese. It does not contain
about 28 % of the everyday Simplified Chinese characters or 9 % of the Japanese
kanji (for example the second character of the most common Japanese "do not
repost" line), so those used to be drawn as empty boxes.

This script takes the matching Noto Sans JP and Noto Sans SC subsets, keeps only
the characters that Noto Sans TC lacks, and writes two small fonts:

    src-tauri/resources/fonts/LumarkSupplementJP-Regular.otf
    src-tauri/resources/fonts/LumarkSupplementSC-Regular.otf

Coverage target: JIS X 0208 plus the four 2010 joyo additions for Japanese,
GB 2312 for Simplified Chinese.

Usage (needs `pip install fonttools`; downloads about 13 MB from GitHub):

    python scripts/build-cjk-supplement.py

The result is committed. Run this again only to change the coverage. The files
are Modified Versions under the SIL Open Font License 1.1, so they carry their
own family name instead of a reserved one.
"""

from __future__ import annotations

import hashlib
import io
import sys
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

FONT_DIR = Path(__file__).resolve().parent.parent / "src-tauri" / "resources" / "fonts"
BASE = FONT_DIR / "NotoSansTC-Regular.otf"
UPSTREAM = (
    "https://github.com/notofonts/noto-cjk/raw/"
    "165c01b46ea533872e002e0785ff17e44f6d97d8/Sans/SubsetOTF"
)
SOURCES = {
    "JP": "dff723ba59d57d136764a04b9b2d03205544f7cd785a711442d6d2d085ac5073",
    "SC": "faa6c9df652116dde789d351359f3d7e5d2285a2b2a1f04a2d7244df706d5ea9",
}


def decode_table(encoding: str, leads: range, trails: range) -> set[int]:
    """Every single code point a two-byte legacy charset can express."""
    found: set[int] = set()
    for lead in leads:
        for trail in trails:
            try:
                text = bytes([lead, trail]).decode(encoding)
            except UnicodeDecodeError:
                continue
            if len(text) == 1:
                found.add(ord(text))
    return found


def wanted_characters() -> dict[str, set[int]]:
    jis = decode_table("shift_jis", range(0x81, 0xEB), range(0x40, 0xFD))
    joyo_2010 = {0x20B9F, 0x525D, 0x5861, 0x9830}
    gb = decode_table("gb2312", range(0xA1, 0xF8), range(0xA1, 0xFF))
    return {"JP": jis | joyo_2010, "SC": gb}


def fetch(region: str, expected: str) -> bytes:
    name = f"NotoSans{region}-Regular.otf"
    with urllib.request.urlopen(f"{UPSTREAM}/{region}/{name}") as response:
        data = response.read()
    actual = hashlib.sha256(data).hexdigest()
    if actual != expected:
        sys.exit(f"{name}: SHA-256 {actual} is not the pinned {expected}")
    return data


def build(region: str, source: bytes, characters: set[int]) -> None:
    options = subset.Options()
    options.layout_features = []  # the engine shapes nothing, so drop GSUB/GPOS
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.hinting = False
    options.desubroutinize = False
    options.drop_tables += ["VORG", "vhea", "vmtx", "BASE", "DSIG"]
    font = subset.load_font(io.BytesIO(source), options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=characters)
    subsetter.subset(font)

    family = f"Lumark Supplement {region}"
    postscript = f"LumarkSupplement{region}-Regular"
    names = {1: family, 2: "Regular", 3: f"{postscript};noto-cjk 2.004", 4: family, 6: postscript}
    keep = {0, 5, 13, 14}
    table = font["name"]
    table.names = [record for record in table.names if record.nameID in keep]
    for name_id, value in names.items():
        table.setName(value, name_id, 3, 1, 0x409)
    cff = font["CFF "].cff
    cff.fontNames = [postscript]
    top = cff.topDictIndex[0]
    top.FullName, top.FamilyName = family, family

    font["head"].modified = font["head"].created  # reproducible bytes
    font.recalcTimestamp = False
    out = FONT_DIR / f"{postscript}.otf"
    font.save(out)
    digest = hashlib.sha256(out.read_bytes()).hexdigest()
    print(f"{out.name}: {len(characters)} characters, {out.stat().st_size} bytes, {digest}")


def main() -> None:
    covered = set(TTFont(BASE).getBestCmap())
    wanted = wanted_characters()
    for region, digest in SOURCES.items():
        source = fetch(region, digest)
        available = set(TTFont(io.BytesIO(source)).getBestCmap())
        missing = (wanted[region] - covered) & available
        build(region, source, missing)
        covered |= missing


if __name__ == "__main__":
    main()

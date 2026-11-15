"""Repair double-encoded (mojibake) UTF-8 source files.

Corruption chain: original UTF-8 bytes -> decoded as CP1252 -> re-encoded as UTF-8.
Repair: utf8-decode -> cp1252-encode (back to original bytes) -> utf8-decode.

CP1252 leaves 5 bytes undefined (0x81,0x8D,0x8F,0x90,0x9D); the corruption
mapped them to U+0081/U+008D/U+008F/U+0090/U+009D. A custom error handler
maps those back to their original byte values.

Usage: python scripts/fix_mojibake.py [--write] <file> [<file> ...]
"""
import codecs
import sys

UNDEFINED_CP1252 = {0x81, 0x8D, 0x8F, 0x90, 0x9D}


def _cp1252_ext_handler(exc):
    out = []
    for ch in exc.object[exc.start : exc.end]:
        o = ord(ch)
        if o in UNDEFINED_CP1252:
            out.append(bytes([o]))
        else:
            raise exc
    return (b"".join(out), exc.end)


codecs.register_error("cp1252_ext", _cp1252_ext_handler)


def repair_text(text: str) -> str:
    """Return the de-mojibaked text."""
    original_bytes = text.encode("cp1252", "cp1252_ext")
    return original_bytes.decode("utf-8")


def repair_file(path: str, write: bool = False):
    with open(path, "rb") as f:
        raw = f.read()
    bom = raw.startswith(b"\xef\xbb\xbf")
    body = raw[3:] if bom else raw
    text = body.decode("utf-8")
    fixed = repair_text(text)
    if fixed == text:
        return None
    if write:
        out = fixed.encode("utf-8")
        if bom:
            out = b"\xef\xbb\xbf" + out
        with open(path, "wb") as f:
            f.write(out)
    return fixed


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--write"]
    write = "--write" in sys.argv
    for p in args:
        res = repair_file(p, write=write)
        if res is None:
            print(f"unchanged  {p}")
        else:
            print(f"{'FIXED' if write else 'would fix'}  {p}")

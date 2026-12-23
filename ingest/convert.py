"""Convert protocol files (docx, pdf, rtf, xlsx, images) to text and page images for AI reading.

Usage: python -I ingest/convert.py OUTPUT_DIR FILE [FILE ...]
Needs: python-docx pymupdf striprtf openpyxl pillow pillow-heif
"""
import sys
from pathlib import Path

MIN_CHARS_PER_PAGE = 100  # below this a PDF page is treated as a scan


def docx_text(path):
    # Walk the XML in order so tables stay in place and text boxes, headers and footers are kept.
    import docx
    from docx.oxml.ns import qn
    d = docx.Document(str(path))

    def ptext(p):
        out = []
        for n in p.iter():
            if n.tag == qn("w:t"):
                out.append(n.text or "")
            elif n.tag in (qn("w:tab"), qn("w:br")):
                out.append(" ")
        return "".join(out).strip()

    def walk(el, out):
        for c in el:
            if c.tag == qn("w:p"):
                t = ptext(c)
                if t:
                    out.append(t)
            elif c.tag == qn("w:tbl"):
                for r in c.iter(qn("w:tr")):
                    cells = [" / ".join(filter(None, (ptext(p) for p in tc.iter(qn("w:p"))))) for tc in r.iter(qn("w:tc"))]
                    out.append(" | ".join(cells))
            elif c.tag in (qn("w:sdt"), qn("w:sdtContent")):
                walk(c, out)
        return out

    out = walk(d.element.body, [])
    for s in d.sections:
        for part in (s.header, s.footer):
            out += [f"[header/footer] {t}" for t in walk(part._element, [])]
    return "\n".join(out)


def xlsx_text(path):
    import openpyxl
    out = []
    for ws in openpyxl.load_workbook(str(path), data_only=True):
        out.append(f"=== sheet: {ws.title} ({ws.sheet_state})")
        for row in ws.iter_rows():
            vals = [f"{c.coordinate}={c.value}" for c in row if c.value is not None]
            if vals:
                out.append(" | ".join(vals))
    return "\n".join(out)


def convert(path, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    ext, text, images = path.suffix.lower(), "", 0
    if ext == ".docx":
        text = docx_text(path)
    elif ext == ".xlsx":
        text = xlsx_text(path)
    elif ext == ".rtf":
        from striprtf.striprtf import rtf_to_text
        text = rtf_to_text(path.read_text(encoding="cp1252", errors="replace"), errors="ignore")
    elif ext == ".pdf":
        import pymupdf
        parts = []
        for i, page in enumerate(pymupdf.open(str(path)), 1):
            t = page.get_text(sort=True)
            parts.append(f"--- page {i} ---\n{t}")
            if len(t.strip()) < MIN_CHARS_PER_PAGE:
                page.get_pixmap(dpi=130).save(str(out_dir / f"page-{i:02}.png"))
                images += 1
        text = "\n".join(parts)
    elif ext in (".heic", ".jpg", ".jpeg", ".png"):
        from PIL import Image, ImageOps
        if ext == ".heic":
            import pillow_heif
            pillow_heif.register_heif_opener()
        im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
        im.thumbnail((2000, 2000))
        im.save(out_dir / "page-01.png")
        images = 1
    else:
        raise ValueError(f"unsupported file type {ext}")
    (out_dir / "text.txt").write_text(text, encoding="utf-8")
    return len(text), images


if __name__ == "__main__":
    out = Path(sys.argv[1])
    for f in map(Path, sys.argv[2:]):
        chars, images = convert(f, out / f.stem.strip())
        note = "  <-- NOTHING READABLE" if chars < 100 and not images else ""
        print(f"{chars:>7} chars {images:>3} images  {f.name}{note}")

"""Shared Poppler and Tesseract operations for CV extraction and benchmarks."""

from dataclasses import dataclass
import os
import re
import subprocess
import unicodedata
from xml.etree import ElementTree

XML_CONTROL_CHARACTERS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]")


def clean_pdf_controls(text):
    # Some PDF font maps return nonprinting glyphs that XML cannot represent.
    return XML_CONTROL_CHARACTERS.sub(" ", text)


def command(*args, env=None):
    return subprocess.run([str(arg) for arg in args], check=True, capture_output=True, text=True, env=env).stdout


def tokens(text):
    return re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", text).casefold())


def poppler(path, expected_pages):
    pages = command("pdftotext", path, "-").split("\f")
    if pages and not pages[-1]:
        pages.pop()
    if len(pages) != expected_pages:
        raise ValueError(f"{path.name}: expected {expected_pages} PDF pages, got {len(pages)}")
    return [clean_pdf_controls(page).strip() for page in pages]


@dataclass
class TextBlock:
    left: float
    right: float
    top: float
    bottom: float
    text: str


@dataclass
class PageLayout:
    width: float
    height: float
    blocks: list[TextBlock]
    lines: list[tuple[float, float, float, float]]


def two_column_text(blocks, width):
    text_blocks = [block for block in blocks if tokens(block.text)]
    starts = sorted({block.left for block in text_blocks})
    gaps = [(right - left, (left + right) / 2) for left, right in zip(starts, starts[1:])]
    gap, split = max(gaps, default=(0, 0))
    if gap < width * .22:
        return None
    left = [block for block in text_blocks if block.left < split]
    right = [block for block in text_blocks if block.left >= split]
    if len(left) < 4 or len(right) < 4 or sum(len(tokens(block.text)) for block in right) < 10:
        return None
    right_top = min(block.top for block in right)
    right_bottom = max(block.bottom for block in right)
    shared_rows = [block for block in left if block.bottom >= right_top and block.top <= right_bottom]
    if len(shared_rows) < 3:
        return None
    margin = width * .05
    for block in left:
        neighbors = [other for other in right if block.bottom + margin >= other.top and block.top - margin <= other.bottom]
        if neighbors:
            if block.right + 12 > min(other.left for other in neighbors):
                return None
    first_left = min(block.top for block in left)
    left = sorted((block for block in blocks if block.left < split), key=lambda b: b.top)
    right = sorted((block for block in blocks if block.left >= split), key=lambda b: b.top)
    # A main-column introduction can sit above the sidebar or alongside its name line.
    lead = 0
    for block in right:
        if block.bottom > first_left and not (
            lead == 0 and block.top + 6 < first_left and block.bottom <= first_left + width * .12
        ):
            break
        lead += 1
    return "\n\n".join(block.text for block in right[:lead] + left + right[lead:])


def poppler_layout(path):
    namespace = {"h": "http://www.w3.org/1999/xhtml"}
    document = ElementTree.fromstring(clean_pdf_controls(command("pdftotext", "-bbox-layout", path, "-")))
    output = []
    for page in document.findall(".//h:page", namespace):
        blocks, line_bounds = [], []
        for block in page.findall(".//h:block", namespace):
            lines = []
            for line in block.findall("h:line", namespace):
                lines.append(" ".join(word.text or "" for word in line.findall("h:word", namespace)))
                line_bounds.append(tuple(float(line.get(key)) for key in ("xMin", "yMin", "xMax", "yMax")))
            blocks.append(TextBlock(*(float(block.get(attr)) for attr in ("xMin", "xMax", "yMin", "yMax")),
                                    "\n".join(lines)))
        output.append(PageLayout(float(page.get("width")), float(page.get("height")), blocks, line_bounds))
    return output


def poppler_columns(path):
    return [two_column_text(page.blocks, page.width) for page in poppler_layout(path)]


def deskew_image(path):
    """Choose a small rotation that strengthens horizontal text lines."""
    import numpy as np
    from PIL import Image, ImageOps

    resampling = getattr(Image, "Resampling", Image)
    with Image.open(path) as source:
        original = source.convert("L")
    preview = original.copy()
    preview.thumbnail((620, 620))
    width, height = preview.size
    preview = preview.crop((int(width * .075), int(height * .075), int(width * .925), int(height * .925)))
    darkness = ImageOps.invert(ImageOps.autocontrast(preview, cutoff=1))
    ink = darkness.point(lambda value: 255 if value > 110 else 0)

    def line_score(angle):
        rotated = ink.rotate(angle, resample=resampling.BILINEAR, fillcolor=0)
        rows = np.asarray(rotated, dtype=np.float32).mean(axis=1)
        return float(np.square(np.diff(rows)).mean())

    candidates = [(line_score(i / 2), i / 2) for i in range(-10, 11)]
    baseline = candidates[10][0]
    best, angle = max(candidates)
    if abs(angle) >= .5 and best > baseline * 1.12:
        original.rotate(angle, resample=resampling.BICUBIC, fillcolor=255).save(path)
        return angle
    return 0.0


def render_page(path, page_number, scratch, dpi=200):
    output = scratch / "page"
    command("pdftoppm", "-singlefile", "-gray", "-png", "-r", dpi,
            "-f", page_number, "-l", page_number, path, output)
    return output.with_suffix(".png")


def recognize(image, language, *formats, psm="3"):
    return command("tesseract", image, "stdout", "-l", language, "--psm", psm, *formats,
                   env={**os.environ, "OMP_THREAD_LIMIT": "2"})


def tesseract(path, page_number, scratch, deskew=False, language="fra+eng"):
    image = render_page(path, page_number, scratch)
    if deskew:
        deskew_image(image)
    return recognize(image, language).strip()

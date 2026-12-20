"""Extract the selectable and scanned text of an uploaded CV."""

import argparse
from collections import Counter
import csv
import io
from itertools import groupby
import json
import math
from pathlib import Path
from subprocess import CalledProcessError
from xml.etree import ElementTree

from ocr_primitives import (
    TextBlock, clean_pdf_controls, command, deskew_image, poppler, poppler_layout, recognize, render_page,
    tesseract, tokens, two_column_text,
)

MAX_RASTER_PIXELS = 16_000_000
PROBE_DPI = 72


def image_regions(pdf, number, layout):
    """Locate substantial images in Poppler's top-down page coordinates."""
    xml = command("pdftohtml", "-xml", "-stdout", "-zoom", "1", "-f", number, "-l", number, pdf)
    page = ElementTree.fromstring(clean_pdf_controls(xml)).find("page")
    width, height = float(page.get("width")), float(page.get("height"))
    regions = []
    for image in page.findall("image"):
        x, y, w, h = (float(image.get(key)) for key in ("left", "top", "width", "height"))
        left, right = max(0, x) / width, min(width, x + w) / width
        top, bottom = max(0, y) / height, min(height, y + h) / height
        if right - left >= 40 / layout.width and bottom - top >= 12 / layout.height:
            if (right - left) * (bottom - top) >= .005:
                regions.append((left, top, right, bottom))
    return regions


def word_bounds(word):
    return tuple(int(word[key]) for key in ("left", "top", "width", "height"))


def recognize_line(path, words, language):
    text = [word["text"] for word in words]
    if len(words) >= 4 and text[0] == "|" and text[1][0].islower():
        from PIL import Image, ImageOps

        bounds = [word_bounds(word) for word in words]
        if bounds[0][3] <= max(h for _, _, _, h in bounds[1:]) + 2:
            left = min(l for l, _, _, _ in bounds)
            top = min(t for _, t, _, _ in bounds)
            right = max(l + w for l, _, w, _ in bounds)
            bottom = max(t + h for _, t, _, h in bounds)
            with Image.open(path) as page:
                line = ImageOps.expand(page.crop((left, top, right, bottom)), border=14, fill=255)
            # A second read of the line can distinguish I from a thin vertical mark.
            retry = path.with_name("line.png")
            resampling = getattr(Image, "Resampling", Image)
            line.resize((line.width * 2, line.height), resampling.BICUBIC).save(retry)
            retry_words = recognize(retry, language, psm="7").split()
            if retry_words and retry_words[0] == "I" and (
                [word.casefold() for word in retry_words[1:]] == [word.casefold() for word in text[1:]]
            ):
                text[0] = "I"
    return " ".join(text)


def mask_selectable(image, layout, padding):
    from PIL import ImageDraw

    scale_x, scale_y = image.width / layout.width, image.height / layout.height
    draw = ImageDraw.Draw(image)
    for left, top, right, bottom in layout.lines:
        draw.rectangle((left * scale_x - padding, top * scale_y - padding,
                        right * scale_x + padding, bottom * scale_y + padding), fill=255)


def pixel_box(region, width, height):
    left, top, right, bottom = region
    return math.floor(left * width), math.floor(top * height), math.ceil(right * width), math.ceil(bottom * height)


def outlined_regions(pdf, number, layout, scratch, images):
    """Find text-like bands outside the selectable layer before running OCR."""
    from PIL import Image, ImageDraw

    path = render_page(pdf, number, scratch, dpi=PROBE_DPI)
    with Image.open(path) as rendered:
        preview = rendered.convert("L")
    mask_selectable(preview, layout, padding=2)
    draw = ImageDraw.Draw(preview)
    for region in images:
        draw.rectangle(pixel_box(region, preview.width, preview.height), fill=255)
    uncovered = preview.point(lambda grey: 255 if grey < 210 else 0)
    bounds = uncovered.getbbox()
    if not bounds or bounds[2] - bounds[0] < 40 or bounds[3] - bounds[1] < 4:
        return []

    import numpy as np

    ink = np.asarray(uncovered) != 0
    height, width = ink.shape
    rows = np.flatnonzero(ink.sum(axis=1) >= 4)
    regions = []
    for band in np.split(rows, np.flatnonzero(np.diff(rows) > 2) + 1):
        if not band.size:
            continue
        top, bottom = int(band[0]), int(band[-1]) + 1
        if not 4 <= bottom - top <= 28:
            continue
        columns = np.flatnonzero(ink[top:bottom].any(axis=0))
        left, right = int(columns[0]), int(columns[-1]) + 1
        # A separator or solid graphic has little horizontal whitespace between strokes.
        if right - left >= 40 and np.count_nonzero(np.diff(columns) > 2) >= 4:
            regions.append((max(0, left - 3) / width, max(0, top - 2) / height,
                            min(width, right + 3) / width, min(height, bottom + 2) / height))
    return regions


def recognize_regions(pdf, number, layout, regions, scratch, language):
    from PIL import Image, ImageOps

    # Keep the regions that need OCR and erase any selectable lines that overlap.
    path = render_page(pdf, number, scratch)
    with Image.open(path) as rendered:
        original = rendered.convert("L")
    width, height = original.size
    masked = Image.new("L", original.size, 255)
    for region in regions:
        box = pixel_box(region, width, height)
        masked.paste(original.crop(box), box)
    mask_selectable(masked, layout, padding=3)

    ink = masked.point(lambda grey: 255 if grey < 215 else 0).getbbox()
    if not ink:
        return []
    left, top = ink[:2]
    # The border helps Tesseract segment content that touches the crop.
    crop = ImageOps.expand(masked.crop(ink), border=20, fill=255)
    crop.save(path, dpi=(200, 200))
    angle = math.radians(deskew_image(path))
    cx, cy = crop.width / 2, crop.height / 2
    sin, cos = math.sin(angle), math.cos(angle)

    def page_point(x, y):
        dx, dy = x - cx, y - cy
        return ((cx + dx * cos - dy * sin + left - 20) * layout.width / width,
                (cy + dx * sin + dy * cos + top - 20) * layout.height / height)

    # TSV gives the OCR blocks positions for inserting them among native blocks.
    data = csv.DictReader(io.StringIO(recognize(path, language, "tsv")), delimiter="\t", quoting=csv.QUOTE_NONE)
    words = (row for row in data if row["level"] == "5" and row["text"].strip())
    blocks = []
    for _, block in groupby(words, key=lambda row: row["block_num"]):
        lines, corners = [], []
        for _, line in groupby(block, key=lambda row: (row["par_num"], row["line_num"])):
            line_words = list(line)
            for word in line_words:
                l, t, w, h = word_bounds(word)
                corners.extend(page_point(x, y) for x, y in ((l, t), (l+w, t), (l, t+h), (l+w, t+h)))
            lines.append(recognize_line(path, line_words, language))
        text = "\n".join(lines)
        if tokens(text):
            xs, ys = zip(*corners)
            blocks.append(TextBlock(min(xs), max(xs), min(ys), max(ys), text))
    return blocks


def merge_text(text, layout, ocr_blocks):
    if not ocr_blocks:
        return text
    # Keep Poppler's text intact when all new content sits before or after it.
    ocr_text = "\n\n".join(block.text for block in ocr_blocks)
    if not layout.blocks or max(block.bottom for block in ocr_blocks) <= min(b.top for b in layout.blocks):
        return f"{ocr_text}\n\n{text}"
    if min(block.top for block in ocr_blocks) >= max(b.bottom for b in layout.blocks):
        return f"{text}\n\n{ocr_text}"
    blocks = layout.blocks + ocr_blocks
    return (two_column_text(blocks, layout.width)
            or "\n\n".join(b.text for b in sorted(blocks, key=lambda b: (b.top, b.left))))


def preserves_column_text(original, ordered):
    native_words, ordered_words = Counter(original.split()), Counter(ordered.split())
    if native_words == ordered_words:
        return True
    missing = list((native_words - ordered_words).elements())
    added = list((ordered_words - native_words).elements())
    # Poppler may split two letters of the same letter-spaced heading in only one output.
    return (all(word.isalpha() and word.isupper() and len(word) <= 2 for word in missing + added)
            and Counter("".join(missing)) == Counter("".join(added)))


def extract(pdf, page_count, language):
    pages = poppler(pdf, page_count)
    layouts = poppler_layout(pdf)
    if len(layouts) != page_count:
        raise ValueError("Poppler returned an unexpected page count")
    image_pages = set()
    if any(tokens(page) for page in pages):
        for line in command("pdfimages", "-list", pdf).splitlines()[2:]:
            fields = line.split()
            if fields and fields[0].isdigit() and fields[2] == "image":
                image_pages.add(int(fields[0]))
    for index, (page, layout) in enumerate(zip(pages, layouts)):
        number = index + 1
        selectable = bool(tokens(page))
        pixels = math.ceil(layout.width * 200 / 72) * math.ceil(layout.height * 200 / 72)
        if selectable:
            ordered = two_column_text(layout.blocks, layout.width)
            if ordered and preserves_column_text(page, ordered):
                pages[index] = ordered
            regions = image_regions(pdf, number, layout) if number in image_pages else []
            if pixels <= MAX_RASTER_PIXELS:
                regions += outlined_regions(pdf, number, layout, pdf.parent, regions)
            if not regions:
                continue
        if pixels > MAX_RASTER_PIXELS:
            raise ValueError("Page is too large to rasterize")
        if selectable:
            additions = recognize_regions(pdf, number, layout, regions, pdf.parent, language)
            pages[index] = merge_text(pages[index], layout, additions)
        else:
            pages[index] = tesseract(pdf, number, pdf.parent, deskew=True, language=language)
    return pages


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("pdf", type=Path)
    parser.add_argument("pages", type=int)
    parser.add_argument("language", choices=("eng", "fra+eng"))
    args = parser.parse_args()
    try:
        output = extract(args.pdf, args.pages, args.language)
    except (ValueError, ElementTree.ParseError):
        return 2
    except CalledProcessError as error:
        return 3 if error.cmd[0] == "tesseract" else 2
    print(json.dumps(output))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

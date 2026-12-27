"""PR 1 of the scanned-files plan: a file with no text says so, and quickly.

The real /ingest, the real conversion and the real page count; only Supabase
and Voyage are replaced (the `captured` fixture). On main 0352c01 a PDF whose
letters are drawn as shapes takes seconds a page to end with no text, a scan
stamped "Scanned with CamScanner" and a .docx or .pptx of pictures end "ready"
with a chunk of rubbish, and a PDF that ends in pictures has no page numbers.

Run from the repo root, with services/ingestion/requirements.txt installed:
    python -m pytest services/ingestion/tests -q
"""
import io
import os
import random
import re
import subprocess
import sys
import time
import zlib
from pathlib import Path

import pytest

os.environ.setdefault("INGESTION_TOKEN", "test-token")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import main  # noqa: E402
import pdf_bombs  # noqa: E402
from test_no_text_pages import PARAGRAPH, _ingest, _pdf, captured  # noqa: E402,F401

DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
STAMP = "Scanned with CamScanner"
FIXTURES = Path(__file__).resolve().parent / "fixtures"


@pytest.fixture
def converter(monkeypatch):
    """Counts the slow converter's runs in this process. (In the bounded child,
    on Linux, the time and the stored text speak instead.)"""
    runs = []
    real = main.MarkItDown.convert

    def counting(self, *a, **k):
        runs.append(1)
        return real(self, *a, **k)

    monkeypatch.setattr(main.MarkItDown, "convert", counting)
    monkeypatch.setattr(main, "_isolation_supported", lambda: False)
    return runs


def _ack(name, data, mime="application/pdf"):
    resp = _ingest(name, data, mime)
    assert resp.status_code == 200, resp.text
    ack = resp.json()
    return ack, (ack["pages_total"], ack["pages_no_text"], ack["chunk_count"])


def _no_text(seen, ack):
    """The state src/lib/material-text.ts reads as "No text"."""
    assert ack["status"] == "ready" and ack["chunk_count"] == 0
    assert seen["chunks"] == [] and seen["markdown"] == ""
    assert "embedded" not in seen, "Voyage was called"
    assert "error" not in seen


def drawn_letters(pages: int, shapes: int = 2025) -> bytes:
    """Pages whose letters are filled outlines, as a print shop's PDF has them."""
    rnd = random.Random(1)
    streams = []
    for _ in range(pages):
        ops = []
        for k in range(shapes):
            x, y = 40 + (k % 45) * 11, 760 - (k // 45) * 16
            ops.append(f"{x} {y} m")
            for _ in range(8):
                a = [rnd.random() * 8 for _ in range(6)]
                ops.append(" ".join(f"{(x if i % 2 == 0 else y) + v:.2f}" for i, v in enumerate(a)) + " c")
            ops.append("f")
        raw = "\n".join(ops).encode()
        streams.append((zlib.compress(raw, 1), True, len(raw)))
    return pdf_bombs._pdf(streams)


# --- (a) the first look -----------------------------------------------------

def test_plain_scan_skips_the_converter(captured, converter):
    ack, got = _ack("scan.pdf", _pdf(["IMAGE"] * 24))
    assert got == (24, 24, 0)
    _no_text(captured, ack)
    assert captured["pages_written"] == [("doc-1", (24, 24))]
    assert converter == []


def test_drawn_letters_finish_under_five_seconds(captured):
    # The whole request, in the bounded child where there is one. On main the
    # same six pages took 13 s in this image's Linux, 29 s on a slower machine.
    data = drawn_letters(6)
    _ack("warm.pdf", _pdf(["IMAGE"]))  # the first request starts the forkserver
    t = time.monotonic()
    ack, got = _ack("booklet.pdf", data)
    took = time.monotonic() - t
    assert got == (6, 6, 0)
    _no_text(captured, ack)
    assert took < 5, f"{took:.1f} s"


def test_one_page_with_text_is_enough_to_convert(captured, converter):
    ack, got = _ack("mixed.pdf", _pdf(["IMAGE"] * 5 + [PARAGRAPH]))
    assert got[:2] == (6, 5) and ack["chunk_count"] == 1
    assert converter == [1] and "Newton" in captured["markdown"]


@pytest.mark.parametrize("name", ["arabic-libreoffice.pdf", "arabic-weasyprint.pdf", "arabic-marks-weasyprint.pdf"])
def test_the_look_changes_nothing_for_a_text_pdf(name, monkeypatch):
    path = str(FIXTURES / name)
    looked = main._convert_path(path)
    monkeypatch.setattr(main, "_look_at_pdf", lambda p: None)
    assert looked == main._convert_path(path)


def test_look_never_raises():
    assert main._look_at_pdf(os.devnull) is None


def test_unnamed_glyphs_leave_it_to_the_converter(captured, converter, monkeypatch):
    """Characters pdfium cannot name may be letters to pdfminer: no skipping."""
    real = main.pypdfium2.PdfTextPage.get_text_range
    monkeypatch.setattr(main.pypdfium2.PdfTextPage, "get_text_range",
                        lambda self, *a, **k: "\ufffd" * len(real(self, *a, **k)))
    ack, got = _ack("odd.pdf", _pdf([PARAGRAPH]))
    assert converter == [1] and got == (1, 0, 1)


def _raw(ops: bytes, pages: int = 1) -> bytes:
    """Pages of these operators over a page-size picture (an inline image)."""
    data = b"q 612 0 0 792 0 0 cm BI /W 1 /H 1 /CS /G /BPC 8 ID \x80 EI Q " + ops
    return pdf_bombs._pdf([(data, False, len(data))] * pages)


@pytest.mark.parametrize("ops", [
    # pdfium gives the short ActualText in place of the lines it covers.
    b"/Figure << /ActualText (Slide 1) >> BDC BT /F1 11 Tf 72 700 Td (Newton wrote about force and motion) Tj ET EMC",
    # pdfium drops letters of zero width.
    b"/Figure << /ActualText (Lecture slide picture) >> BDC BT /F1 11 Tf 72 700 Td (Newton wrote about force and motion) Tj ET EMC",
    b"BT /F1 11 Tf 0 Tz 3 Tr 72 700 Td (Newton wrote about force and motion) Tj ET",
])
def test_text_only_pdfminer_sees_is_still_converted(captured, converter, ops):
    ack, got = _ack("odd.pdf", _raw(ops, 3))
    assert converter == [1] and got[:2] == (3, 0) and ack["chunk_count"] >= 1
    # Zero-width letters come out one to a line, on main too.
    assert "Newton" in "".join(captured["markdown"].split())


def test_a_page_count_that_lies_does_not_hide_pages(captured, converter):
    # /Count 1 over three pages: pdfium believes it, pdfminer walks them all.
    data = _pdf(["IMAGE", PARAGRAPH, PARAGRAPH]).replace(b"/Count 3", b"/Count 1")
    ack, got = _ack("count.pdf", data)
    assert got[:2] == (3, 1) and "Newton" in captured["markdown"]


def test_a_file_that_draws_nothing_takes_the_ordinary_road(captured, converter):
    ack, got = _ack("blank.pdf", _pdf([""]))
    assert converter == [1] and got == (1, 1, 0)


# --- (c) stamps -------------------------------------------------------------

@pytest.mark.parametrize("pages", [1, 2, 24])
def test_scanner_line_on_every_scan_is_no_text(captured, converter, pages):
    ack, got = _ack("cam.pdf", _pdf([f"IMAGE+{STAMP}"] * pages))
    assert got == (pages, pages, 0)
    _no_text(captured, ack)
    assert converter == []


def test_a_sellers_line_with_page_numbers_is_no_text(captured):
    ack, got = _ack("t.pdf", _pdf([f"IMAGE+Physics with Mr Karim, page {n}" for n in range(1, 7)]))
    assert got == (6, 6, 0)
    _no_text(captured, ack)


@pytest.mark.parametrize("line", [
    "Escaneado con CamScanner", "Scanned with Microsoft Lens",
    "Scanned with CamScanner www.camscanner.com", "Scanned with CamScanner Page 1",
])
def test_one_page_scan_with_an_apps_line_is_no_text(captured, line):
    _, got = _ack("one.pdf", _pdf([f"IMAGE+{line}"]))
    assert got == (1, 1, 0)


def test_page_n_of_total_is_a_page_number(captured):
    _, got = _ack("t.pdf", _pdf([f"IMAGE+Physics with Mr Karim {n} of 6" for n in range(1, 7)]))
    assert got == (6, 6, 0)


# Real work that repeats its words and changes its numbers, on a slide's
# full-page background picture. Losing one of these is worse than keeping a
# stamp.
@pytest.mark.parametrize("pages", [
    ["Solve for x: 2x + 5 = 11", "Solve for x: 3x + 5 = 14", "Solve for x: 4x + 5 = 17"],
    ["Multiply 7 by 8 = 56", "Multiply 7 by 9 = 63", "Multiply 7 by 10 = 70"],
    ["Convert 2 km to metres", "Convert 3 km to metres", "Convert 4 km to metres"],
    # These go up with the page, as a page number does.
    [f"Multiply 7 by {n}" for n in range(1, 11)],
    [f"Solve the equation x + 5 = {n}" for n in (9, 10, 11)],
    [f"Events of the year {n}" for n in range(1914, 1919)],
    [f"Simplify the fraction {n}/8" for n in (1, 2, 3)],
    ["Simplify the fraction 6/8", "Simplify the fraction 9/12", "Simplify the fraction 4/10"],
    ["Reaction rate table " + " ".join(str(n * k) for k in range(3, 60)) for n in (7, 11, 13)],
    [f"{STAMP} 12 15 18 21 24 27 30", f"{STAMP} 14 18 22 26 30 34", f"{STAMP} 5 10 15 20 25"],
    ["Newton first law"] * 2 + ["Newton third law"] * 2,
    ["Practice questions"] * 2 + ["", ""],
    ["Scanned using ultrasound"],
    ["Scanned with CamScanner homework three"],
])
def test_short_work_on_a_picture_is_left_alone(captured, pages):
    ack, got = _ack("cards.pdf", _pdf([f"IMAGE+{p}" if p else "IMAGE" for p in pages]))
    assert got[:2] == (len(pages), pages.count("")) and ack["chunk_count"] >= 1


def test_stamped_pages_count_in_a_mixed_file(captured):
    ack, got = _ack("half.pdf", _pdf([PARAGRAPH] + [f"IMAGE+{STAMP}"] * 3 + [PARAGRAPH]))
    assert got[:2] == (5, 3) and ack["chunk_count"] >= 1


def test_scan_with_a_real_text_layer_is_left_alone(captured):
    layer = [f"IMAGE+{PARAGRAPH} Exercise {w}." for w in ("one", "two", "three")]
    ack, got = _ack("ocr.pdf", _pdf(layer))
    assert got[:2] == (3, 0) and ack["chunk_count"] >= 1
    assert "Newton" in captured["chunks"][0]


def test_short_text_layers_that_differ_are_left_alone(captured):
    ack, got = _ack("cards.pdf", _pdf(["IMAGE+The mitochondrion", "IMAGE+The cell nucleus", "IMAGE+Photosynthesis"]))
    assert got[:2] == (3, 0) and ack["chunk_count"] >= 1


def test_a_repeated_title_in_a_real_deck_is_left_alone(captured):
    deck = ["IMAGE+Practice questions"] * 2 + [f"IMAGE+{PARAGRAPH} {w}" for w in ("alpha", "beta", "gamma")]
    _, got = _ack("deck.pdf", _pdf(deck))
    assert got[:2] == (5, 0)


def test_the_same_line_without_a_picture_is_left_alone(captured):
    ack, got = _ack("typed.pdf", _pdf(["Practice questions"] * 3))
    assert got[:2] == (3, 0) and ack["chunk_count"] >= 1


def _look(line, cover):
    return main.PageLook(len(line), True, True, line, cover)


def test_a_landscape_scan_on_a_portrait_page_keeps_its_stamp():
    line = "scannedwithcamscanner"
    assert main._stamped_pages([_look("num\xe9ris\xe9aveccamscanner", 1.0)]) == {0: 22}
    assert main._stamped_pages([_look(line, 0.4)]) == {0: 21}
    assert main._stamped_pages([_look(line, 0.1)]) == {}
    # Any other line needs a picture over half the page.
    assert main._stamped_pages([_look("physicswithmrkarim", 0.4)] * 3) == {}


# --- (b) pictures in Word and PowerPoint ------------------------------------

def _png() -> bytes:
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (40, 60), (90, 120, 160)).save(buf, "PNG")
    return buf.getvalue()


def _docx(pictures: int, text: str = "", alt: str = "", link: bool = False) -> bytes:
    import zipfile
    w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    pic = "".join(
        f'<w:p><w:r><w:drawing><wp:inline><wp:extent cx="900000" cy="900000"/><wp:docPr id="{i + 1}" name="Picture {i + 1}" descr="{alt}"/>'
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr>'
        '<pic:cNvPr id="0" name="p"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/></pic:blipFill><pic:spPr/>'
        "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>" for i in range(pictures))
    if link:
        pic = pic.replace("<w:p>", '<w:p><w:hyperlink r:id="rId2">').replace("</w:p>", "</w:hyperlink></w:p>")
    doc = (
        f'<?xml version="1.0"?><w:document xmlns:w="{w}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
        ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
        f' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>{pic}<w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:body></w:document>')
    pkg = "http://schemas.openxmlformats.org/package/2006"
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("[Content_Types].xml", f'<?xml version="1.0"?><Types xmlns="{pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="{DOCX}.main+xml"/></Types>')
        z.writestr("_rels/.rels", f'<?xml version="1.0"?><Relationships xmlns="{pkg}/relationships"><Relationship Id="rId1" Type="{rel}/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr("word/_rels/document.xml.rels", f'<?xml version="1.0"?><Relationships xmlns="{pkg}/relationships"><Relationship Id="rId1" Type="{rel}/image" Target="media/image1.png"/><Relationship Id="rId2" Type="{rel}/hyperlink" Target="https://www.example.com/lesson" TargetMode="External"/></Relationships>')
        z.writestr("word/document.xml", doc)
        z.writestr("word/media/image1.png", _png())
    return buf.getvalue()


def _pptx(titles: list[str], picture: bool = True, notes: bool = False, alt: str | None = None) -> bytes:
    from pptx import Presentation
    prs = Presentation()
    for title in titles:
        slide = prs.slides.add_slide(prs.slide_layouts[5])
        slide.shapes.title.text = title
        if picture:
            shape = slide.shapes.add_picture(io.BytesIO(_png()), 0, 0)
            if alt is not None:
                shape._element.nvPicPr.cNvPr.set("descr", alt)
        if notes:
            slide.notes_slide  # made, and left empty, as PowerPoint often does
    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()


AUTO_ALT = "A white paper with black text, AI-generated content may be incorrect."


@pytest.mark.parametrize("name,data,mime,placeholder", [
    ("pics.docx", _docx(4), DOCX, "data:image"),
    ("alt.docx", _docx(4, alt=AUTO_ALT), DOCX, "AI-generated"),
    ("pics.pptx", _pptx([""] * 4), PPTX, "Slide number"),
    ("alt.pptx", _pptx([""] * 4, alt=AUTO_ALT), PPTX, "AI-generated"),
    ("bracket.docx", _docx(3, alt="WhatsApp Image [page 1].jpeg"), DOCX, "WhatsApp"),
    ("link.docx", _docx(1, link=True), DOCX, "example.com"),
    ("notes.pptx", _pptx([""] * 4, notes=True), PPTX, "### Notes:"),
])
def test_pictures_only_office_file_has_no_text(captured, monkeypatch, name, data, mime, placeholder):
    # The converter really wrote the placeholder, and it really is 10 letters or
    # more: without the new rule this file is "Ready".
    raw = []
    real = main._has_no_text
    monkeypatch.setattr(main, "_has_no_text", lambda text, *a: (raw.append(text), real(text, *a))[1])
    ack, got = _ack(name, data, mime)
    assert placeholder in raw[0] and main._letters(raw[0]) >= main.MIN_PAGE_LETTERS
    assert got == (None, None, 0)
    _no_text(captured, ack)
    assert captured["pages_written"] == []


def test_short_title_slides_are_left_alone(captured):
    ack, _ = _ack("deck.pptx", _pptx(["Conclusion"]), PPTX)
    assert ack["chunk_count"] == 1
    # The stored text is MarkItDown's own, placeholders and all.
    assert "# Conclusion" in captured["markdown"] and re.search(r"!\[.*\]\(.*\.jpg\)", captured["markdown"])


@pytest.mark.parametrize("titles", [
    ["DNA"], ["F = ma", "v = d/t"], [f"{n} x {k} = {n * k}" for n in (2, 3) for k in range(1, 10)],
])
def test_very_short_or_numeric_slides_are_left_alone(captured, titles):
    ack, _ = _ack("deck.pptx", _pptx(titles), PPTX)
    assert ack["chunk_count"] == 1 and titles[-1] in captured["markdown"]


def test_a_worksheet_of_sums_with_a_picture_is_left_alone(captured):
    ack, _ = _ack("sums.docx", _docx(1, "2 x 3 = 6, 4 x 5 = 20"), DOCX)
    assert ack["chunk_count"] == 1 and "20" in captured["markdown"]


def test_picture_slides_with_slide_numbers_have_no_text():
    slides = "\n\n".join(f"<!-- Slide number: {n} -->\n\n![Picture {n}](Picture{n}.jpg)\n{n}" for n in range(1, 5))
    assert main._letters(slides) >= main.MIN_PAGE_LETTERS
    assert main._has_no_text(slides, None, "Deck.PPTX")
    assert not main._has_no_text(slides + "\nDNA", None, "Deck.PPTX")
    # A number that is not the slide's own was typed: an answer, a year.
    assert not main._has_no_text(slides + "\n1914", None, "Deck.PPTX")
    assert not main._has_no_text("![](data:image/jpeg;base64...)\n\n42\n\n56", None, "answers.docx")
    # Only MarkItDown writes these for Office files: typed in a note they are text.
    assert not main._has_no_text(slides, None, "notes.md")


def test_a_docx_with_text_and_a_picture_is_left_alone(captured):
    ack, _ = _ack("notes.docx", _docx(1, PARAGRAPH), DOCX)
    assert ack["chunk_count"] == 1
    assert PARAGRAPH in captured["markdown"].replace("\\", "") and "![" in captured["markdown"]


def test_placeholder_patterns_stay_linear():
    for evil in ("![" * 1_000_000, "![a](" * 500_000, "![a]" * 500_000, "![[a]" * 500_000, "![" + "[a]" * 700_000, "![" + "a" * 4_000_000,
                 "![[a]![a]" * 300_000, "[ " * 1_000_000, "[" + " " * 2_000_000, "1 " * 1_000_000, " " * 2_000_000 + "x",
                 "### Notes:" + " " * 2_000_000):
        t = time.monotonic()
        main._only_placeholders(evil)
        assert time.monotonic() - t < 5, evil[:12]


@pytest.mark.skipif(not sys.platform.startswith("linux"), reason="ru_maxrss in kB is Linux's")
def test_an_unclosed_picture_mark_takes_no_memory():
    # This runs in the web process, outside the bounded child. A pattern with a
    # group per character held 880 MB here. A process of its own, because the
    # peak only ever grows.
    code = ("import resource, main; t = '![' + 'a' * 4_000_000; peak = lambda: resource.getrusage(resource.RUSAGE_SELF).ru_maxrss; "
            "a = peak(); assert not main._only_placeholders(t); print('grew', peak() - a)")
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=60,
                         cwd=str(Path(main.__file__).parent))
    assert "grew" in out.stdout, out.stderr[-800:]
    assert int(out.stdout.split("grew")[1]) < 100 * 1024, out.stdout


# --- (d) page numbers when the file ends in pictures ------------------------

def _pages(seen_chunks):
    return [(c["page_start"], c["page_end"]) for c in seen_chunks]


@pytest.fixture
def chunks(captured, monkeypatch):
    seen = []

    async def keep(sb, document_id, kb_id, markdown_text, chunks):
        seen.extend(chunks)

    monkeypatch.setattr(main, "_persist", keep)
    return seen


@pytest.mark.parametrize("tail", [1, 3])
def test_pages_keep_their_numbers_when_the_file_ends_in_pictures(chunks, tail):
    pages = [" ".join(f"{t}w{i}" for i in range(420)) for t in ("alpha", "beta")]
    ack, got = _ack("half.pdf", _pdf([pages[0], "IMAGE", pages[1]] + ["IMAGE"] * tail))
    assert got[:2] == (3 + tail, 1 + tail)
    for c in chunks:
        want = [n for n, tag in ((1, "alphaw"), (3, "betaw")) if tag in c["content"]]
        assert (c["page_start"], c["page_end"]) == (want[0], want[-1]), c["content"][:60]
    assert {p for pair in _pages(chunks) for p in pair} == {1, 3}


def test_a_break_lost_elsewhere_still_gives_no_numbers():
    # Two of four breaks left, one empty page at the end: one break is missing
    # in the middle, nobody knows where, so no numbers rather than wrong ones.
    assert main._page_layout("one\ftwo", main.PageCounts(4, 2, 1), "x.pdf") is None
    assert main._page_layout("one\ftwo", main.PageCounts(3, 1, 0), "x.pdf") is None
    assert main._page_layout("one\ftwo", main.PageCounts(3, 1, 1), "x.pdf").numbers == [1, 2, 3]

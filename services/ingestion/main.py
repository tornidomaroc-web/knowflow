import asyncio
import bisect
import hmac
import multiprocessing
import os
import re
import shutil
import sys
import tempfile
import time
import unicodedata
import zipfile
from collections import Counter
from contextvars import ContextVar
from typing import Literal, NamedTuple

import httpx
import pypdfium2
import pypdfium2.raw as pdfium_c
import tiktoken
from fastapi import FastAPI, UploadFile, File, Form, Header, HTTPException, Body
from fastapi.responses import JSONResponse
from markitdown import MarkItDown
from pdfminer.converter import PDFPageAggregator
from pdfminer.layout import LAParams, LTChar, LTContainer, LTText, LTTextBox, LTTextLine
from pdfminer.pdfinterp import PDFPageInterpreter, PDFResourceManager
from pdfminer.pdfpage import PDFPage
from postgrest.exceptions import APIError
from pydantic import BaseModel
from supabase import acreate_client, AsyncClient, AsyncClientOptions

try:
    import resource  # POSIX only; the bounded conversion needs it (Linux)
except ImportError:  # pragma: no cover - Windows checkout
    resource = None

import markitdown
import markitdown.converters._pdf_converter as _md_pdf

app = FastAPI()


# MarkItDown 0.1.5's PDF converter walks `pdf.pages` with pdfplumber and never
# closes a page, and pdfplumber caches every page's characters and layout until
# it is closed. Measured on main (ccc2b63): about 9.4 MiB held per page of
# ordinary text, so a 100-page PDF peaked at 1.16 GB and a 300-page one at
# 3.05 GB, in pdfplumber alone (pdfminer's own passes stay flat). Closing each
# page once MarkItDown has moved past it gives the same text (same length, same
# bytes; tests/test_convert_guard.py) at a flat footprint. The wrapper changes
# nothing else: it is pdfplumber's PDF object, whose `pages` closes each page
# when the loop asks for the next one. Pinned to the MarkItDown it was
# measured on; a different version must be measured again before it is trusted.
assert markitdown.__version__ == "0.1.5", markitdown.__version__


class _ClosingPagesPDF:
    def __init__(self, pdf):
        self._pdf = pdf

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return self._pdf.__exit__(*exc)

    @property
    def pages(self):
        for page in self._pdf.pages:
            try:
                yield page
            finally:
                page.close()

    def __getattr__(self, name):
        return getattr(self._pdf, name)


class _PdfplumberClosingPages:
    def __init__(self, real):
        self._real = real

    def open(self, *a, **k):
        return _ClosingPagesPDF(self._real.open(*a, **k))

    def __getattr__(self, name):
        return getattr(self._real, name)


if not isinstance(_md_pdf.pdfplumber, _PdfplumberClosingPages):
    _md_pdf.pdfplumber = _PdfplumberClosingPages(_md_pdf.pdfplumber)

INGESTION_TOKEN = (os.environ.get("INGESTION_TOKEN") or "").strip()
# Rotation without downtime. While a new token is being rolled out, Railway holds
# the new value here and the old one in INGESTION_TOKEN, so Vercel is accepted
# with either while its own variable is switched and redeployed. Unset (or blank)
# outside a rotation, and then it matches nothing.
INGESTION_TOKEN_NEXT = (os.environ.get("INGESTION_TOKEN_NEXT") or "").strip()
VOYAGE_API_KEY = os.environ.get("VOYAGE_API_KEY")
VOYAGE_MODEL = os.environ.get("VOYAGE_MODEL", "voyage-3-large")
VOYAGE_URL = "https://api.voyageai.com/v1/embeddings"
EMBED_DIM = 1024

# (b1) Persistence config. This service now writes chunks and owns the terminal
# `documents` status, so it needs Supabase — but it authenticates as the UPLOADING
# USER, using the access token forwarded per request, on top of the PUBLIC anon
# key. There is deliberately NO service-role key here and there must never be one:
# register #45 proved this exact service was publicly duplicable and its bearer
# token shared, so an RLS-bypassing credential in this process would have turned
# that incident into a full-database breach. backfill.py's docstring forbids the
# same thing for the same reason; it stays a local-only script. Every write below
# therefore lands under the existing RLS policies (001_initial_schema.sql:53,
# 20260501_rag_pgvector.sql:31-41) and can only touch rows the user already owns.
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY")

# Matches backfill.py's CHUNK_INSERT_BATCH: keeps each insert under Supabase's
# request-size limit (a 1024-float vector per row is not small).
CHUNK_INSERT_BATCH = 50

# Embedding provider seam (PIVOT_PLAN.md §4): swap providers with one env var, no
# schema change. Default 'voyage' (the only provisioned path); 'bge_m3' is a
# documented stub. Normalized so trailing space / casing can't cause a silent miss.
EMBEDDING_PROVIDER = os.environ.get("EMBEDDING_PROVIDER", "voyage").strip().lower()

# /embed's only caller is embedQuery (src/lib/ingestion.ts:37), with the Ask
# question as typed: src/app/api/agent/route.ts:166 passes `message` on with no
# length check, and the Ask box (src/components/agent/ChatBox.tsx:275) has no
# maxLength. Document chunks never come through /embed; /ingest embeds them
# itself, 512 tokens each. 32,000 characters is far beyond any question (the
# agent budgets 1,200 tokens for a whole conversation's history,
# route.ts:91), and for ordinary text it stays inside voyage-3-large's
# 32,000-token context, so a question under the cap reaches Voyage whole
# (Voyage truncates silently past its context). Over it, the request is
# refused before Voyage is called, so a holder of the token cannot buy
# embeddings by the megabyte.
MAX_EMBED_CHARS = 32_000

# /ingest's only caller, src/app/api/ingest/route.ts, refuses a file over
# MAX_UPLOAD_BYTES (4 MiB, src/lib/upload-limits.ts:38) at route.ts:84 before
# forwarding it, and Vercel itself takes no request body over 4.5 MB. Twice
# 4 MiB therefore never refuses a real upload, and bounds what one request can
# spend on conversion and embedding.
MAX_INGEST_BYTES = 8 * 1024 * 1024

# THE CONVERTED TEXT, NOT THE FILE. MAX_INGEST_BYTES bounds the bytes uploaded,
# but a .docx, .pptx or .xlsx is a zip, and compressible text expands without a
# useful bound: a 19,058-byte .docx in tests/test_content_caps.py converts to
# 4,395,600 characters, and on 71b1b46 all of it was chunked (1,636 chunks) and
# sent to Voyage AI. The cap is 4 MiB of characters because that is the most text
# the app already accepts and has measured end to end: a 4,194,304-byte .txt,
# the largest the upload route takes, ingested on production on 2026-09-23 in
# 80.5 s as 1,845 chunks, about a million Voyage tokens (about 0.18 USD at
# voyage-3-large's 0.18 USD per million). One byte is at least one character,
# so no .txt or .md the route accepts can reach it; only an expanding format
# can. Over it the document fails with TEXT_TOO_LONG before chunking, so
# nothing reaches Voyage. It bounds one file, not a month: the monthly bound is
# the upload counter (src/lib/rate-limit.ts) and, later, a spend allowance.
MAX_CONVERTED_CHARS = 4 * 1024 * 1024
TEXT_TOO_LONG = "text_too_long"

# THE ARCHIVE, BEFORE THE CONVERTER OPENS IT. mammoth (.docx), python-pptx and
# openpyxl read the whole zip through Python's zipfile, which never inflates an
# entry past the size its central directory declares (ZipExtFile stops at
# file_size). So the declared sizes, read without inflating anything, bound
# what the converter can inflate. 80 MiB of zeros deflates to about 80 KB, so a
# small upload could otherwise make the converter hold hundreds of megabytes.
# 64 MiB uncompressed is 16 times the 4 MiB upload limit: images do not shrink
# in a zip, so a real file's image bytes count about once, and a file whose
# XML alone is over 64 MiB carries far more than MAX_CONVERTED_CHARS of text
# (Word XML is several bytes of markup per byte of text) and would be refused
# after conversion anyway. Checking first refuses it without the memory spike.
# 10,000 entries is many times a long deck (a slide is a handful of parts).
MAX_ARCHIVE_BYTES = 64 * 1024 * 1024
MAX_ARCHIVE_ENTRIES = 10_000
ARCHIVE_TOO_LARGE = "archive_too_large"

CHUNK_TOKENS = 512
CHUNK_OVERLAP = 64

# A page "has text" when it holds at least this many LETTERS (Unicode category
# L*: Latin, Arabic, any script; digits, punctuation, spaces and diacritics do
# not count). The furniture a scanned or photographed page still carries as
# real text sits under it: "Page 12" has 4 letters, "Page 12 of 40" 6,
# "Slide 7 of 30" 7, "صفحة 3 من 20" 5, "الصفحة 12 من 40" 8, "- 12 -" 0. The
# shortest real content seen on a slide sits at or over it ("Conclusion" 10,
# "Introduction" 12), and a page with a sentence has dozens. The table is held
# against _letters in tests/test_no_text_pages.py. A page under it counts as a
# page with no text. It errs towards "has text": a scanned page with a running
# header of 10 letters or more is not caught.
MIN_PAGE_LETTERS = 10

# pdfminer writes a glyph it cannot map to Unicode as "(cid:123)". That is not
# text a student can read or Ask can use, and its "cid" must not count as 3
# letters.
_UNMAPPED_GLYPH = re.compile(r"\(cid:\d+\)")

# tiktoken's cl100k_base is a reasonable proxy for chunk sizing across languages
# even though the embedding model uses its own tokenizer.
ENCODER = tiktoken.get_encoding("cl100k_base")


def _check_auth(authorization: str | None) -> None:
    """Accept INGESTION_TOKEN, or INGESTION_TOKEN_NEXT while a rotation is on.

    Every configured token is compared, with hmac.compare_digest and as bytes,
    and only then is the answer known, so the timing tells a caller neither
    which token matched nor how much of one it got right (compare_digest can
    still show that the lengths differ; the tokens are random, so a length is
    not worth hiding). As bytes so a non-ASCII bearer is a 401, not the
    TypeError compare_digest raises for non-ASCII str. A blank
    or unset INGESTION_TOKEN_NEXT is not in the list, so it can never match, and
    an empty bearer can never match the non-empty INGESTION_TOKEN. Nothing here
    is logged.
    """
    if not INGESTION_TOKEN:
        raise HTTPException(status_code=503, detail="Service not configured")
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    presented = authorization.removeprefix("Bearer ").strip().encode("utf-8")
    accepted = [t for t in (INGESTION_TOKEN, INGESTION_TOKEN_NEXT) if t]
    matched = False
    for token in accepted:
        matched |= hmac.compare_digest(presented, token.encode("utf-8"))
    if not matched:
        raise HTTPException(status_code=401, detail="Invalid token")


# The file types the app accepts (src/types/index.ts, ALLOWED_FILE_TYPES).
CONVERTIBLE_EXTENSIONS = frozenset({".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".md"})


def _temp_suffix(name: str | None) -> str:
    """The only part of a client's filename that may reach a path: an accepted
    extension, or "" for anything else (B4).

    The whole sanitized name used to be the temp file's suffix. A name that
    arrives percent-encoded takes six characters per Arabic letter, so about 40
    letters passed the 255 bytes a file name may have and the upload failed with
    Errno 36 (production, 2027-01-01). MarkItDown chooses its converter and the
    text's charset by the path's extension alone and compares it with its letter
    case kept, so the case is kept here too. Backslashes are separators as well:
    os.path is posix here.
    """
    base = os.path.basename((name or "").replace("\\", "/"))
    base = re.sub(r"[\x00-\x1f\x7f]", "", base)  # strip control chars
    ext = os.path.splitext(base.lstrip("."))[1]
    return ext if ext.lower() in CONVERTIBLE_EXTENSIONS else ""


def _strip_nul(text: str) -> str:
    """Remove U+0000 from converted text, and nothing else.

    Postgres `text` cannot hold U+0000: the chunk insert fails with 22P05
    ("\\u0000 cannot be converted to text"), after Voyage has already been paid
    for every chunk. Extraction can emit it, e.g. a PDF whose ToUnicode CMap
    maps a glyph to <0000> (pdfminer turns that into "\\x00"), or a .txt with a
    NUL byte. Applied once, before chunking, so the stored markdown, the chunks
    and their embeddings all see the same text. Every other character is
    kept: Arabic diacritics, tatweel, bidi marks and other control characters
    are all valid in Postgres text.
    """
    return text.replace("\x00", "")


def _letters(text: str) -> int:
    """How many letters `text` holds, in any script (see MIN_PAGE_LETTERS)."""
    return sum(1 for ch in _UNMAPPED_GLYPH.sub("", text) if unicodedata.category(ch).startswith("L"))


class PageCounts(NamedTuple):
    total: int
    no_text: int
    # How many of the LAST pages hold nothing but white space (_page_layout).
    empty_tail: int = 0


# THE FIRST LOOK AT A PDF, before the converter. pdfium reads a page's text
# layer in milliseconds where the converter's layout analysis takes seconds: a
# page whose letters are drawn as shapes ("print shop" PDFs) holds thousands of
# curves, seconds a page to convert and count, for 0 characters. When no page
# has text the converter is skipped, and the file ends in the same no-text
# state, sooner. pdfium only saves time, it does not decide: every page that
# holds a text object is still read by pdfminer (_pdf_page_counts), and the
# converter is skipped only if that agrees. pdfium is already in this process
# (pdfplumber imports it), and the look runs where the conversion does: in the
# bounded child.
#
# It also finds the STAMPED page: a scan whose only text is a line the scanner
# app or the seller printed on it ("Scanned with CamScanner"), 21 letters that
# passed for text. Its whole text must be one of two things:
#   * a known scanner app's own line, on a picture;
#   * a short line, on a picture covering half the page, that is the whole text
#     of three or more pages and of most pages that hold text. Every character
#     counts, digits too ("Solve for x: 2x + 5 = 11" is not "... 3x + 5 = 14");
#     only a page number may differ.
# A real OCR layer differs from page to page, and so do slide titles: both
# stay text.
MAX_STAMP_CHARS = 120
MIN_STAMP_COVER = 0.5
MIN_SCANNER_COVER = 0.2  # a landscape photo on a portrait page covers 0.4
_SCANNER_LINE = re.compile(
    r"(?:(?:scan|gescan|escane|num[ée]ris|digitali)[^\W\d_]{0,12})?"
    r"(?:camscanner|adobescan|microsoftlens|officelens|geniusscan|tapscanner|tinyscanner|clearscanner|turboscan)"
    r"(?:\W*(?:https?\W*)?(?:www\W*)?camscanner\W*com)?\W*(?:page)?\W*\d{0,4}\W*")
_NUMBER = re.compile(r"\d+")
_PAGE_WORD = re.compile(r"(?:pages?|p[áa]gina|seite|صفحة)\W*$")  # just before a page number
_OF_TOTAL = re.compile(r"(?:of|sur|de|von|من|/)(\d+)(?!\d)")  # just after one


class PageLook(NamedTuple):
    letters: int  # how many letters pdfium reads on it
    text_objects: bool  # it holds text objects, whatever pdfium made of them
    drawn: bool  # it draws something
    line: str | None  # its whole text, without white space, if short
    cover: float  # the share of it that pictures cover (measured with a line)


def _picture_cover(page) -> float:
    """The share of the page its pictures cover (their areas added, at most 1).

    A picture inside a form XObject has bounds in the form's own space, so the
    form's bounds on the page stand for it.
    """
    width, height = page.get_size()
    if page.get_rotation() in (90, 270):  # get_size turns with the page, bounds do not
        width, height = height, width
    if width <= 0 or height <= 0:
        return 0.0
    area, form = 0.0, None
    for obj in page.get_objects(filter=(pdfium_c.FPDF_PAGEOBJ_IMAGE, pdfium_c.FPDF_PAGEOBJ_FORM)):
        if obj.type == pdfium_c.FPDF_PAGEOBJ_FORM:
            if obj.level == 0:
                form = obj
            continue
        if obj.level > 0:
            obj, form = form, None  # each form once, however many pictures it holds
            if obj is None:
                continue
        left, bottom, right, top = obj.get_bounds()
        area += max(0.0, min(right - left, width)) * max(0.0, min(top - bottom, height))
    return min(1.0, area / (width * height))


def _look_at_page(page) -> PageLook:
    textpage = page.get_textpage()
    try:
        text = textpage.get_text_range() if textpage.count_chars() else ""
    finally:
        textpage.close()
    text = text.replace("\ufffe", "")  # pdfium's mark for a hyphen at a line's end
    letters = _letters(text)
    line, cover = None, 0.0
    if letters >= MIN_PAGE_LETTERS:
        whole = "".join(unicodedata.normalize("NFKC", text).split()).casefold()
        if len(whole) <= MAX_STAMP_CHARS:
            line, cover = whole, _picture_cover(page)
    return PageLook(
        letters=letters,
        text_objects=any(True for _ in page.get_objects(filter=(pdfium_c.FPDF_PAGEOBJ_TEXT,))),
        drawn=pdfium_c.FPDFPage_CountObjects(page) > 0,
        line=line,
        cover=cover,
    )


def _look_at_pdf(path: str) -> list[PageLook] | None:
    """Each page's look, or None when pdfium cannot read the file (encrypted,
    broken): the upload then goes on exactly as before. Raises only
    MemoryError, which the bounded child reports as too heavy."""
    try:
        pdf = pypdfium2.PdfDocument(path)
        try:
            looks = []
            for i in range(len(pdf)):
                page = pdf[i]
                try:
                    looks.append(_look_at_page(page))
                finally:
                    page.close()
            return looks
        finally:
            pdf.close()
    except MemoryError:
        raise
    except Exception as e:  # noqa: BLE001 - a shortcut, never a reason to fail an upload
        print(f"first look failed: {type(e).__name__}", flush=True)
        return None


def _same_line(group: list[tuple[int, str]], total: int) -> bool:
    """Whether lines equal but for their numbers differ only by a page number.

    `group` holds (page, line), pages from 0. A number that changes must go up
    exactly with the page AND be marked as a page number: the word "page" just
    before it, or "of N" just after it, with N this file's own page count. A
    times table ("Multiply 7 by 1", "... by 2") also goes up with the page."""
    first_page, first = group[0]
    numbers = [[int(n) for n in _NUMBER.findall(line)] for _, line in group]
    for k, m in enumerate(_NUMBER.finditer(first)):
        if all(n[k] == numbers[0][k] for n in numbers):
            continue
        if any(n[k] - page != numbers[0][k] - first_page for (page, _), n in zip(group, numbers)):
            return False
        of = _OF_TOTAL.match(first, m.end())
        if not _PAGE_WORD.search(first[:m.start()]) and not (
                of and int(of.group(1)) == total and numbers[0][k] == first_page + 1):
            return False
    return True


def _stamped_pages(looks: list[PageLook]) -> dict[int, int]:
    """The pages (0-based) whose only text is a stamp, with its letters."""
    stamped: set[int] = set()
    groups: dict[str, list[tuple[int, str]]] = {}
    for i, look in enumerate(looks):
        if look.line is None:
            continue
        if look.cover >= MIN_SCANNER_COVER and _SCANNER_LINE.fullmatch(look.line):
            stamped.add(i)
        elif look.cover >= MIN_STAMP_COVER:
            groups.setdefault(_NUMBER.sub("0", look.line), []).append((i, look.line))
    with_text = sum(1 for i, k in enumerate(looks) if k.letters >= MIN_PAGE_LETTERS and i not in stamped)
    for group in groups.values():
        if len(group) >= 3 and len(group) * 2 > with_text and _same_line(group, len(looks)):
            stamped.update(i for i, _ in group)
    return {i: looks[i].letters for i in stamped}


def _pdf_page_counts(
    path: str,
    stamped: dict[int, int] | None = None,
    looked: int = 0,
    read: frozenset[int] | None = None,
) -> PageCounts | None:
    """Per page of a PDF, whether it has text: (pages, pages with no text).

    Reads the characters pdfminer places on each page, with no layout analysis
    (laparams=None), the cheap part of what MarkItDown already does with the
    same library. Text inside a form XObject (an LTFigure) counts, and so does
    an invisible OCR layer, as it should: Ask can use it. `stamped` pages
    (_stamped_pages) count as pages with no text, provided the first look saw
    the same number of pages (`looked`), so that their numbers agree, and
    pdfminer finds no more letters on them than the stamp has. `read` names the
    only pages to read, when the others are known to hold no text object.

    Never raises: a PDF pdfminer cannot walk (encrypted, broken) returns None,
    and the upload goes on as before, measured as a whole.
    """
    empty_tail = 0

    def letters_in(obj) -> int:
        nonlocal empty_tail
        if isinstance(obj, LTChar):
            if obj.get_text().strip():
                empty_tail = 0
            return _letters(obj.get_text())
        if isinstance(obj, LTContainer):
            return sum(letters_in(child) for child in obj)
        return 0

    try:
        rsrc = PDFResourceManager()
        device = PDFPageAggregator(rsrc, laparams=None)
        interpreter = PDFPageInterpreter(rsrc, device)
        letters: list[int] = []
        with open(path, "rb") as fp:
            for i, page in enumerate(PDFPage.get_pages(fp)):
                if read is not None and i not in read:
                    empty_tail += 1
                    letters.append(0)
                    continue
                interpreter.process_page(page)
                empty_tail += 1  # until a character on this page says otherwise
                letters.append(letters_in(device.get_result()))
        if looked != len(letters):
            stamped = None
        no_text = sum(
            1 for i, n in enumerate(letters)
            if n < MIN_PAGE_LETTERS or (stamped and n <= stamped.get(i, 0) + 5))
        return PageCounts(len(letters), no_text, empty_tail)
    except Exception as e:  # noqa: BLE001 - a measure, never a reason to fail an upload
        print(f"page count failed: {type(e).__name__}", flush=True)
        return None


# Arabic PDFs: pdfminer writes each line's characters in the order the PDF
# draws them, left to right (visual order), so an Arabic line came out
# reversed ("تنتج جزيئة" stored as "ةئيزج جتنت"). _pdf_logical_text redoes
# MarkItDown's own pdfminer pass and turns every line that holds an Arabic or
# Hebrew letter back into reading order; every other line is written exactly
# as before. It is used when the same pass, left unturned, reproduces
# MarkItDown's text byte for byte, or holds exactly MarkItDown's letters in
# another arrangement (see _pdf_in_reading_order); a PDF with no right-to-left
# letter is never touched.
_RTL = ("R", "AL")
_MIRROR = str.maketrans("()[]{}<>«»", ")(][}{><»«")
_BRACKETS = {")": "(", "]": "[", "}": "{"}


def _has_rtl(text: str) -> bool:
    return any(unicodedata.bidirectional(ch) in _RTL for ch in text)


def _unit_class(unit: str) -> str:
    """R for an Arabic or Hebrew glyph, L for a Latin letter or a digit, N else."""
    for ch in unit:
        c = unicodedata.bidirectional(ch)
        if c in _RTL:
            return "R"
        if c in ("L", "EN", "AN"):
            return "L"
    return "N"


def _is_letter(unit: str) -> bool:
    """A left-to-right letter (Latin and the like), not a digit."""
    return any(unicodedata.bidirectional(ch) == "L" for ch in unit)


def _joins_digits(gap: list[str]) -> bool:
    """Whether the neutrals between two numbers keep them one number.

    Unicode bidi (UAX #9, W2 and W4): a number after an Arabic letter is an
    Arabic number, and two of them stay one only across a single comma, full
    stop, colon or slash ("3.5", "1,000", "3/4"). Across a hyphen they are two,
    and a browser draws the Arabic "3-4" as "4-3" (WeasyPrint does).
    """
    text = "".join(gap)
    return text == "" or (len(text) == 1 and unicodedata.bidirectional(text) == "CS")


def _balanced(text: str) -> bool:
    stack = []
    for ch in text:
        if ch in "([{":
            stack.append(ch)
        elif ch in _BRACKETS:
            if not stack or stack.pop() != _BRACKETS[ch]:
                return False
    return not stack


def _rtl_span(units: list[str], classes: list[str]) -> tuple[str, str]:
    """A right-to-left stretch, given in visual order: (as read, brackets mirrored).

    Left-to-right runs keep their order: Latin words with the neutrals between
    them ("ATP", "Robert Hooke"), a number ("1665", "3.5"), and a number that
    follows a Latin word in the same run ("ATP-3"). Everything else is right
    to left. The runs are put back in reading order and each right-to-left run
    is reversed unit by unit, so a ligature's text ("لا", already in reading
    order) stays whole.
    """
    runs: list[tuple[bool, list[str]]] = []
    i, n = 0, len(units)
    while i < n:
        if classes[i] == "L":
            j = last = i
            seen_letter = _is_letter(units[i])
            while j < n and classes[j] != "R":
                if classes[j] == "L" and j > last:
                    if _is_letter(units[j]):
                        if not _is_letter(units[last]) and not seen_letter and j > last + 1:
                            break  # a number, a space, a Latin word: two runs
                        seen_letter = True
                    elif not seen_letter and not _joins_digits(units[last + 1:j]):
                        break
                    last = j
                j += 1
            runs.append((True, units[i:last + 1]))
            i = last + 1
        else:
            j = i
            while j < n and classes[j] != "L":
                j += 1
            runs.append((False, units[i:j][::-1]))
            i = j
    runs.reverse()
    plain = "".join("".join(u) for _, u in runs)
    mirrored = "".join("".join(u) if ltr else "".join(u).translate(_MIRROR) for ltr, u in runs)
    return plain, mirrored


def _visual_to_logical(units: list[str]) -> str:
    """One line's glyph texts, left to right as drawn, in reading order.

    A line with at least as many right-to-left glyphs as Latin letters reads
    right to left as a whole. Otherwise it reads left to right and only each
    stretch from a right-to-left glyph to the last one before the next Latin
    letter is turned. Brackets are mirrored only when the plain result leaves
    them unbalanced and mirroring balances them: some generators map a
    bracket glyph to the character it means, others to the shape drawn.
    """
    classes = [_unit_class(u) for u in units]
    is_letter = _is_letter
    rtl = classes.count("R")
    ltr = sum(1 for u, c in zip(units, classes) if c == "L" and is_letter(u))
    if rtl == 0:
        return "".join(units)
    if rtl >= ltr:
        spans = [(True, units, classes)]
    else:
        spans, i, n = [], 0, len(units)
        while i < n:
            if classes[i] != "R":
                spans.append((False, [units[i]], None))
                i += 1
                continue
            j = last = i
            while j < n and not (classes[j] == "L" and is_letter(units[j])):
                if classes[j] == "R":
                    last = j
                j += 1
            spans.append((True, units[i:last + 1], classes[i:last + 1]))
            i = last + 1
    plain, mirrored = [], []
    for turned, us, cs in spans:
        if turned:
            p, m = _rtl_span(us, cs)
        else:
            p = m = "".join(us)
        plain.append(p)
        mirrored.append(m)
    p, m = "".join(plain), "".join(mirrored)
    return m if not _balanced(p) and _balanced(m) else p


def _line_units(line: LTTextLine) -> list[str]:
    """The line's glyph texts, left to right, without its closing newline.

    A combining mark (a haraka, tanween, shadda) is joined to the glyph drawn
    right after it, so it stays after its letter when the line is turned.
    HarfBuzz (WeasyPrint, fpdf2) and Skia (Chrome, Edge) draw an RTL cluster's
    mark just before its base. Position cannot tell: pdfminer gives every mark
    a zero-width box at the pen, on or near a letter edge, and about half of
    them sit inside the previous letter's box (measured 2026-11-12, 9
    producers). A space pdfminer inserted after a mark (an LTAnno, not a
    drawn glyph) is the gap it measured from that zero width, not a word gap.
    A mark with no glyph after it stays on the glyph before it.
    """
    items = [c for c in line if isinstance(c, LTText)]
    if items and items[-1].get_text() == "\n":
        items = items[:-1]
    units: list[str] = []
    pending = ""  # marks drawn before the glyph they sit over
    for c in items:
        t = c.get_text()
        if isinstance(c, LTChar) and t and all(unicodedata.category(ch) == "Mn" for ch in t):
            pending += t
            continue
        if pending and not isinstance(c, LTChar) and t == " ":
            continue
        units.append(t + pending)
        pending = ""
    if pending:
        if units:
            units[-1] += pending
        else:
            units.append(pending)
    return units


def _same_row(a: LTTextLine, b: LTTextLine) -> tuple[bool, float]:
    """Whether b continues a on the same baseline, touching it on the right."""
    h = max(a.height, b.height, 1.0)
    gap = b.x0 - a.x1
    same = abs(a.y0 - b.y0) <= 0.2 * h and abs(a.y1 - b.y1) <= 0.2 * h and -0.5 <= gap <= 0.25 * h
    return same, gap / h


def _pdf_logical_text(path: str) -> tuple[str, str]:
    """(raw, logical): pdfminer.high_level.extract_text's output for `path`, and
    the same with every right-to-left line in reading order.

    The walk is TextConverter.receive_layout's (pdfminer 20260107) with the
    default LAParams, as MarkItDown calls it: each text line's characters,
    a newline after each text box, a form feed after each page. For the
    logical text, lines on one baseline whose edges touch (a generator that
    draws the digits or Latin words of an Arabic line as runs of their own)
    are joined first, when one of them holds a right-to-left letter.
    """
    rsrc = PDFResourceManager(caching=True)
    device = PDFPageAggregator(rsrc, laparams=LAParams())
    interpreter = PDFPageInterpreter(rsrc, device)
    raw: list[str] = []
    out: list[str] = []
    with open(path, "rb") as fp:
        for page in PDFPage.get_pages(fp, caching=True):
            interpreter.process_page(page)
            pieces: list = []

            def render(item) -> None:
                if isinstance(item, LTTextLine):
                    pieces.append(item)
                elif isinstance(item, LTContainer):
                    for child in item:
                        render(child)
                elif isinstance(item, LTText):
                    pieces.append(item.get_text())
                if isinstance(item, LTTextBox):
                    pieces.append("\n")

            render(device.get_result())
            pieces.append("\f")

            i = 0
            while i < len(pieces):
                p = pieces[i]
                if isinstance(p, str):
                    raw.append(p)
                    out.append(p)
                    i += 1
                    continue
                # A row: this line, then lines that continue it, with only box
                # newlines between them.
                row, gaps, skipped, j = [p], [], [], i + 1
                while True:
                    k = j
                    while k < len(pieces) and pieces[k] == "\n":
                        k += 1
                    if k < len(pieces) and isinstance(pieces[k], LTTextLine):
                        same, gap = _same_row(row[-1], pieces[k])
                        if same:
                            skipped.append(pieces[j:k])
                            gaps.append(gap)
                            row.append(pieces[k])
                            j = k + 1
                            continue
                    break
                if not any(_has_rtl(ln.get_text()) for ln in row):
                    # No right-to-left letter: written exactly as pdfminer does.
                    raw.append(p.get_text())
                    out.append(p.get_text())
                    i += 1
                    continue
                for n_, ln in enumerate(row):
                    raw.append(ln.get_text())
                    if n_ < len(row) - 1:
                        raw.extend(skipped[n_])
                units: list[str] = []
                for n_, ln in enumerate(row):
                    part = _line_units(ln)
                    if len(row) > 1 and not _has_rtl("".join(part)):
                        # A run drawn on its own ("3-4", "ATP"): drawn in its
                        # own reading order, so it moves as one piece.
                        part = ["".join(part)] if part else part
                    if n_ and units and part and gaps[n_ - 1] > 0.15 \
                            and not units[-1].endswith(" ") and not part[0].startswith(" "):
                        units.append(" ")
                    units.extend(part)
                out.append(_visual_to_logical(units) + "\n")
                i = j
    return "".join(raw), "".join(out)


def _markitdown_pdf_post(text: str) -> str:
    """What MarkItDown 0.1.5 does to pdfminer's text before handing it back."""
    from markitdown.converters._pdf_converter import _merge_partial_numbering_lines

    text = _merge_partial_numbering_lines(text)
    text = "\n".join(line.rstrip() for line in re.split(r"\r?\n", text))
    return re.sub(r"\n{3,}", "\n\n", text)


def _same_letters(a: str, b: str) -> bool:
    """Whether two texts hold the same letters, each as often, in any order."""
    def count(t: str) -> Counter:
        return Counter(ch for ch in t if unicodedata.category(ch).startswith("L"))
    return count(a) == count(b)


def _has_orphan_mark(text: str) -> bool:
    """Whether a combining mark follows something other than a letter or a mark:
    a line cut between a mark and its letter."""
    prev = ""
    for ch in text:
        if unicodedata.category(ch) == "Mn":
            cat = unicodedata.category(prev) if prev else ""
            if not (cat.startswith("L") or cat == "Mn"):
                return True
        prev = ch
    return False


def _has_presentation_forms(text: str) -> bool:
    """Arabic presentation forms (U+FB50-FDFF, U+FE70-FEFF): shaped glyphs a
    producer mapped to themselves (Chrome and Edge do), not letters."""
    return any(0xFB50 <= ord(ch) <= 0xFDFF or 0xFE70 <= ord(ch) <= 0xFEFF for ch in text)


def _rearranged_only(raw: str, logical: str, markdown_text: str) -> bool:
    """Whether MarkItDown's text, though not pdfminer's, is only a rearrangement
    of the same clean reading, so the logical text can stand in for it: the
    same letters, each as often; no glyph pdfminer could not map ("(cid:N)");
    no presentation form; and no mark in the logical text cut off from its
    letter. Measured 2026-11-12 on 19 PDFs: without the last three, a
    fragmented reading (Noto Naskh, LibreOffice with Tahoma) would lose marks
    it has today, and a presentation-form reading (Chrome with DejaVu Sans) is
    not yet letters to compare; those keep MarkItDown's text, as before."""
    return (_same_letters(raw, markdown_text) and "(cid:" not in raw
            and not _has_presentation_forms(raw) and not _has_orphan_mark(logical))


def _pdf_in_reading_order(path: str, markdown_text: str) -> str:
    """MarkItDown's text of a PDF, with right-to-left lines in reading order.

    A PDF without a right-to-left letter is returned untouched, with no second
    pass. Otherwise the logical text replaces MarkItDown's when the unturned
    pass equals it byte for byte, or when MarkItDown's text is only a
    rearrangement of it (_rearranged_only). That is MarkItDown's
    borderless-table path, which Arabic marks trigger (pdfplumber cuts marked
    words into fragments) and which returns the same glyphs in visual order
    with pipes. Any other difference keeps MarkItDown's text, as before.
    Never raises.
    """
    if not _has_rtl(markdown_text):
        return markdown_text
    try:
        raw, logical = _pdf_logical_text(path)
        if _markitdown_pdf_post(raw) != markdown_text:
            if not _rearranged_only(raw, logical, markdown_text):
                print("rtl order: kept MarkItDown's text (passes differ)", flush=True)
                return markdown_text
            print("rtl order: passes differ, same letters; used the logical text", flush=True)
        return _markitdown_pdf_post(logical)
    except Exception as e:  # noqa: BLE001 - a better order, never a reason to fail an upload
        print(f"rtl order failed: {type(e).__name__}", flush=True)
        return markdown_text


# What MarkItDown 0.1.5 writes for a picture, a slide and a notes page. None of
# it is the student's text, but four pictures in a .docx came to 68 letters
# ("data:image/jpeg;base64...") and passed for some. The picture's alternative
# text goes with it: Office fills it in by itself. This runs in the web
# process, so the patterns stay linear in time and flat in memory on a 4 MB
# text (tests/test_first_look.py).
_PICTURE_MARK = re.compile(r"!\[[^\[\]\n]*(?:\[[^\[\]\n]*\][^\[\]\n]*){0,20}\]\([^()\n]*\)")
_EMPTY_LINK = re.compile(r"\[\s*\]\([^()\n]*\)")  # what is left of a picture that was a link
_NOTES_MARK = re.compile(r"^### Notes:[ \t]*$", re.M)


def _only_placeholders(markdown_text: str) -> bool:
    """Whether a .docx or .pptx holds nothing but MarkItDown's placeholders and
    each slide's own number. One typed word or sum is enough to say no: a title
    ("DNA") or a times table is the student's text, however short."""
    text = markdown_text
    for mark in (_PICTURE_MARK, _EMPTY_LINK, _NOTES_MARK):
        text = mark.sub("", text)
    before, *slides = _SLIDE_MARK.split(text)  # before, number, slide, number, slide...
    left = [before]
    for number, slide in zip(slides[::2], slides[1::2]):
        left += (line for line in slide.split("\n") if line.strip() != number)
    return not any(ch.isalnum() for part in left for ch in part)


def _has_no_text(markdown_text: str, pages: PageCounts | None, filename: str | None = None) -> bool:
    """True when the file holds nothing a student could study from.

    A PDF: every page is a page with no text, even if their page numbers
    together add up to more than MIN_PAGE_LETTERS. Any other file, or a PDF
    that could not be counted: the whole text holds fewer letters than one
    page needs, or it is a .docx or .pptx of pictures alone. Such a
    file gets no chunks, so it ends `ready` with `chunk_count` 0, which the app
    already reads as "no text" (src/lib/material-text.ts, hasNoText) on every
    page and in Ask.
    """
    if pages is not None and pages.total > 0:
        return pages.no_text == pages.total
    if _letters(markdown_text) < MIN_PAGE_LETTERS:
        return True
    return (filename or "").lower().endswith((".docx", ".pptx")) and _only_placeholders(markdown_text)


def _chunk_text(text: str, chunk_tokens: int = CHUNK_TOKENS, overlap: int = CHUNK_OVERLAP) -> list[dict]:
    tokens = ENCODER.encode(text)
    if not tokens:
        return []

    chunks = []
    step = chunk_tokens - overlap
    for i, start in enumerate(range(0, len(tokens), step)):
        end = min(start + chunk_tokens, len(tokens))
        piece = ENCODER.decode(tokens[start:end])
        if piece.strip():
            chunks.append({
                "chunk_index": i,
                "content": piece,
                "token_count": end - start,
            })
        if end == len(tokens):
            break
    return chunks


# G2: page and slide numbers for each chunk. The chunks are cut exactly as
# before (_chunk_text, token windows over the whole text); each one is then
# given the pages its own text lies on, read from the converted text itself:
#   * a PDF: MarkItDown's PDF text puts a form feed (U+000C) between pages, so
#     page N is the N-th form-feed-separated segment. Used only when the
#     segments match pdfminer's own page count (_pdf_page_counts), so a PDF
#     whose text came out another way gets no numbers rather than wrong ones;
#   * a .pptx: MarkItDown writes "<!-- Slide number: N -->" before each
#     slide, so a chunk's slides are the markers its text lies after.
# Every other file, and anything that does not match, stays NULL: the app
# then shows the file name alone, as today.
PAGE_COLUMNS = ("page_start", "page_end", "page_kind")
_SLIDE_MARK = re.compile(r"<!-- Slide number: (\d+) -->")


class PageLayout(NamedTuple):
    starts: list[int]  # character offset where each page or slide begins, ascending
    numbers: list[int]  # its number (1-based page, or the slide's own number)
    kind: str  # "page" or "slide"


def _page_layout(text: str, pages: "PageCounts | None", filename: str | None) -> PageLayout | None:
    """Where each page (PDF) or slide (.pptx) begins in `text`, or None."""
    if pages is not None and pages.total > 0:
        segments = text.split("\f")
        # A trailing form feed leaves an empty last segment, not a page.
        if len(segments) == pages.total + 1 and not segments[-1].strip():
            segments = segments[:-1]
        # MarkItDown strips the end of each line, and a form feed is white
        # space: the breaks of empty pages at the END of the file are lost.
        # Exactly that many missing means every other page still has its own.
        if pages.empty_tail and len(segments) == pages.total - pages.empty_tail:
            segments += [""] * pages.empty_tail
        if len(segments) != pages.total:
            return None
        starts, at = [], 0
        for seg in segments:
            starts.append(at)
            at += len(seg) + 1
        return PageLayout(starts, list(range(1, pages.total + 1)), "page")
    if (filename or "").lower().endswith(".pptx"):
        marks = list(_SLIDE_MARK.finditer(text))
        if marks:
            return PageLayout([m.start() for m in marks], [int(m.group(1)) for m in marks], "slide")
    return None


def _assign_pages(text: str, chunks: list[dict], layout: PageLayout | None) -> None:
    """Give each chunk page_start, page_end and page_kind (all None when unknown).

    The chunk's span in `text` comes from the same token list _chunk_text cut
    (tiktoken's decode_with_offsets gives each token's character offset); its
    first and last non-space characters name its first and last page.
    """
    for c in chunks:
        c["page_start"] = c["page_end"] = c["page_kind"] = None
    if layout is None or not chunks:
        return
    tokens = ENCODER.encode(text)
    _, offsets = ENCODER.decode_with_offsets(tokens)
    step = CHUNK_TOKENS - CHUNK_OVERLAP

    def page_at(pos: int) -> int | None:
        i = bisect.bisect_right(layout.starts, pos) - 1
        return layout.numbers[i] if i >= 0 else None

    for c in chunks:
        t0 = c["chunk_index"] * step
        t1 = t0 + c["token_count"]
        a = offsets[t0] if t0 < len(offsets) else len(text)
        b = offsets[t1] if t1 < len(offsets) else len(text)
        span = text[a:b]
        lead = len(span) - len(span.lstrip())
        trail = len(span.rstrip())
        if trail <= lead:
            continue
        first, last = page_at(a + lead), page_at(a + trail - 1)
        if first is None or last is None or last < first:
            continue
        c["page_start"], c["page_end"], c["page_kind"] = first, last, layout.kind


# THE AI ALLOWANCE'S PRICE OF AN EMBEDDING (src/lib/ai-allowance.ts). Voyage
# answers every request with `usage.total_tokens`; `_embed_voyage` adds each
# batch's count to the request's tally, and /embed and /ingest report the sum
# as `voyage_tokens`, or null when any batch came back without a count. A
# ContextVar rather than a return value, so `_embed`'s signature (and every
# test that replaces it) is unchanged; each request sets its own tally.
_VOYAGE_TALLY: ContextVar[dict | None] = ContextVar("voyage_tally", default=None)


def _start_voyage_tally() -> dict:
    tally = {"tokens": 0, "batches": 0, "uncounted": 0}
    _VOYAGE_TALLY.set(tally)
    return tally


def _voyage_tokens(tally: dict) -> int | None:
    """The request's Voyage tokens: 0 when nothing was sent, null when any
    batch had no count (the web app then estimates, and says so)."""
    if tally["uncounted"]:
        return None
    return tally["tokens"]


async def _embed(texts: list[str], input_type: Literal["query", "document"]) -> list[list[float]]:
    # Provider dispatch (PIVOT_PLAN.md §4): one branch, no registry/ABC. Voyage is
    # the only provisioned path today; bge_m3 is a documented stub.
    if EMBEDDING_PROVIDER == "voyage":
        return await _embed_voyage(texts, input_type)
    if EMBEDDING_PROVIDER == "bge_m3":
        return await _embed_bge_m3(texts, input_type)
    raise HTTPException(
        status_code=503,
        detail=f"Unknown EMBEDDING_PROVIDER '{EMBEDDING_PROVIDER}' — see PIVOT_PLAN.md §4",
    )


async def _embed_bge_m3(texts: list[str], input_type: Literal["query", "document"]) -> list[list[float]]:
    # Documented stub (PIVOT_PLAN.md §4). Self-hosted bge-m3 (dense dim 1024,
    # cosine) is intentionally NOT implemented yet: torch / sentence-transformers
    # stay OUT of requirements.txt so the image stays slim until we provision an
    # Oracle Always Free ARM VM at the §4 switch trigger. The real encode call
    # goes here, honoring the same contract (dim 1024, same call for query/doc).
    raise HTTPException(
        status_code=503,
        detail="Embedding provider 'bge_m3' is not provisioned — see PIVOT_PLAN.md §4",
    )


async def _embed_voyage(texts: list[str], input_type: Literal["query", "document"]) -> list[list[float]]:
    if not VOYAGE_API_KEY:
        raise HTTPException(status_code=503, detail="VOYAGE_API_KEY is not set")
    if not texts:
        return []

    out: list[list[float]] = []
    # Voyage limit: up to 128 inputs per request.
    async with httpx.AsyncClient(timeout=60.0) as client:
        for i in range(0, len(texts), 128):
            batch = texts[i : i + 128]
            resp = await client.post(
                VOYAGE_URL,
                headers={"Authorization": f"Bearer {VOYAGE_API_KEY}"},
                json={
                    "input": batch,
                    "model": VOYAGE_MODEL,
                    "input_type": input_type,
                    "output_dimension": EMBED_DIM,
                },
            )
            if resp.status_code != 200:
                raise HTTPException(
                    status_code=502,
                    detail=f"Embedding provider error: {resp.status_code}",
                )
            data = resp.json()
            out.extend(item["embedding"] for item in data["data"])
            tally = _VOYAGE_TALLY.get()
            if tally is not None:
                tally["batches"] += 1
                used = (data.get("usage") or {}).get("total_tokens")
                if isinstance(used, int) and not isinstance(used, bool) and used >= 0:
                    tally["tokens"] += used
                else:
                    tally["uncounted"] += 1
    return out


async def _user_client(user_token: str) -> AsyncClient:
    """Build a Supabase client that acts AS THE UPLOADING USER (b1, Option B).

    The anon key is the apiKey; the user's forwarded access token is the
    Authorization bearer, so PostgREST evaluates `auth.uid()` as that user and
    every RLS policy applies unchanged. supabase-py's `create()` skips its own
    session lookup when an Authorization header is supplied in options, so this
    token is the only identity the client ever has.

    Built PER REQUEST on purpose. A module-level client would be shared across
    concurrent uploads and would leak one user's bearer token into another
    user's writes — the client holds the header, not the call.
    """
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise HTTPException(
            status_code=503,
            detail="SUPABASE_URL / SUPABASE_ANON_KEY are not set",
        )
    return await acreate_client(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        AsyncClientOptions(headers={"Authorization": f"Bearer {user_token}"}),
    )


async def _load_owned_document(sb: AsyncClient, document_id: str, kb_id: str) -> dict:
    """Read the target row THROUGH RLS before doing any expensive work.

    Two jobs. (1) Ownership pre-check: the row is invisible to this token unless
    the user owns its knowledge base, so a missing row means "not yours" and we
    stop before spending a Voyage batch on it. (2) We take `kb_id` from the
    DATABASE, not from the caller — the request's kb_id is cross-checked against
    it and a mismatch is rejected, so a caller holding INGESTION_TOKEN cannot
    file chunks under one KB while pointing them at a document in another.
    """
    res = await (
        sb.table("documents").select("id, kb_id").eq("id", document_id).execute()
    )
    rows = res.data or []
    if not rows:
        raise HTTPException(
            status_code=404,
            detail="Document not found or not owned by this user",
        )
    row = rows[0]
    if str(row["kb_id"]) != str(kb_id):
        raise HTTPException(status_code=400, detail="kb_id does not match document")
    return row


async def _persist(
    sb: AsyncClient,
    document_id: str,
    kb_id: str,
    markdown_text: str,
    chunks: list[dict],
) -> None:
    """Write the chunk set and flip the document to its terminal ready state.

    Same idempotent shape backfill.py uses: clear any partial chunk set left by a
    prior failed attempt for this document, then batch-insert. A retry of a
    half-written document therefore converges instead of accumulating duplicates.
    """
    await sb.table("chunks").delete().eq("document_id", document_id).execute()

    # G2: the page columns are written only when some chunk has a page, so
    # every other file inserts exactly the rows it always did.
    with_pages = any(c.get("page_kind") for c in chunks)
    rows = [
        {
            "document_id": document_id,
            "kb_id": kb_id,
            "chunk_index": c["chunk_index"],
            "content": c["content"],
            "token_count": c["token_count"],
            "embedding": c["embedding"],
            **({k: c.get(k) for k in PAGE_COLUMNS} if with_pages else {}),
        }
        for c in chunks
    ]
    for i in range(0, len(rows), CHUNK_INSERT_BATCH):
        batch = rows[i : i + CHUNK_INSERT_BATCH]
        try:
            await sb.table("chunks").insert(batch).execute()
        except APIError as e:
            # Railway deploys this service on every push to main, so it can run
            # before the owner adds the page columns. PostgREST then refuses the
            # unknown columns (PGRST204) and inserts nothing; the batch is sent
            # again without them, and so is every later batch. The upload is
            # what it was before G2, with no page numbers.
            if not with_pages or getattr(e, "code", None) not in ("PGRST204", "42703"):
                raise
            print(f"chunk page columns refused ({e.code}); storing chunks without pages for {document_id}", flush=True)
            with_pages = False
            rows = [{k: v for k, v in r.items() if k not in PAGE_COLUMNS} for r in rows]
            await sb.table("chunks").insert(rows[i : i + CHUNK_INSERT_BATCH]).execute()

    # The terminal status write. This service owns it now: once the ack leaves
    # here the row is already `ready`, so a caller that times out waiting for the
    # ack cannot strand a document at `processing`.
    res = await (
        sb.table("documents")
        .update(
            {
                "markdown_content": markdown_text,
                "status": "ready",
                "embedding_status": "ready",
                "chunk_count": len(rows),
                "error_message": None,
            }
        )
        .eq("id", document_id)
        .execute()
    )
    # An UPDATE filtered out by RLS is not an error in PostgREST — it matches
    # zero rows and returns 200. Without this check we would ack "ready" for a
    # document whose status never moved.
    if not (res.data or []):
        raise RuntimeError("Ready update matched no document row")


async def _mark_error(sb: AsyncClient, document_id: str, message: str) -> None:
    """Best-effort terminal failure write. Never raises.

    If this cannot land (expired token, Supabase down), the caller still sees a
    non-2xx ack and applies its own fallback, so the row does not stay stuck.
    """
    try:
        await (
            sb.table("documents")
            .update(
                {
                    "status": "error",
                    "embedding_status": "error",
                    "error_message": message[:500],
                }
            )
            .eq("id", document_id)
            .execute()
        )
    except Exception as e:  # noqa: BLE001 - diagnostics only; must not mask the real error
        print(f"_mark_error failed for {document_id}: {e}", flush=True)


@app.get("/health")
async def health():
    return {
        "ok": True,
        "embed_provider": EMBEDDING_PROVIDER,
        "embed_model": VOYAGE_MODEL,
        "embed_dim": EMBED_DIM,
        # (b1) Booleans only — never the URL or the key. Lets the deploy check
        # "is persistence configured" without an upload and without leaking
        # anything to an unauthenticated caller.
        "supabase_configured": bool(SUPABASE_URL and SUPABASE_ANON_KEY),
        # The conversion bounds, and the memory this container may use, so a
        # plain GET measures what Railway gives the service (no dashboard, no
        # CLI login). Numbers only.
        "convert": {
            "isolated": _isolation_supported(),
            "max_rss_bytes": CONVERT_MAX_RSS_BYTES,
            "timeout_s": CONVERT_TIMEOUT_S,
            "concurrency": CONVERT_CONCURRENCY,
            "container_memory_bytes": _container_memory_bytes(),
            "cpus": os.cpu_count(),
        },
    }


def _container_memory_bytes() -> int | None:
    """The cgroup memory limit (v2, then v1), else the machine's MemTotal."""
    for p in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            with open(p) as fp:
                v = fp.read().strip()
            if v.isdigit() and int(v) < (1 << 60):
                return int(v)
        except OSError:
            pass
    kb = None
    try:
        with open("/proc/meminfo") as fp:
            for line in fp:
                if line.startswith("MemTotal:"):
                    kb = int(line.split()[1])
    except (OSError, ValueError, IndexError):
        return None
    return kb * 1024 if kb else None


def _upload_size(file: UploadFile) -> int:
    """The upload's size in bytes. The multipart parser has already spooled it."""
    if file.size is not None:
        return file.size
    pos = file.file.tell()
    file.file.seek(0, os.SEEK_END)
    size = file.file.tell()
    file.file.seek(pos)
    return size


def _convert_to_markdown(file: UploadFile) -> tuple[str, PageCounts | None]:
    """The file's text, and for a PDF its page counts (None for any other file).

    Only a PDF has pages this service can read one by one. A .pptx has slides
    (MarkItDown marks each), but they are not counted here; a .docx has no
    fixed pages (Word lays them out when it opens the file); .xlsx, .txt and
    .md have none. Those are measured as a whole by _has_no_text.

    The conversion itself runs in a child process bounded in memory and time
    (_run_converter); over either bound the file is refused with
    FILE_TOO_HEAVY and this process is untouched.
    """
    fd, tmp_path = tempfile.mkstemp(suffix=_temp_suffix(file.filename))
    os.close(fd)
    try:
        with open(tmp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        _check_archive(tmp_path)
        return _run_converter(tmp_path)
    finally:
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


def _convert_path(path: str) -> tuple[str, PageCounts | None]:
    """MarkItDown, then for a PDF the reading-order pass and the page counts.

    A PDF gets a first look (_look_at_pdf): when none of its pages has text it
    is done, without the converter. It runs inside the bounded child
    (_convert_child), or in this process where the bounds are not available
    (_isolation_supported)."""
    is_pdf = _is_pdf(path)
    looks = (_look_at_pdf(path) if is_pdf else None) or []
    stamped = _stamped_pages(looks)
    # "drawn": a file that draws nothing at all has no pictures to speak of, and
    # may be a bomb (tests/pdf_bombs.py); it takes the ordinary road.
    if any(k.drawn for k in looks) and all(k.letters < MIN_PAGE_LETTERS or i in stamped for i, k in enumerate(looks)):
        read = frozenset(i for i, k in enumerate(looks) if k.text_objects)
        pages = _pdf_page_counts(path, stamped, len(looks), read)
        if pages is not None and pages.total == len(looks) == pages.no_text:
            print(f"no text on any of {pages.total} pages: converter skipped", flush=True)
            return "", pages
    md = MarkItDown()
    result = md.convert(path)
    text = result.text_content or ""
    if is_pdf:
        return _pdf_in_reading_order(path, text), _pdf_page_counts(path, stamped, len(looks))
    return text, None


# ---------------------------------------------------------------------------
# THE CONVERSION, BOUNDED IN MEMORY AND TIME.
#
# MAX_INGEST_BYTES bounds the upload and MAX_CONVERTED_CHARS the text that
# comes out, but nothing bounded what the converter holds or how long it runs
# on the way. A PDF is a set of compressed streams: a few hundred KB can
# decompress to gigabytes (deflate reaches about 1000:1), and pdfminer keeps
# every operand of a content stream until an operator arrives and builds one
# object per drawn letter. Measured on main (ccc2b63, tests/pdf_bombs.py): a
# 0.5 MB legitimate 1,000-page text PDF peaked at 9.7 GB, and the generated
# bombs grow without bound. The conversion used to run in the web process
# itself, ON the event loop, so one such file stalled every request (/embed,
# which every Ask question uses, included) and an out-of-memory kill took the
# whole service down for every user.
#
# Now every conversion runs in a child process forked from a clean forkserver
# (never from this threaded process). The parent, in a worker thread so the
# event loop keeps serving, watches the child's resident memory every
# CONVERT_POLL_S and its wall clock, and kills it at CONVERT_MAX_RSS_BYTES or
# CONVERT_TIMEOUT_S. RLIMIT_AS in the child is a backstop for one allocation
# too fast to be seen between two polls. At most CONVERT_CONCURRENCY run at
# once, so the service's worst case is that many times the cap, not the sum
# of every upload in flight. Over a bound, the file is refused with
# FILE_TOO_HEAVY (422, like the content caps) before chunking, so nothing
# reaches Voyage, and the row is marked error by the existing failure path.
# The limits and how they were chosen: PR "PDF memory guard", report.md.
CONVERT_MAX_RSS_BYTES = int(os.environ.get("CONVERT_MAX_RSS_BYTES", 1536 * 1024 * 1024))
CONVERT_TIMEOUT_S = float(os.environ.get("CONVERT_TIMEOUT_S", 180))
CONVERT_CONCURRENCY = int(os.environ.get("CONVERT_CONCURRENCY", 2))
# Address space the child may add over what it holds when the conversion
# starts. Larger than the resident cap on purpose: address space is not memory
# (thread stacks and malloc arenas reserve far more than they touch), and this
# limit is only the backstop; the resident cap is the bound.
CONVERT_AS_HEADROOM_BYTES = 4 * CONVERT_MAX_RSS_BYTES
CONVERT_POLL_S = 0.02
FILE_TOO_HEAVY = "file_too_heavy"


class ConversionFailed(Exception):
    """The converter raised; the message is the converter's own, as before."""


def _isolation_supported() -> bool:
    """A forkserver, /proc and RLIMIT_AS: Linux, which is what Railway runs.

    Elsewhere (a developer's Windows or macOS checkout) the conversion runs in
    this process exactly as it did before, unbounded, so the tests that do not
    need the bounds still run there; the bound tests skip."""
    return (
        sys.platform.startswith("linux")
        and "forkserver" in multiprocessing.get_all_start_methods()
        and os.path.exists("/proc/self/statm")
    )


_MP_CONTEXT = None


def _mp_context():
    global _MP_CONTEXT
    if _MP_CONTEXT is None:
        ctx = multiprocessing.get_context("forkserver")
        # The forkserver imports this module once; each conversion is then a
        # fork of that single-threaded server, which costs milliseconds, not
        # the seconds a fresh interpreter importing MarkItDown would.
        ctx.set_forkserver_preload([__name__])
        _MP_CONTEXT = ctx
    return _MP_CONTEXT


def _rss_bytes(pid: int) -> int | None:
    try:
        with open(f"/proc/{pid}/statm") as fp:
            return int(fp.read().split()[1]) * os.sysconf("SC_PAGE_SIZE")
    except (OSError, ValueError, IndexError):
        return None


def _status_kb(field: str) -> int | None:
    try:
        with open("/proc/self/status") as fp:
            for line in fp:
                if line.startswith(field + ":"):
                    return int(line.split()[1])
    except (OSError, ValueError, IndexError):
        return None
    return None


def _convert_child(conn, path: str) -> None:
    """In the child: convert, and send back one tagged tuple.

    ("ok", text, pages, peak_kb) | ("too_long", n) | ("memory",) |
    ("error", message). Text over MAX_CONVERTED_CHARS is never sent: only its
    length crosses back, so the parent never holds it either."""
    try:
        vm_kb = _status_kb("VmSize")
        if vm_kb is not None:
            limit = vm_kb * 1024 + CONVERT_AS_HEADROOM_BYTES
            resource.setrlimit(resource.RLIMIT_AS, (limit, limit))
        text, pages = _convert_path(path)
        if len(text) > MAX_CONVERTED_CHARS:
            stripped = _strip_nul(text)
            if len(stripped) > MAX_CONVERTED_CHARS:
                conn.send(("too_long", len(stripped)))
                return
            text = stripped
        conn.send(("ok", text, pages, _status_kb("VmHWM")))
    except MemoryError:
        conn.send(("memory",))
    except Exception as e:  # noqa: BLE001 - reported to the parent as before
        conn.send(("error", str(e)))
    finally:
        conn.close()


def _too_heavy(reason: str) -> HTTPException:
    return HTTPException(status_code=422, detail=f"{FILE_TOO_HEAVY}: {reason}")


def _run_converter(path: str) -> tuple[str, PageCounts | None]:
    """_convert_path(path) in a bounded child; blocking, call it off the loop."""
    if not _isolation_supported():
        return _convert_path(path)
    ctx = _mp_context()
    parent_conn, child_conn = ctx.Pipe(duplex=False)
    proc = ctx.Process(target=_convert_child, args=(child_conn, path), daemon=True)
    started = time.monotonic()
    proc.start()
    child_conn.close()
    peak = 0
    msg = None
    try:
        while True:
            if parent_conn.poll(CONVERT_POLL_S):
                try:
                    msg = parent_conn.recv()
                except EOFError:
                    msg = None  # died without a word: killed, or crashed
                break
            if not proc.is_alive():
                if parent_conn.poll(0):
                    continue  # it answered and exited between two checks
                break
            rss = _rss_bytes(proc.pid)
            if rss is not None:
                peak = max(peak, rss)
                if rss > CONVERT_MAX_RSS_BYTES:
                    proc.kill()
                    print(f"convert: killed at {rss} bytes resident", flush=True)
                    raise _too_heavy(f"memory (over {CONVERT_MAX_RSS_BYTES} bytes)")
            if time.monotonic() - started > CONVERT_TIMEOUT_S:
                proc.kill()
                print(f"convert: killed after {CONVERT_TIMEOUT_S:g} s", flush=True)
                raise _too_heavy(f"time (over {CONVERT_TIMEOUT_S:g} s)")
    finally:
        parent_conn.close()
        proc.join(5)
        if proc.is_alive():
            proc.kill()
            proc.join(5)
    secs = time.monotonic() - started
    if msg is None:
        print(f"convert: child ended with code {proc.exitcode} after {secs:.1f} s", flush=True)
        raise _too_heavy(f"converter ended (code {proc.exitcode})")
    kind = msg[0]
    if kind == "ok":
        _, text, pages, peak_kb = msg
        print(f"convert: {secs:.1f} s, peak {peak_kb} kB resident", flush=True)
        return text, pages
    if kind == "too_long":
        # The same refusal, in the same words, as the check in /ingest.
        raise HTTPException(
            status_code=422,
            detail=f"{TEXT_TOO_LONG}: {msg[1]} characters (cap {MAX_CONVERTED_CHARS})",
        )
    if kind == "memory":
        print(f"convert: out of address space after {secs:.1f} s", flush=True)
        raise _too_heavy(f"memory (over {CONVERT_MAX_RSS_BYTES} bytes)")
    raise ConversionFailed(msg[1])


_CONVERT_SLOTS = asyncio.Semaphore(CONVERT_CONCURRENCY)


async def _convert_bounded(file: UploadFile) -> tuple[str, PageCounts | None]:
    """At most CONVERT_CONCURRENCY conversions at once, off the event loop."""
    async with _CONVERT_SLOTS:
        return await asyncio.to_thread(_convert_to_markdown, file)


def _check_archive(path: str) -> None:
    """Refuse a zip whose declared contents are over the archive caps.

    By content, not by name, so a renamed file is checked too. Reads only the
    central directory; nothing is inflated. A file that is not a zip, or a zip
    too broken to list, is left to the converter, which fails it as before.
    """
    if not zipfile.is_zipfile(path):
        return
    try:
        with zipfile.ZipFile(path) as zf:
            infos = zf.infolist()
    except (zipfile.BadZipFile, OSError):
        return
    total = sum(i.file_size for i in infos)
    if len(infos) > MAX_ARCHIVE_ENTRIES or total > MAX_ARCHIVE_BYTES:
        raise HTTPException(
            status_code=422,
            detail=(
                f"{ARCHIVE_TOO_LARGE}: {len(infos)} entries, {total} bytes uncompressed "
                f"(caps {MAX_ARCHIVE_ENTRIES} entries, {MAX_ARCHIVE_BYTES} bytes)"
            ),
        )


def _is_pdf(path: str) -> bool:
    """By content, not by name: a PDF carries %PDF- in its first 1 KB."""
    with open(path, "rb") as fp:
        return b"%PDF-" in fp.read(1024)


async def _record_pages(sb: AsyncClient, document_id: str, pages: PageCounts) -> None:
    """Best-effort write of a PDF's page counts. Never raises.

    Its own update, after the ready write, so an upload never depends on it.
    The two columns (pages_total, pages_no_text) exist only once the owner has
    added them; until then PostgREST refuses the unknown columns, this logs one
    line, and the upload is unchanged.
    """
    try:
        await (
            sb.table("documents")
            .update({"pages_total": pages.total, "pages_no_text": pages.no_text})
            .eq("id", document_id)
            .execute()
        )
    except Exception as e:  # noqa: BLE001 - diagnostics only
        print(f"_record_pages failed for {document_id}: {type(e).__name__}", flush=True)


@app.post("/ingest")
async def ingest(
    file: UploadFile = File(...),
    document_id: str = Form(...),
    kb_id: str = Form(...),
    authorization: str | None = Header(default=None),
    x_supabase_token: str | None = Header(default=None),
):
    """Convert -> chunk -> embed -> PERSIST, and own the terminal document status.

    (b1) Replaced `/convert`, which returned every chunk's 1024-float embedding
    plus the full markdown inline for the caller to insert. Two things are fixed
    by moving the writes here: that 9-13x return blob no longer crosses the
    network or gets materialized in the caller's memory, and the document can no
    longer be stranded at `processing` by a caller that dies after we succeed —
    because the `ready` transition happens here, before the ack is sent. The
    `/convert` compatibility shim that served the switch-over is deleted (PR C of
    the b1 sequence): nothing calls it, and a caller that still did would get a
    loud 404.

    Two credentials, two different jobs. `Authorization` is INGESTION_TOKEN (or
    INGESTION_TOKEN_NEXT during a rotation, see _check_auth) and proves the
    caller is our own backend. `X-Supabase-Token` is the END USER's
    Supabase access token and is the only thing that authorizes a database write
    — it is used as a bearer on the anon key, so RLS decides what may be touched.
    """
    _check_auth(authorization)
    if not x_supabase_token:
        raise HTTPException(status_code=401, detail="Missing X-Supabase-Token")
    # Before any Supabase call, like the 401s above: the row is still
    # `processing`, and the caller's failure guard writes the error, as it does
    # for an auth refusal (src/app/api/ingest/route.ts:319).
    if _upload_size(file) > MAX_INGEST_BYTES:
        raise HTTPException(status_code=413, detail="File too large")

    # Built before the expensive work so a bad/expired user token fails fast, and
    # so the failure writer below is always available once conversion starts.
    sb = await _user_client(x_supabase_token)
    await _load_owned_document(sb, document_id, kb_id)

    tally = _start_voyage_tally()
    try:
        markdown_text, pages = await _convert_bounded(file)
        markdown_text = _strip_nul(markdown_text)
        # Before chunking and Voyage: an over-long text costs only its
        # conversion. 422 and the code reach the upload route, which tells the
        # student; _mark_error below records the same line on the row.
        if len(markdown_text) > MAX_CONVERTED_CHARS:
            raise HTTPException(
                status_code=422,
                detail=f"{TEXT_TOO_LONG}: {len(markdown_text)} characters (cap {MAX_CONVERTED_CHARS})",
            )
        # A file whose pages hold nothing but page numbers, stamps or picture
        # placeholders has no text: no chunks, nothing sent to Voyage,
        # chunk_count 0. Nothing stored either: enough placeholders would pass
        # the summary's and the quiz's 200-character check, and be paid for.
        if _has_no_text(markdown_text, pages, file.filename):
            markdown_text = ""
        chunks = _chunk_text(markdown_text)
        _assign_pages(markdown_text, chunks, _page_layout(markdown_text, pages, file.filename))
        if chunks:
            embeddings = await _embed([c["content"] for c in chunks], input_type="document")
            if len(embeddings) != len(chunks):
                raise RuntimeError("chunk/embedding count mismatch")
            for c, emb in zip(chunks, embeddings):
                c["embedding"] = emb

        await _persist(sb, document_id, kb_id, markdown_text, chunks)
    except HTTPException as e:
        await _mark_error(sb, document_id, str(e.detail))
        # A Voyage batch that failed after earlier ones were paid: the count
        # rides on the error, in FastAPI's own {"detail": ...} shape. Only then:
        # every refusal before Voyage (the content caps) keeps its exact body.
        if tally["tokens"] > 0:
            return JSONResponse(status_code=e.status_code, content={"detail": e.detail, "voyage_tokens": _voyage_tokens(tally)})
        raise
    except Exception as e:
        await _mark_error(sb, document_id, str(e))
        # Voyage may already have been paid (a failed persist): the count goes
        # back with the 500 so the web app still records the spend.
        return JSONResponse(status_code=500, content={"error": str(e), "voyage_tokens": _voyage_tokens(tally)})

    # Small ack by design: no embeddings, no markdown. The caller already knows
    # the filename and does not need the content back — it is in the database.
    # After the ready write and outside the try, so it cannot turn a stored
    # document into an error.
    if pages is not None:
        await _record_pages(sb, document_id, pages)

    return {
        "document_id": document_id,
        "chunk_count": len(chunks),
        "status": "ready",
        # What Voyage counted for this file (null if it did not say).
        "voyage_tokens": _voyage_tokens(tally),
        # A PDF's pages and how many have no text; null for any other file.
        "pages_total": pages.total if pages is not None else None,
        "pages_no_text": pages.no_text if pages is not None else None,
    }


class EmbedRequest(BaseModel):
    text: str
    input_type: Literal["query", "document"] = "query"


@app.post("/embed")
async def embed_endpoint(
    payload: EmbedRequest = Body(...),
    authorization: str | None = Header(default=None),
):
    """Embed a single string. Used by the agent to embed user queries."""
    _check_auth(authorization)
    # After the token check, so an unauthenticated caller learns nothing about
    # the cap; before Voyage, so an over-long text costs nothing.
    if len(payload.text) > MAX_EMBED_CHARS:
        raise HTTPException(
            status_code=413,
            detail=f"Text longer than {MAX_EMBED_CHARS} characters",
        )
    tally = _start_voyage_tally()
    [vector] = await _embed([payload.text], input_type=payload.input_type)
    return {"embedding": vector, "model": VOYAGE_MODEL, "dim": EMBED_DIM, "voyage_tokens": _voyage_tokens(tally)}

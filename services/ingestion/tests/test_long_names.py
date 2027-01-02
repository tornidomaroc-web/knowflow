"""A student's file name must never decide whether the file can be read.

Production, 2027-01-01: a .docx with a long Arabic name failed twice with
"[Errno 36] File name too long: '/tmp/tmp..._D9_85_D9_84_...docx'". The name had
arrived percent-encoded (six characters per Arabic letter) and the whole of it
was the temp file's suffix. These tests drive the real /ingest endpoint with the
real conversion; only the network edges are replaced. Put the old suffix back
and the long-name tests fail.
"""
import io
import os
import re
import sys
from pathlib import Path
from urllib.parse import quote

import pytest

os.environ.setdefault("INGESTION_TOKEN", "test-token")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import main  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from test_chunk_pages import _pptx  # noqa: E402
from test_content_caps import _docx  # noqa: E402
from test_first_look import _docx as _picture_docx  # noqa: E402
from test_no_text_pages import _pdf  # noqa: E402

TEXT = "Lecture 1: supply and demand meet where the market clears."
ARABIC = "ملخص محاضرات الاقتصاد الجزئي للفصل الأول مع التمارين المحلولة "
# What a temp file may be called: mkstemp's own letters, then an accepted extension.
TEMP_NAME = re.compile(r"tmp[a-z0-9_]{8}(\.(pdf|docx|pptx|xlsx|txt|md))?", re.IGNORECASE)


def _xlsx() -> bytes:
    from openpyxl import Workbook

    wb = Workbook()
    wb.active.append([TEXT, 12])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


FILES = {
    "pdf": lambda: _pdf([TEXT, TEXT]),
    "docx": lambda: _docx([TEXT]),
    "pptx": lambda: _pptx([("Economics", TEXT), ("Prices", TEXT)]),
    "xlsx": _xlsx,
    "txt": lambda: TEXT.encode(),
    "md": lambda: f"# Economics\n\n{TEXT}\n".encode(),
}


def _encoded(ext: str, size: int) -> str:
    """A percent-encoded Arabic name of exactly `size` bytes, extension included."""
    room = size - len(ext) - 1
    stem = quote(ARABIC * 10)[: room - room % 3]
    stem = stem[: stem.rindex("%")] if len(stem) > room else stem
    name = f"{stem}{'x' * (room - len(stem))}.{ext}"
    assert len(name.encode()) == size
    return name


def _raw_arabic(ext: str, size: int) -> str:
    """An Arabic name, not encoded, of exactly `size` UTF-8 bytes."""
    stem = (ARABIC * 10).encode()[: size - len(ext) - 1].decode("utf-8", "ignore")
    name = f"{stem}{'x' * (size - len(ext) - 1 - len(stem.encode()))}.{ext}"
    assert len(name.encode()) == size
    return name


@pytest.fixture
def seen(monkeypatch):
    out: dict = {"paths": []}

    async def fake_user_client(token):
        return object()

    async def fake_load(sb, document_id, kb_id):
        return {"id": document_id, "kb_id": kb_id}

    async def fake_embed(texts, input_type):
        return [[0.0] * main.EMBED_DIM for _ in texts]

    async def fake_persist(sb, document_id, kb_id, markdown_text, chunks):
        out["markdown"] = markdown_text
        out["chunks"] = [(c["content"], c["page_start"], c["page_end"], c["page_kind"]) for c in chunks]

    async def fake_mark_error(sb, document_id, message):
        out["error"] = message

    async def fake_record_pages(sb, document_id, pages):
        pass

    real_run = main._run_converter

    def watched_run(path):
        out["paths"].append(path)
        return real_run(path)

    monkeypatch.setattr(main, "_user_client", fake_user_client)
    monkeypatch.setattr(main, "_load_owned_document", fake_load)
    monkeypatch.setattr(main, "_embed", fake_embed)
    monkeypatch.setattr(main, "_persist", fake_persist)
    monkeypatch.setattr(main, "_mark_error", fake_mark_error)
    monkeypatch.setattr(main, "_record_pages", fake_record_pages)
    monkeypatch.setattr(main, "_run_converter", watched_run)
    return out


def _ingest(name: str, data: bytes):
    """Post the multipart body byte for byte as the web app's fetch writes it:
    the name as UTF-8, with only quotes and line breaks escaped (the test
    client would escape backslashes too)."""
    sent = name.replace("\r", "%0D").replace("\n", "%0A").replace('"', "%22")
    parts = [f'--b\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in (("document_id", "doc-1"), ("kb_id", "kb-1"))]
    parts.append(f'--b\r\nContent-Disposition: form-data; name="file"; filename="{sent}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode() + data + b"\r\n--b--\r\n")
    return TestClient(main.app).post(
        "/ingest",
        headers={"Authorization": "Bearer test-token", "X-Supabase-Token": "user", "Content-Type": "multipart/form-data; boundary=b"},
        content=b"".join(parts),
    )


def _result(seen: dict, name: str, data: bytes) -> tuple:
    """Everything /ingest made of the file, and a check on where it was written."""
    seen.pop("error", None)
    seen["paths"].clear()
    resp = _ingest(name, data)
    assert resp.status_code == 200, resp.text
    assert "error" not in seen, seen["error"]
    (path,) = seen["paths"]
    assert TEMP_NAME.fullmatch(os.path.basename(path)), path
    assert os.path.dirname(path) == main.tempfile.gettempdir()
    assert not os.path.exists(path), "the temp file was left behind"
    return resp.json(), seen["markdown"], seen["chunks"]


@pytest.mark.parametrize("ext", FILES)
def test_a_long_arabic_name_reads_as_a_short_one(seen, ext):
    data = FILES[ext]()
    names = (_encoded(ext, 255), _encoded(ext, 256), _raw_arabic(ext, 255), _raw_arabic(ext, 256), _encoded(ext, 600))
    long = [_result(seen, name, data) for name in names]
    assert seen["paths"][0].endswith(f".{ext}")
    short = _result(seen, f"notes.{ext}", data)
    assert "supply and demand" in short[1] and short[2], "the fixture has no text"
    if ext in ("pdf", "pptx"):
        assert short[2][0][1:] == (1, 2, "page" if ext == "pdf" else "slide")
    assert long == [short] * len(names)


def test_the_name_still_says_a_picture_only_docx_has_no_text(seen):
    ack, markdown, chunks = _result(seen, _encoded("docx", 255), _picture_docx(3))
    assert ack["chunk_count"] == 0 and markdown == "" and chunks == []


@pytest.mark.parametrize("name", [
    "ملخص.الفصل.الأول.docx",
    "ملخص الفصل  الأول .docx",
    "ملخص.pdf.docx",
    "ملخص.DOCX",
    "../../etc/ملخص.docx",
    "..\\..\\ملخص.docx",
    "C:\\Users\\طالب\\ملخص.docx",
    'ملخص "1".docx',
    "...docx",
    ".docx",
    "ملخص بلا امتداد",
    "ملخص.exe",
    "ملخص.docx/",
    "%2E%2E%2F" * 40 + "x.docx",
])
def test_awkward_names_still_convert(seen, name):
    """No extension included: the converter then knows the type by content."""
    data = FILES["docx"]()
    assert _result(seen, name, data) == _result(seen, "notes.docx", data)


@pytest.mark.parametrize("name, suffix", [
    ("a.docx", ".docx"), ("a.PDF", ".PDF"), ("a.pdf.docx", ".docx"), ("a b.c.md", ".md"),
    ("dir.pdf/notes", ""), ("dir.pdf\\notes", ""), ("a.docx/../b", ""), ("a.pdf\x00", ".pdf"),
    ("a.pdf ", ""), ("a.ＰＤＦ", ""), ("a.exe", ""), (".pdf", ""), ("a.", ""), ("..", ""), ("", ""), (None, ""),
])
def test_only_an_accepted_extension_reaches_the_path(name, suffix):
    assert main._temp_suffix(name) == suffix

#!/usr/bin/env python3
"""Local PDF retrieval foundation. No model API, network calls, or account required.

Install PyMuPDF separately. Index and output stay on the user's machine.
Search is lexical FTS5, not vector or semantic retrieval. PDF page numbers are
one-based physical pages, not necessarily printed textbook page labels.
"""
import argparse
import hashlib
import json
import re
import sqlite3
from pathlib import Path

DEFAULT_DB = Path(".mathcs-local/knowledge.sqlite3")

def open_db(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.execute("""CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5(
        document_id UNINDEXED, title, pdf_page UNINDEXED, ordinal UNINDEXED,
        body, tokenize='unicode61')""")
    return db

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as source:
        for buf in iter(lambda: source.read(1024 * 1024), b""):
            h.update(buf)
    return h.hexdigest()

def chunks(blocks, max_chars=2200):
    """Preserve block boundaries when possible. Do not span physical pages."""
    current = ""
    for block in blocks:
        block = block.strip()
        if not block:
            continue
        while len(block) > max_chars:
            if current:
                yield current
                current = ""
            end = block.rfind(" ", 0, max_chars)
            end = end if end > max_chars // 2 else max_chars
            yield block[:end].strip()
            block = block[end:].strip()
        if not block:
            continue
        if current and len(current) + len(block) + 2 > max_chars:
            yield current
            current = ""
        current = (current + "\n\n" + block).strip()
    if current:
        yield current

def ingest(db, path, title):
    try:
        import pymupdf
    except ImportError as exc:
        raise SystemExit("Install PyMuPDF in a virtual environment first: pip install pymupdf") from exc
    document_id = digest(path)
    total = 0
    with db, pymupdf.open(path) as doc:
        if doc.needs_pass:
            raise SystemExit("Password-protected PDF is not supported.")
        db.execute("DELETE FROM passages WHERE document_id=?", (document_id,))
        for page in doc:
            text_blocks = [b[4] for b in page.get_text("blocks", sort=True) if b[6] == 0]
            for ordinal, body in enumerate(chunks(text_blocks), 1):
                db.execute("INSERT INTO passages VALUES (?, ?, ?, ?, ?)",
                           (document_id, title, page.number + 1, ordinal, body))
                total += 1
        if not total:
            raise SystemExit("No text extracted. Scanned PDFs require an OCR workflow; no index committed.")
    return {"document_id": document_id, "title": title, "chunks": total}

def search(db, query, limit):
    terms = re.findall(r"\w+", query, flags=re.UNICODE)[:20]
    if not terms:
        return []
    match = " OR ".join('"' + t + '"' for t in terms)
    rows = db.execute("""SELECT document_id,title,pdf_page,ordinal,body
                        FROM passages WHERE passages MATCH ?
                        ORDER BY bm25(passages, 0, 0.3, 0, 0, 1)
                        LIMIT ?""", (match, min(max(limit, 1), 20)))
    return [{"document_id": doc, "title": title, "pdf_page": page,
             "chunk": ordinal, "text": body} for doc, title, page, ordinal, body in rows]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    sub = parser.add_subparsers(dest="command", required=True)
    add = sub.add_parser("ingest")
    add.add_argument("pdf", type=Path)
    add.add_argument("--title")
    find = sub.add_parser("search")
    find.add_argument("query")
    find.add_argument("--limit", type=int, default=5)
    args = parser.parse_args()
    db = open_db(args.db)
    try:
        if args.command == "ingest":
            result = ingest(db, args.pdf, args.title or args.pdf.stem)
        else:
            result = search(db, args.query, args.limit)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    finally:
        db.close()

if __name__ == "__main__":
    main()

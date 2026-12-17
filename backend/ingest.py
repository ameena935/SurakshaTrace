"""Phase 1: Rule-aware PDF ingestion and FAISS index builder for SurakshaTrace."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

import faiss
import numpy as np
from dotenv import load_dotenv
from sentence_transformers import SentenceTransformer

try:
    import pymupdf as fitz  # PyMuPDF >= 1.24
except ImportError:  # pragma: no cover
    import fitz

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
PDF_PATH = DATA_DIR / "gsr_signals_subset.pdf"
INDEX_PATH = DATA_DIR / "gsr_index.faiss"
METADATA_PATH = DATA_DIR / "metadata.json"

# Split right before the start of each Chapter III General Rule or Subsidiary Rule
# Matches e.g. 3.01, 3.85, SR 3.04, S.R.3.07.1, S.R. 3.14.1 (and ignores 3.1 sub-bullets)
RULE_SPLIT_RE = re.compile(
    r"(?=^\s*(?:S\.?R\.?\s*)?3\.\d{2,3}(?:\.\d+)*\b)",
    re.MULTILINE | re.IGNORECASE,
)
RULE_HEADER_RE = re.compile(
    r"^\s*((?:S\.?R\.?\s*)?3\.\d{2,3}(?:\.\d+)*)\b",
    re.IGNORECASE,
)
# Generic rule splitter for uploaded Zonal Subsidiary Rules, Correction Slips, or SWRs
GENERIC_RULE_SPLIT_RE = re.compile(
    r"(?=^\s*(?:S\.?R\.?\s*)?\d{1,2}\.\d{2,3}(?:\.\d+)*\b)",
    re.MULTILINE | re.IGNORECASE,
)
GENERIC_RULE_HEADER_RE = re.compile(
    r"^\s*((?:S\.?R\.?\s*)?\d{1,2}\.\d{2,3}(?:\.\d+)*)\b",
    re.IGNORECASE,
)
CHAPTER_III_START_RE = re.compile(r"^\s*CHAPTER\s*-?\s*III\b", re.MULTILINE | re.IGNORECASE)
CHAPTER_IV_START_RE = re.compile(r"^\s*CHAPTER\s*-?\s*IV\b", re.MULTILINE | re.IGNORECASE)
MIN_CHUNK_CHARS = 40
EMBED_MODEL_NAME = "all-MiniLM-L6-v2"


def normalize_rule_id(raw_id: str) -> str:
    """Normalize 'S.R.3.07.1' or 'SR  3.04' -> 'SR 3.07.1' / 'SR 3.04'."""
    cleaned = re.sub(r"\s+", " ", raw_id).strip()
    cleaned = re.sub(r"^S\.?R\.?\s*", "SR ", cleaned, flags=re.IGNORECASE)
    return cleaned


def extract_rule_chunks(pdf_path: Path, page_offset: int = 0) -> list[dict]:
    """Read PDF page-by-page and split Chapter III into intact rule chunks."""
    if not pdf_path.exists():
        raise FileNotFoundError(
            f"Rulebook PDF not found at {pdf_path}. "
            "Place gsr_signals_subset.pdf inside data/ before running ingestion."
        )

    doc = fitz.open(pdf_path)
    chunks: list[dict] = []
    current_chunk: dict | None = None

    def flush_current() -> None:
        nonlocal current_chunk
        if current_chunk is not None:
            cleaned = current_chunk["text"].strip()
            if len(cleaned) >= MIN_CHUNK_CHARS:
                current_chunk["text"] = cleaned
                chunks.append(current_chunk)
            current_chunk = None

    try:
        # Detect whether this is a full G&SR manual (contains CHAPTER III ... CHAPTER IV)
        # or already a Chapter-III-only subset PDF. Skip Table of Contents pages ("Rule No." / "CONTENTS").
        page_texts = [(page.get_text("text") or "").replace("\r\n", "\n") for page in doc]
        def is_toc(txt: str) -> bool:
            return "Rule No." in txt or "CONTENTS" in txt.upper()

        ch3_start_idx = next(
            (
                i
                for i, txt in enumerate(page_texts)
                if not is_toc(txt) and CHAPTER_III_START_RE.search(txt) and "3.01" in txt
            ),
            0,
        )
        ch4_start_idx = next(
            (
                i
                for i, txt in enumerate(page_texts)
                if i > ch3_start_idx and not is_toc(txt) and CHAPTER_IV_START_RE.search(txt)
            ),
            len(page_texts),
        )

        for page_idx in range(ch3_start_idx, ch4_start_idx):
            raw_text = page_texts[page_idx]
            if not raw_text.strip():
                continue

            page_number = page_idx + 1 + page_offset
            segments = RULE_SPLIT_RE.split(raw_text)

            for segment in segments:
                stripped = segment.strip()
                if not stripped:
                    continue

                header_match = RULE_HEADER_RE.match(stripped)
                if header_match:
                    flush_current()
                    current_chunk = {
                        "rule_id": normalize_rule_id(header_match.group(1)),
                        "page": page_number,
                        "text": stripped,
                    }
                elif current_chunk is not None:
                    # Continuation of a rule spanning across page boundary
                    current_chunk["text"] = f"{current_chunk['text']}\n{stripped}"
    finally:
        doc.close()

    flush_current()
    return chunks


def _fixed_size_overlap_chunks(
    text: str,
    page_number: int,
    chunk_size: int = 800,
    overlap: int = 150,
) -> list[dict]:
    """Fallback fixed-size overlap chunking preserving page number when no rule headers exist."""
    cleaned = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(cleaned) < MIN_CHUNK_CHARS:
        return []
    if len(cleaned) <= chunk_size:
        return [{"rule_id": f"P{page_number}-S1", "page": page_number, "text": cleaned}]

    out: list[dict] = []
    start = 0
    step = max(1, chunk_size - overlap)
    part = 1
    while start < len(cleaned):
        piece = cleaned[start : start + chunk_size].strip()
        if len(piece) >= MIN_CHUNK_CHARS:
            out.append({"rule_id": f"P{page_number}-S{part}", "page": page_number, "text": piece})
            part += 1
        if start + chunk_size >= len(cleaned):
            break
        start += step
    return out


def extract_generic_rule_chunks(
    pdf_path: Path,
    page_offset: int = 0,
    rulebook_id: str = "",
    rulebook_name: str = "",
) -> list[dict]:
    """Extract selectable text page-by-page; chunk by rule headers or fallback fixed-size overlap."""
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF not found at {pdf_path}")

    doc = fitz.open(pdf_path)
    chunks: list[dict] = []
    current_chunk: dict | None = None
    total_selectable_chars = 0

    def flush_current() -> None:
        nonlocal current_chunk
        if current_chunk is not None:
            cleaned = current_chunk["text"].strip()
            if len(cleaned) >= MIN_CHUNK_CHARS:
                current_chunk["text"] = cleaned
                chunks.append(current_chunk)
            current_chunk = None

    try:
        page_texts: list[tuple[int, str]] = []
        for page_idx, page in enumerate(doc):
            raw_text = (page.get_text("text") or "").replace("\r\n", "\n")
            total_selectable_chars += len(raw_text.strip())
            page_texts.append((page_idx + 1 + page_offset, raw_text))

        if total_selectable_chars < 50:
            raise ValueError(
                "No selectable text found in the uploaded PDF (fewer than 50 readable characters; it appears to be a scanned image PDF). "
                "Please run OCR or upload a text-based PDF."
            )

        for page_number, raw_text in page_texts:
            if not raw_text.strip():
                continue
            for segment in GENERIC_RULE_SPLIT_RE.split(raw_text):
                stripped = segment.strip()
                if not stripped:
                    continue
                header_match = GENERIC_RULE_HEADER_RE.match(stripped)
                if header_match:
                    flush_current()
                    current_chunk = {
                        "rule_id": normalize_rule_id(header_match.group(1)),
                        "page": page_number,
                        "text": stripped,
                    }
                elif current_chunk is not None:
                    current_chunk["text"] = f"{current_chunk['text']}\n{stripped}"

        flush_current()

        # Fallback fixed-size overlap chunking if no Rule X.XX headers were found
        if not chunks:
            for page_number, raw_text in page_texts:
                chunks.extend(_fixed_size_overlap_chunks(raw_text, page_number))
    finally:
        doc.close()

    if rulebook_id or rulebook_name:
        for ch in chunks:
            if rulebook_id:
                ch["rulebook_id"] = rulebook_id
            if rulebook_name:
                ch["rulebook_name"] = rulebook_name

    return chunks


def embed_chunk_texts(
    chunks: list[dict],
    model_name: str = EMBED_MODEL_NAME,
    embedder: SentenceTransformer | None = None,
) -> np.ndarray:
    """Compute normalized float32 embeddings for a list of chunk dicts."""
    if not chunks:
        raise ValueError("No valid rule chunks (>= 40 chars) were extracted from the PDF.")

    if embedder is None:
        print(f"Loading embedding model '{model_name}'...")
        try:
            embedder = SentenceTransformer(model_name, local_files_only=True)
        except Exception:
            embedder = SentenceTransformer(model_name)

    texts = [chunk["text"] for chunk in chunks]
    embeddings = embedder.encode(
        texts,
        normalize_embeddings=True,
        show_progress_bar=False,
        convert_to_numpy=True,
    )
    return np.asarray(embeddings, dtype=np.float32)


def build_faiss_index(
    chunks: list[dict],
    model_name: str = EMBED_MODEL_NAME,
    embedder: SentenceTransformer | None = None,
) -> tuple[faiss.IndexFlatIP, np.ndarray]:
    """Embed rule chunks with normalized vectors and build an Inner Product FAISS index."""
    embeddings = embed_chunk_texts(chunks, model_name=model_name, embedder=embedder)
    dim = embeddings.shape[1]
    index = faiss.IndexFlatIP(dim)
    index.add(embeddings)
    return index, embeddings


def ingest_pdf_bundle(
    pdf_path: Path,
    index_path: Path,
    metadata_path: Path,
    page_offset: int = 0,
    chapter_iii_only: bool = False,
    embedder: SentenceTransformer | None = None,
) -> list[dict]:
    """Extract rule chunks from a PDF and persist FAISS index + metadata.json."""
    chunks = (
        extract_rule_chunks(pdf_path, page_offset=page_offset)
        if chapter_iii_only
        else extract_generic_rule_chunks(pdf_path, page_offset=page_offset)
    )
    index, _ = build_faiss_index(chunks, embedder=embedder)
    index_path.parent.mkdir(parents=True, exist_ok=True)
    faiss.write_index(index, str(index_path))
    with metadata_path.open("w", encoding="utf-8") as f:
        json.dump(chunks, f, indent=2, ensure_ascii=False)
    return chunks


def print_sample_chunks(chunks: list[dict], limit: int = 5, debug: bool = False) -> None:
    """Print summary samples (or every chunk when --debug is enabled) for manual inspection."""
    print(f"\nTotal chunks extracted: {len(chunks)}")
    if debug:
        print("\n--- DEBUG: ALL CHUNKS ---")
        for i, chunk in enumerate(chunks, start=1):
            print(f"\n[{i}] Rule {chunk['rule_id']} | Page {chunk['page']} | {len(chunk['text'])} chars")
            print(chunk["text"])
            print("-" * 60)
        return

    sample_count = min(limit, len(chunks))
    if sample_count == 0:
        return

    # Pick evenly spaced samples across the manual so both early and late rules are visible
    indices = sorted({int(i * (len(chunks) - 1) / max(1, sample_count - 1)) for i in range(sample_count)})
    print(f"\n--- {len(indices)} SAMPLE CHUNKS ---")
    for idx in indices:
        chunk = chunks[idx]
        preview = re.sub(r"\s+", " ", chunk["text"])[:220]
        print(f"#{idx + 1} | Rule {chunk['rule_id']} | Page {chunk['page']} | {len(chunk['text'])} chars")
        print(f"    {preview}{'...' if len(chunk['text']) > 220 else ''}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest G&SR Chapter III PDF into FAISS index.")
    parser.add_argument("--debug", action="store_true", help="Print all extracted rule chunks.")
    args = parser.parse_args()

    load_dotenv(PROJECT_ROOT / ".env")
    page_offset = int(os.getenv("PAGE_OFFSET", "0"))

    try:
        chunks = extract_rule_chunks(PDF_PATH, page_offset=page_offset)
    except FileNotFoundError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)

    index, _ = build_faiss_index(chunks)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    faiss.write_index(index, str(INDEX_PATH))
    with METADATA_PATH.open("w", encoding="utf-8") as f:
        json.dump(chunks, f, indent=2, ensure_ascii=False)

    print(f"Saved FAISS index ({index.ntotal} vectors) -> {INDEX_PATH}")
    print(f"Saved metadata ({len(chunks)} chunks) -> {METADATA_PATH}")
    print_sample_chunks(chunks, limit=5, debug=args.debug)


if __name__ == "__main__":
    main()

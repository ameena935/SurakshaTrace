"""Phase 2: Multi-agent RAG forensic pipeline (Timeline Extractor, SOP Retriever, Deviation Critic)."""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import random
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Callable, Optional

import faiss
import numpy as np
from dotenv import load_dotenv
from google import genai
from google.genai import types
from rank_bm25 import BM25Okapi
from sentence_transformers import SentenceTransformer

# Allow running both as `python backend/agents.py` and `import backend.agents`
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.schemas import (
    AskCitation,
    AskLLMResponse,
    AskResponse,
    AuditResponse,
    AuditSummary,
    AuditTimings,
    AuditVerdict,
    BatchAuditResponse,
    IncidentMetadata,
    RetrievedChunk,
    StepAuditResult,
    TimelineResponse,
    TimelineStep,
)

load_dotenv(PROJECT_ROOT / ".env")

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("surakshatrace.agents")

DATA_DIR = PROJECT_ROOT / "data"
INDEX_PATH = DATA_DIR / "gsr_index.faiss"
METADATA_PATH = DATA_DIR / "metadata.json"
REGISTRY_PATH = DATA_DIR / "rulebooks.json"
LEGACY_REGISTRY_PATH = DATA_DIR / "rulebooks_registry.json"
DEFAULT_PDF_PATH = DATA_DIR / "gsr_signals_subset.pdf"
RULEBOOKS_DIR = DATA_DIR / "rulebooks"
DEFAULT_RULEBOOK_ID = "gsr_ch3"
DEFAULT_RULEBOOK_NAME = "G&SR Ch. III – Signals"
EMBED_MODEL_NAME = "all-MiniLM-L6-v2"

MAX_CRITIC_CHUNK_CHARS = 800

_AUDIT_CACHE: dict[str, AuditResponse] = {}
_CACHE_LOCK = threading.Lock()
_RULEBOOK_LOCK = threading.Lock()
_LOADED_RESOURCES: Optional[tuple[faiss.Index, list[dict], SentenceTransformer, BM25Okapi]] = None


def get_gemini_model() -> str:
    return os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"


def get_sim_threshold() -> float:
    return float(os.getenv("SIM_THRESHOLD", "0.35"))


def get_bm25_min() -> float:
    return float(os.getenv("BM25_MIN", "25.0"))


def get_retrieval_mode() -> str:
    mode = os.getenv("RETRIEVAL_MODE", "hybrid").strip().lower()
    return mode if mode in {"hybrid", "vector"} else "hybrid"


def tokenize_rule_text(text: str) -> list[str]:
    """Lowercase tokenizer preserving railway codes like '3.68', '3.14.1', 'sr', 't/369(3b)', 'calling-on'."""
    lowered = (text or "").lower()
    lowered = re.sub(r"\bs\.?\s*r\.?\s*", "sr ", lowered)
    tokens: list[str] = []
    for raw_tok in re.findall(r"[a-z0-9]+(?:[./-][a-z0-9]+)*(?:\([a-z0-9]+\))?", lowered):
        tokens.append(raw_tok)
        parts = re.findall(r"\d+(?:\.\d+)+|[a-z0-9]+", raw_tok)
        if len(parts) > 1 or parts != [raw_tok]:
            tokens.extend(parts)
    return tokens


@lru_cache(maxsize=1)
def _get_embedder() -> SentenceTransformer:
    try:
        return SentenceTransformer(EMBED_MODEL_NAME, local_files_only=True)
    except Exception:
        return SentenceTransformer(EMBED_MODEL_NAME)


def _count_pdf_pages(pdf_path: Path) -> int:
    if not pdf_path.exists():
        return 0
    try:
        import pymupdf as fitz
    except ImportError:
        import fitz
    try:
        with fitz.open(pdf_path) as doc:
            return len(doc)
    except Exception:
        return 0


def _enrich_rulebook_entry(entry: dict) -> dict:
    """Normalize schema fields (chunk_count, chunks, page_count, enabled, uploaded_at) safely."""
    rb_id = str(entry.get("id") or DEFAULT_RULEBOOK_ID)
    chunks_val = int(entry.get("chunk_count", entry.get("chunks", 0)) or 0)
    page_count_val = entry.get("page_count")
    if page_count_val is None:
        pdf_path = DEFAULT_PDF_PATH if rb_id == DEFAULT_RULEBOOK_ID else (RULEBOOKS_DIR / f"{rb_id}.pdf")
        page_count_val = _count_pdf_pages(pdf_path)
    return {
        "id": rb_id,
        "name": str(entry.get("name") or DEFAULT_RULEBOOK_NAME),
        "chunks": chunks_val,
        "chunk_count": chunks_val,
        "page_count": int(page_count_val or 0),
        "source_filename": str(entry.get("source_filename") or DEFAULT_PDF_PATH.name),
        "uploaded_at": str(entry.get("uploaded_at") or datetime.now(timezone.utc).isoformat()),
        "enabled": bool(entry.get("enabled", True)),
        "is_default": bool(entry.get("is_default", rb_id == DEFAULT_RULEBOOK_ID)),
    }


def _read_registry() -> list[dict]:
    """Read or initialize data/rulebooks.json safely (migrating legacy or recovering from corruption)."""
    for candidate_path in (REGISTRY_PATH, LEGACY_REGISTRY_PATH):
        if candidate_path.exists():
            try:
                items = json.loads(candidate_path.read_text(encoding="utf-8"))
                if isinstance(items, list) and items:
                    normalized = [_enrich_rulebook_entry(i) for i in items if isinstance(i, dict) and i.get("id")]
                    if normalized:
                        if candidate_path == LEGACY_REGISTRY_PATH and not REGISTRY_PATH.exists():
                            _write_registry(normalized)
                        return normalized
            except Exception as exc:
                logger.warning("Corrupted rulebooks registry %s (%s); rebuilding default.", candidate_path, exc)

    count = 0
    if METADATA_PATH.exists():
        try:
            loaded_meta = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
            if isinstance(loaded_meta, list):
                count = len(loaded_meta)
        except Exception as exc:
            logger.warning("Could not read metadata.json (%s); chunk count 0.", exc)
            count = 0

    default_entry = [
        _enrich_rulebook_entry(
            {
                "id": DEFAULT_RULEBOOK_ID,
                "name": DEFAULT_RULEBOOK_NAME,
                "chunks": count,
                "chunk_count": count,
                "page_count": _count_pdf_pages(DEFAULT_PDF_PATH),
                "source_filename": DEFAULT_PDF_PATH.name,
                "uploaded_at": datetime.now(timezone.utc).isoformat(),
                "enabled": True,
                "is_default": True,
            }
        )
    ]
    if count > 0:
        _write_registry(default_entry)
    return default_entry


def _write_registry(items: list[dict]) -> None:
    REGISTRY_PATH.parent.mkdir(parents=True, exist_ok=True)
    REGISTRY_PATH.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")


def _enabled_rulebook_ids() -> set[str]:
    return {item["id"] for item in _read_registry() if item.get("enabled", True)}


def get_active_rulebook_pdf_path(rulebook_id: Optional[str] = None) -> Path:
    if not rulebook_id or rulebook_id == DEFAULT_RULEBOOK_ID:
        return DEFAULT_PDF_PATH
    candidate = RULEBOOKS_DIR / f"{rulebook_id}.pdf"
    return candidate if candidate.exists() else DEFAULT_PDF_PATH


def list_rulebooks() -> dict:
    """List all indexed rulebooks with chunk counts, upload timestamps, and enabled state."""
    items = _read_registry()
    total_chunks = sum(int(r.get("chunks", 0)) for r in items)
    enabled_chunks = sum(int(r.get("chunks", 0)) for r in items if r.get("enabled", True))
    return {
        "rulebooks": items,
        "total_chunks": total_chunks,
        "enabled_chunks": enabled_chunks,
    }


def _reload_resources_locked() -> tuple[faiss.Index, list[dict], SentenceTransformer, BM25Okapi]:
    global _LOADED_RESOURCES
    if not INDEX_PATH.exists() or not METADATA_PATH.exists():
        raise FileNotFoundError(
            f"FAISS index or metadata missing ({INDEX_PATH}, {METADATA_PATH}). "
            "Run `python backend/ingest.py` first."
        )
    index = faiss.read_index(str(INDEX_PATH))
    with METADATA_PATH.open("r", encoding="utf-8") as f:
        metadata: list[dict] = json.load(f)
    for ch in metadata:
        ch.setdefault("rulebook_id", DEFAULT_RULEBOOK_ID)
        ch.setdefault("rulebook_name", DEFAULT_RULEBOOK_NAME)

    embedder = _get_embedder()
    tokenized_corpus = [tokenize_rule_text(str(chunk["text"])) for chunk in metadata]
    bm25 = BM25Okapi(tokenized_corpus)
    _LOADED_RESOURCES = (index, metadata, embedder, bm25)
    return _LOADED_RESOURCES


def load_retrieval_resources() -> tuple[faiss.Index, list[dict], SentenceTransformer, BM25Okapi]:
    """Load unified FAISS index + metadata + local embedder and build BM25 index."""
    with _RULEBOOK_LOCK:
        if _LOADED_RESOURCES is not None:
            return _LOADED_RESOURCES
        return _reload_resources_locked()


def upload_and_ingest_rulebook(
    pdf_bytes: bytes,
    filename: str,
    display_name: Optional[str] = None,
) -> dict:
    """Extract PDF chunks, embed, append to existing FAISS index + metadata, and rebuild BM25."""
    from backend.ingest import embed_chunk_texts, extract_generic_rule_chunks

    stem = Path(filename or "uploaded_rulebook.pdf").stem
    slug = re.sub(r"[^a-z0-9]+", "_", stem.lower()).strip("_") or "rulebook"
    rulebook_id = f"{slug}_{int(time.time())}"
    clean_name = (display_name or "").strip() or stem.replace("_", " ").replace("-", " ").title()

    RULEBOOKS_DIR.mkdir(parents=True, exist_ok=True)
    pdf_path = RULEBOOKS_DIR / f"{rulebook_id}.pdf"
    pdf_path.write_bytes(pdf_bytes)

    page_offset = int(os.getenv("PAGE_OFFSET", "0"))
    try:
        new_chunks = extract_generic_rule_chunks(
            pdf_path=pdf_path,
            page_offset=page_offset,
            rulebook_id=rulebook_id,
            rulebook_name=clean_name,
        )
    except Exception:
        pdf_path.unlink(missing_ok=True)
        raise

    embedder = _get_embedder()
    new_vecs = embed_chunk_texts(new_chunks, embedder=embedder)

    with _RULEBOOK_LOCK:
        index, metadata, _emb, _bm25 = (
            _LOADED_RESOURCES if _LOADED_RESOURCES is not None else _reload_resources_locked()
        )
        index.add(new_vecs)
        metadata.extend(new_chunks)

        faiss.write_index(index, str(INDEX_PATH))
        with METADATA_PATH.open("w", encoding="utf-8") as f:
            json.dump(metadata, f, indent=2, ensure_ascii=False)

        registry = _read_registry()
        page_count = _count_pdf_pages(pdf_path)
        registry.append(
            _enrich_rulebook_entry(
                {
                    "id": rulebook_id,
                    "name": clean_name,
                    "chunks": len(new_chunks),
                    "chunk_count": len(new_chunks),
                    "page_count": page_count,
                    "source_filename": Path(filename or "source.pdf").name,
                    "uploaded_at": datetime.now(timezone.utc).isoformat(),
                    "enabled": True,
                    "is_default": False,
                }
            )
        )
        _write_registry(registry)
        _reload_resources_locked()

    with _CACHE_LOCK:
        _AUDIT_CACHE.clear()

    return list_rulebooks()


def toggle_rulebook(rulebook_id: str, enabled: Optional[bool] = None) -> dict:
    """Enable or disable a rulebook during retrieval/audits without re-ingesting."""
    with _RULEBOOK_LOCK:
        registry = _read_registry()
        target = next((r for r in registry if r["id"] == rulebook_id), None)
        if target is None:
            raise FileNotFoundError(f"Rulebook '{rulebook_id}' not found.")
        next_state = (not target.get("enabled", True)) if enabled is None else bool(enabled)
        if not next_state:
            other_enabled = sum(1 for r in registry if r["id"] != rulebook_id and r.get("enabled", True))
            if other_enabled == 0:
                raise ValueError("At least one rulebook must remain enabled.")
        target["enabled"] = next_state
        _write_registry(registry)

    with _CACHE_LOCK:
        _AUDIT_CACHE.clear()
    return list_rulebooks()


def delete_rulebook(rulebook_id: str) -> dict:
    """Delete an uploaded rulebook, rebuild FAISS + BM25 from remaining chunks, and clear cache."""
    from backend.ingest import build_faiss_index

    if rulebook_id == DEFAULT_RULEBOOK_ID:
        raise ValueError("The default 'G&SR Ch. III – Signals' rulebook cannot be deleted.")

    with _RULEBOOK_LOCK:
        registry = _read_registry()
        if not any(r["id"] == rulebook_id for r in registry):
            raise FileNotFoundError(f"Rulebook '{rulebook_id}' not found.")

        with METADATA_PATH.open("r", encoding="utf-8") as f:
            metadata: list[dict] = json.load(f)

        remaining = [ch for ch in metadata if ch.get("rulebook_id", DEFAULT_RULEBOOK_ID) != rulebook_id]
        if not remaining:
            raise ValueError("Cannot delete the last remaining rule chunks.")

        new_index, _ = build_faiss_index(remaining, embedder=_get_embedder())
        faiss.write_index(new_index, str(INDEX_PATH))
        with METADATA_PATH.open("w", encoding="utf-8") as f:
            json.dump(remaining, f, indent=2, ensure_ascii=False)

        updated_registry = [r for r in registry if r["id"] != rulebook_id]
        _write_registry(updated_registry)
        (RULEBOOKS_DIR / f"{rulebook_id}.pdf").unlink(missing_ok=True)
        _reload_resources_locked()

    with _CACHE_LOCK:
        _AUDIT_CACHE.clear()
    return list_rulebooks()


def get_indexed_chunk_count() -> int:
    """Return number of chunks currently enabled across loaded rulebooks."""
    items = _read_registry()
    if items:
        return sum(int(r.get("chunks", 0)) for r in items if r.get("enabled", True))
    if not METADATA_PATH.exists():
        return 0
    with METADATA_PATH.open("r", encoding="utf-8") as f:
        return len(json.load(f))


@lru_cache(maxsize=1)
def get_gemini_client() -> genai.Client:
    """Instantiate and cache the Google GenAI client from GEMINI_API_KEY."""
    load_dotenv(PROJECT_ROOT / ".env", override=False)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set in .env. Add your Gemini API key before running LLM agents."
        )
    return genai.Client(api_key=api_key)


def _build_generate_config(
    model_name: str,
    response_schema: type | None = None,
    max_output_tokens: int = 2048,
) -> types.GenerateContentConfig:
    kwargs: dict = {
        "temperature": 0,
        "max_output_tokens": max_output_tokens,
    }
    if response_schema is not None:
        kwargs["response_mime_type"] = "application/json"
        kwargs["response_schema"] = response_schema
    # Disable thinking tokens on Gemini 2.5 models for low-latency deterministic responses
    if "2.5" in model_name.lower() or "gemini-3" in model_name.lower():
        kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
    return types.GenerateContentConfig(**kwargs)


def _call_gemini_with_retry(
    contents: str,
    response_schema: type,
    max_retries: int = 5,
    base_delay: float = 1.5,
    max_output_tokens: int = 2048,
):
    """Call Gemini structured JSON generation with exponential backoff on rate limits."""
    client = get_gemini_client()
    model_name = get_gemini_model()
    config = _build_generate_config(
        model_name=model_name,
        response_schema=response_schema,
        max_output_tokens=max_output_tokens,
    )

    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
            if getattr(response, "parsed", None) is not None:
                return response.parsed
            if response.text:
                return response_schema.model_validate_json(response.text)
            raise ValueError("Gemini returned an empty structured response.")
        except Exception as exc:
            last_exc = exc
            err_msg = str(exc).lower()
            is_retryable = any(
                token in err_msg
                for token in ("429", "rate", "quota", "resource_exhausted", "503", "500", "unavailable", "timeout")
            )
            if not is_retryable or attempt >= max_retries:
                raise
            sleep_sec = base_delay * (2**attempt) + random.uniform(0.1, 0.6)
            logger.warning(
                "Gemini API transient/rate-limit error (attempt %d/%d): %s. Retrying in %.1fs...",
                attempt + 1,
                max_retries,
                exc,
                sleep_sec,
            )
            time.sleep(sleep_sec)

    raise RuntimeError(f"Gemini call failed after retries: {last_exc}")


# ---------------------------------------------------------------------------
# Agent 1: Timeline Extractor + Incident Metadata (LLM)
# ---------------------------------------------------------------------------
def extract_timeline_with_metadata(report_text: str) -> tuple[IncidentMetadata, list[TimelineStep]]:
    """Extract incident dossier metadata and chronological discrete operational steps."""
    cleaned = report_text.strip()
    if not cleaned:
        return IncidentMetadata(), []

    prompt = f"""You are Agent 1 (Timeline & Dossier Extractor) for Indian Railways forensic incident auditing.
From the incident report below, extract:
A) incident_metadata:
   - division: Railway zone/division & section if stated (e.g. "South Central Railway • Warangal Section"), else "Unknown Division".
   - train_no: Train number/name or locomotive ID if stated (e.g. "12723 Express"), else "Unknown".
   - station: Station/yard name and code if stated (e.g. "Kazipet North (KZJN)"), else "Unknown".
   - territory_type: Infer "Automatic Block" if automatic/semi-automatic block signalling is mentioned, "Absolute Block" if standard station-to-station block/Outer/Home/Starter signalling is indicated, else "Unspecified".
   - inquiry_classification: Concise classification such as "SPAD Inquiry", "Defective Signal Inquiry", "Shunting & Calling-On Breach", "Signal Safety Inquiry", or "Non-Safety / Passenger Service".
B) steps: chronological list of discrete operational actions or notable reported events.

Rules:
1. Output discrete, atomic reported actions or incidents in chronological order (numbered 1, 2, 3...). Preserve distinct non-signalling events mentioned in the log (such as catering/pantry, coach AC, or passenger service issues) as their own steps so the downstream SOP auditor can evaluate them.
2. Ignore purely descriptive prose, formatting headers, or speculation.
3. Do NOT invent timestamps, actors, division names, or train numbers; use "Unknown" if absent.
4. Preserve concrete operational details (signal names, ON/OFF aspects, written authorities, point positions, shunting movements).

Incident Report:
\"\"\"
{cleaned}
\"\"\""""

    result: TimelineResponse = _call_gemini_with_retry(
        prompt,
        TimelineResponse,
        max_output_tokens=1280,
    )
    meta = result.incident_metadata or IncidentMetadata()
    steps = result.steps or []
    normalized: list[TimelineStep] = []
    for idx, step in enumerate(steps, start=1):
        normalized.append(
            TimelineStep(
                step_number=idx,
                timestamp=(step.timestamp or "Unknown").strip() or "Unknown",
                actor=(step.actor or "Unknown").strip() or "Unknown",
                action=step.action.strip(),
            )
        )
    return meta, normalized


def extract_timeline(report_text: str) -> list[TimelineStep]:
    """Convert an unstructured incident report into chronological discrete operational steps."""
    _meta, steps = extract_timeline_with_metadata(report_text)
    return steps


# ---------------------------------------------------------------------------
# Agent 2: SOP Retriever (RAG, NO LLM) — Batched Encode + Vector/Hybrid RRF
# ---------------------------------------------------------------------------
def _rank_candidates_for_query(
    action_text: str,
    q_vec_flat: np.ndarray,
    top_k: int,
    active_mode: str,
    index: faiss.Index,
    metadata: list[dict],
    bm25: BM25Okapi,
) -> tuple[float, float, list[RetrievedChunk]]:
    corpus_size = len(metadata)
    if corpus_size == 0:
        return 0.0, 0.0, []

    enabled_ids = _enabled_rulebook_ids()
    allowed_indices = {
        i
        for i, chunk in enumerate(metadata)
        if str(chunk.get("rulebook_id") or DEFAULT_RULEBOOK_ID) in enabled_ids
    }
    if not allowed_indices:
        return 0.0, 0.0, []

    all_enabled = len(allowed_indices) == corpus_size
    query_2d = q_vec_flat.reshape(1, -1)

    if active_mode == "vector":
        search_k = min(top_k, corpus_size) if all_enabled else corpus_size
        scores, indices = index.search(query_2d, search_k)
        retrieved: list[RetrievedChunk] = []
        for score, idx in zip(scores[0], indices[0]):
            if 0 <= idx < corpus_size:
                i_idx = int(idx)
                if i_idx not in allowed_indices:
                    continue
                chunk = metadata[i_idx]
                retrieved.append(
                    RetrievedChunk(
                        rule_id=str(chunk["rule_id"]),
                        page=int(chunk["page"]),
                        rulebook_id=str(chunk.get("rulebook_id") or DEFAULT_RULEBOOK_ID),
                        rulebook_name=str(chunk.get("rulebook_name") or "G&SR Ch. III – Signals"),
                        text=str(chunk["text"]),
                        score=round(float(score), 4),
                    )
                )
                if len(retrieved) >= top_k:
                    break
        best_cosine = retrieved[0].score if retrieved else 0.0
        return best_cosine, 0.0, retrieved

    # Hybrid mode: top-10 FAISS + top-10 BM25 merged via Reciprocal Rank Fusion (k=60)
    top_n = min(10, len(allowed_indices))
    search_k = top_n if all_enabled else corpus_size
    faiss_scores, faiss_indices = index.search(query_2d, search_k)
    faiss_ranks: dict[int, int] = {}
    faiss_cosine_map: dict[int, float] = {}
    best_cosine = 0.0
    rank_counter = 1
    for sc, idx in zip(faiss_scores[0], faiss_indices[0]):
        if 0 <= idx < corpus_size:
            i_idx = int(idx)
            if i_idx not in allowed_indices:
                continue
            if rank_counter == 1:
                best_cosine = round(float(sc), 4)
            faiss_ranks[i_idx] = rank_counter
            faiss_cosine_map[i_idx] = float(sc)
            rank_counter += 1
            if rank_counter > top_n:
                break

    query_tokens = tokenize_rule_text(action_text)
    bm25_scores = bm25.get_scores(query_tokens)
    bm25_sorted = np.argsort(bm25_scores)[::-1]
    bm25_ranks: dict[int, int] = {}
    best_bm25 = 0.0
    bm25_rank = 1
    for idx in bm25_sorted:
        i_idx = int(idx)
        if i_idx not in allowed_indices:
            continue
        score_val = float(bm25_scores[i_idx])
        if bm25_rank == 1:
            best_bm25 = score_val
        if score_val > 0:
            bm25_ranks[i_idx] = bm25_rank
        bm25_rank += 1
        if bm25_rank > top_n:
            break

    rrf_k = 60
    candidate_ids = set(faiss_ranks.keys()) | set(bm25_ranks.keys())
    scored_candidates: list[tuple[float, float, int]] = []

    for idx in candidate_ids:
        rrf = (1.0 / (rrf_k + faiss_ranks[idx]) if idx in faiss_ranks else 0.0) + (
            1.0 / (rrf_k + bm25_ranks[idx]) if idx in bm25_ranks else 0.0
        )
        cosine_score = faiss_cosine_map.get(idx)
        if cosine_score is None:
            cosine_score = float(np.dot(q_vec_flat, index.reconstruct(idx)))
        scored_candidates.append((rrf, cosine_score, idx))

    scored_candidates.sort(key=lambda item: (item[0], item[1]), reverse=True)

    retrieved_hybrid: list[RetrievedChunk] = []
    for _rrf, cosine_score, idx in scored_candidates[:top_k]:
        chunk = metadata[idx]
        retrieved_hybrid.append(
            RetrievedChunk(
                rule_id=str(chunk["rule_id"]),
                page=int(chunk["page"]),
                rulebook_id=str(chunk.get("rulebook_id") or DEFAULT_RULEBOOK_ID),
                rulebook_name=str(chunk.get("rulebook_name") or "G&SR Ch. III – Signals"),
                text=str(chunk["text"]),
                score=round(cosine_score, 4),
            )
        )

    return best_cosine, round(best_bm25, 4), retrieved_hybrid


def batch_retrieve_sop_with_stats(
    queries: list[str],
    top_k: int = 3,
    mode: Optional[str] = None,
) -> tuple[list[tuple[float, float, list[RetrievedChunk]]], float, float]:
    """Encode all queries in one batched embedder call, then run FAISS/BM25 retrieval."""
    if not queries:
        return [], 0.0, 0.0

    index, metadata, embedder, bm25 = load_retrieval_resources()
    active_mode = (mode or get_retrieval_mode()).strip().lower()
    if active_mode not in {"hybrid", "vector"}:
        active_mode = "hybrid"

    t_emb_start = time.perf_counter()
    query_vecs = embedder.encode(
        queries,
        normalize_embeddings=True,
        convert_to_numpy=True,
    )
    query_vecs = np.asarray(query_vecs, dtype=np.float32)
    embedding_ms = round((time.perf_counter() - t_emb_start) * 1000.0, 1)

    t_ret_start = time.perf_counter()
    results = [
        _rank_candidates_for_query(q, query_vecs[i], top_k, active_mode, index, metadata, bm25)
        for i, q in enumerate(queries)
    ]
    retrieval_ms = round((time.perf_counter() - t_ret_start) * 1000.0, 1)

    return results, embedding_ms, retrieval_ms


def retrieve_sop_with_stats(
    action_text: str,
    top_k: int = 3,
    mode: Optional[str] = None,
) -> tuple[float, float, list[RetrievedChunk]]:
    """Return (best_cosine_score, best_bm25_score, top_k RetrievedChunk) without LLM calls."""
    results, _emb_ms, _ret_ms = batch_retrieve_sop_with_stats([action_text], top_k=top_k, mode=mode)
    return results[0]


def retrieve_sop_clauses(
    action_text: str,
    top_k: int = 3,
    mode: Optional[str] = None,
) -> tuple[float, list[RetrievedChunk]]:
    """Embed an action and return (best_cosine_score, top_k RetrievedChunk) from the active retriever."""
    best_cosine, _best_bm25, retrieved = retrieve_sop_with_stats(action_text, top_k=top_k, mode=mode)
    return best_cosine, retrieved


def _normalize_ws(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def verify_verbatim_quote(quote: str, chunks: list[RetrievedChunk]) -> bool:
    """Verify the cited evidence_quote appears verbatim (modulo whitespace) in one retrieved chunk."""
    norm_quote = _normalize_ws(quote)
    if not norm_quote:
        return False
    return any(norm_quote in _normalize_ws(chunk.text) for chunk in chunks)


OUT_OF_CHAPTER_RE = re.compile(
    r"\b(?:chapter\s*(?:iv|v|vi|vii|viii|ix|x|4|6|9)|[4-9]\.\d{2}\b|1[0-8]\.\d{2}\b|"
    r"t/a\s*602|caution\s+order|ohe|overhead\s+equipment|patrolman|brake\s+power|"
    r"motor\s+trolley|working\s+of\s+trains\s+generally)\b",
    re.IGNORECASE,
)
NON_OPERATIONAL_RE = re.compile(
    r"\b(?:pantry|tea|coffee|milk|water|ac\b|air\s*conditioning|blower|catering|"
    r"bench|armrest|toilet|cleanliness|wi-?fi|blanket|linen)\b",
    re.IGNORECASE,
)


def classify_no_sop_reason(action_text: str) -> str:
    """Classify why an action has no governing SOP in the active Chapter III index."""
    if OUT_OF_CHAPTER_RE.search(action_text or ""):
        return "Out of Ch. III Scope"
    if NON_OPERATIONAL_RE.search(action_text or ""):
        return "Non-Operational Event"
    return "Low Confidence"


def _no_sop_result(
    step: TimelineStep,
    best_score: float,
    chunks: list[RetrievedChunk],
    reason: str,
    quote_unverified: bool = False,
    no_sop_reason: str = "",
) -> StepAuditResult:
    resolved_tag = no_sop_reason.strip() or classify_no_sop_reason(step.action)
    return StepAuditResult(
        step=step,
        verdict=AuditVerdict(
            status="No Governing SOP",
            rule_cited="",
            page_number=None,
            evidence_quote="",
            explanation=reason,
            no_sop_reason=resolved_tag,
        ),
        retrieval_score=best_score,
        retrieved_chunks=chunks,
        quote_unverified=quote_unverified,
    )


def should_abstain_honesty_lock(
    best_cosine: float,
    best_bm25: float,
    sim_threshold: float,
    bm25_min: float,
    mode: str,
    action_text: str = "",
) -> bool:
    """Dual-Gate Honesty Lock: abstain on low confidence OR explicit unindexed G&SR chapter references."""
    if _enabled_rulebook_ids() == {DEFAULT_RULEBOOK_ID} and OUT_OF_CHAPTER_RE.search(action_text or ""):
        return True
    if mode == "vector":
        return best_cosine < sim_threshold
    return best_cosine < sim_threshold and best_bm25 < bm25_min


def _trim_rule_text(text: str, limit: int = MAX_CRITIC_CHUNK_CHARS) -> str:
    cleaned = (text or "").strip()
    return cleaned if len(cleaned) <= limit else cleaned[:limit]


def _format_rules_for_critic(chunks: list[RetrievedChunk]) -> str:
    return "\n\n".join(
        f"--- SUPPLIED RULE HEADER: rulebook={c.rulebook_name} | rule_id={c.rule_id} | page={c.page} | score={c.score:.4f} ---\n"
        f"{_trim_rule_text(c.text)}"
        for c in chunks
    )


def _resolve_rulebook_name(
    rule_cited: str,
    page_number: Optional[int],
    evidence_quote: str,
    chunks: list[RetrievedChunk],
) -> str:
    """Resolve the authoritative rulebook_name from the retrieved chunk matching the verified citation."""
    norm_quote = _normalize_ws(evidence_quote)
    if norm_quote:
        for chunk in chunks:
            if norm_quote in _normalize_ws(chunk.text):
                return chunk.rulebook_name
    cited_norm = (rule_cited or "").strip().lower()
    for chunk in chunks:
        if chunk.rule_id.strip().lower() == cited_norm and (page_number is None or chunk.page == page_number):
            return chunk.rulebook_name
    for chunk in chunks:
        if chunk.rule_id.strip().lower() == cited_norm:
            return chunk.rulebook_name
    return chunks[0].rulebook_name if chunks else ""


def _finalize_verdict_with_guard(
    step: TimelineStep,
    verdict: AuditVerdict,
    best_score: float,
    chunks: list[RetrievedChunk],
) -> StepAuditResult:
    """Apply No-SOP normalization and Verbatim Guard to a single step's LLM verdict."""
    if verdict.status == "No Governing SOP":
        reason_tag = (verdict.no_sop_reason or "").strip() or classify_no_sop_reason(step.action)
        return StepAuditResult(
            step=step,
            verdict=AuditVerdict(
                status="No Governing SOP",
                rule_cited="",
                page_number=None,
                rulebook_name="",
                evidence_quote="",
                explanation=verdict.explanation.strip(),
                recommended_action=(verdict.recommended_action or "").strip(),
                accountable_official="",
                required_authority_form="",
                no_sop_reason=reason_tag,
                cascades_from_step=None,
                cascade_reason="",
                compliant_procedure=[],
            ),
            retrieval_score=best_score,
            retrieved_chunks=chunks,
            quote_unverified=False,
        )

    if not verify_verbatim_quote(verdict.evidence_quote, chunks):
        logger.warning(
            "Verbatim Guard triggered on step %d ('%s'): LLM quote not found in retrieved chunks.",
            step.step_number,
            verdict.rule_cited,
        )
        return _no_sop_result(
            step=step,
            best_score=best_score,
            chunks=chunks,
            reason=(
                "The model could not produce a verbatim quote verified against the retrieved G&SR manual text. "
                "Per the Verbatim Guard policy, no unverified rule citation is shown as proof."
            ),
            quote_unverified=True,
            no_sop_reason="Unverified Citation",
        )

    proc = [p.strip() for p in (verdict.compliant_procedure or []) if p.strip()][:4]
    cascade_step = verdict.cascades_from_step
    if cascade_step is not None and (cascade_step < 1 or cascade_step >= step.step_number):
        cascade_step = None

    resolved_rb = _resolve_rulebook_name(
        verdict.rule_cited,
        verdict.page_number,
        verdict.evidence_quote,
        chunks,
    ) or (verdict.rulebook_name or "").strip()

    return StepAuditResult(
        step=step,
        verdict=AuditVerdict(
            status=verdict.status,
            rule_cited=verdict.rule_cited.strip(),
            page_number=verdict.page_number,
            rulebook_name=resolved_rb,
            evidence_quote=verdict.evidence_quote.strip(),
            explanation=verdict.explanation.strip(),
            recommended_action=(verdict.recommended_action or "").strip(),
            accountable_official=(verdict.accountable_official or "").strip(),
            required_authority_form=(verdict.required_authority_form or "").strip(),
            no_sop_reason="",
            cascades_from_step=cascade_step,
            cascade_reason=(verdict.cascade_reason or "").strip() if cascade_step else "",
            compliant_procedure=proc,
        ),
        retrieval_score=best_score,
        retrieved_chunks=chunks,
        quote_unverified=False,
    )


# ---------------------------------------------------------------------------
# Agent 3: Deviation Critic (Batched LLM + Single-Step Fallback + Verbatim Guard)
# ---------------------------------------------------------------------------
def audit_single_step(
    step: TimelineStep,
    best_score: float,
    chunks: list[RetrievedChunk],
    sim_threshold: float,
    best_bm25: float = 0.0,
    bm25_min: float = 25.0,
    retrieval_mode: str = "hybrid",
) -> StepAuditResult:
    """Audit one step against retrieved G&SR clauses, enforcing the honesty lock and verbatim guard."""
    if not chunks or should_abstain_honesty_lock(
        best_cosine=best_score,
        best_bm25=best_bm25,
        sim_threshold=sim_threshold,
        bm25_min=bm25_min,
        mode=retrieval_mode,
        action_text=step.action,
    ):
        tag = classify_no_sop_reason(step.action)
        return _no_sop_result(
            step=step,
            best_score=best_score,
            chunks=chunks,
            no_sop_reason=tag,
            reason=(
                f"No governing rule found in the loaded G&SR Chapter III manual ({tag}; cosine {best_score:.2f}, BM25 {best_bm25:.1f}). "
                "The system abstains rather than guessing an ungrounded SOP."
            ),
        )

    rules_context = _format_rules_for_critic(chunks)

    prompt = f"""You are Agent 3 (Deviation Critic / Third Umpire) for Indian Railways G&SR Chapter III (Signals).
Evaluate the operational step below against ONLY the supplied G&SR rules.

STRICT RULES:
1. Use ONLY the supplied rules below. Never cite rules from memory.
2. evidence_quote must be copied as a single contiguous verbatim substring (preserving exact punctuation, dashes, and curly quotes such as ‘on’/‘off’—do not use '...' or skip sub-clause markers) from one of the supplied rules.
3. rule_cited and page_number must come directly from the supplied headers (rule_id and page).
4. If no supplied rule governs the action (e.g., Chapter IV/IX train working, OHE/Track manuals, or non-operational passenger/catering events), return status "No Governing SOP", rule_cited "", page_number null, evidence_quote "", accountable_official "", required_authority_form "", and set no_sop_reason to "Out of Ch. III Scope" or "Non-Operational Event".
5. Status definitions:
   - "Compliant": action clearly complies with the governing supplied rule.
   - "Procedural Warning": minor procedural lapse, incomplete precaution, or documentation/reporting gap.
   - "Critical Violation": clear safety breach of a governing signal/authority/point rule.
   - "No Governing SOP": the supplied rules do not govern this action.
6. explanation: exactly 2 sentences.
7. recommended_action: 1 concise corrective or preventive sentence.
8. accountable_official: Identify the responsible railway role/person and the specific duty breached or complied with.
9. required_authority_form: Specify the mandatory authority form or safety action required/missed based on the supplied rule (e.g. "Form T/369(3b) - Authority to pass defective signal", "Clamp & Padlock facing points", "Exchange Private Number").
10. compliant_procedure: For Critical Violation or Procedural Warning, list 3-4 exact ordered compliant steps prescribed by the cited rule (empty [] if Compliant or No Governing SOP).
11. cascades_from_step: null (single-step mode), cascade_reason: "".

Operational Step:
- Step Number: {step.step_number}
- Timestamp: {step.timestamp}
- Actor: {step.actor}
- Action: {step.action}

Supplied G&SR Rules:
{rules_context}"""

    verdict: AuditVerdict = _call_gemini_with_retry(
        prompt,
        AuditVerdict,
        max_output_tokens=768,
    )
    return _finalize_verdict_with_guard(step, verdict, best_score, chunks)


def audit_steps_batch(
    pending_items: list[tuple[TimelineStep, float, list[RetrievedChunk]]],
) -> tuple[dict[int, StepAuditResult], list[str]]:
    """Audit all non-abstained steps in ONE Gemini call and return (step_results, preventive_recommendations)."""
    if not pending_items:
        return {}, []

    if len(pending_items) == 1:
        step, best_score, chunks = pending_items[0]
        res = audit_single_step(
            step=step,
            best_score=best_score,
            chunks=chunks,
            sim_threshold=0.0,
        )
        recs = (
            [res.verdict.recommended_action]
            if res.verdict.status in ("Critical Violation", "Procedural Warning")
            and res.verdict.recommended_action
            else []
        )
        return {step.step_number: res}, recs

    step_blocks = []
    for step, _best_score, chunks in pending_items:
        rules_context = _format_rules_for_critic(chunks)
        step_blocks.append(
            f"=== STEP {step.step_number} ===\n"
            f"Timestamp: {step.timestamp}\n"
            f"Actor: {step.actor}\n"
            f"Action: {step.action}\n"
            f"Supplied Rules for Step {step.step_number}:\n{rules_context}"
        )

    joined_blocks = "\n\n".join(step_blocks)
    prompt = f"""You are Agent 3 (Deviation Critic / Third Umpire) for Indian Railways G&SR Chapter III (Signals).
Evaluate EVERY operational step below against ONLY its own supplied G&SR rules, and return one verdict per step_number plus overall preventive_recommendations.

STRICT RULES:
1. Return exactly one verdict object for each step_number listed below.
2. For each step, use ONLY the rules supplied under that step. Never cite rules from memory or from another step.
3. evidence_quote must be copied as a single contiguous verbatim substring (preserving exact punctuation, dashes, and curly quotes such as ‘on’/‘off’—do not use '...' or skip sub-clause markers) from one of that step's supplied rules.
4. rule_cited and page_number must come directly from the supplied headers (rule_id and page).
5. If no supplied rule governs a step's action (e.g., unindexed Chapter IV/IX train working, OHE/Track manuals, or non-operational passenger/catering events), return status "No Governing SOP", rule_cited "", page_number null, evidence_quote "", accountable_official "", required_authority_form "", and set no_sop_reason to "Out of Ch. III Scope" or "Non-Operational Event".
6. Status definitions:
   - "Compliant": action clearly complies with the governing supplied rule.
   - "Procedural Warning": minor procedural lapse, incomplete precaution, or documentation/reporting gap.
   - "Critical Violation": clear safety breach of a governing signal/authority/point rule.
   - "No Governing SOP": supplied rules do not govern the action.
7. explanation: exactly 2 sentences.
8. recommended_action: 1 concise corrective or preventive sentence.
9. accountable_official: Identify the responsible railway role/person and specific duty breached or complied with.
10. required_authority_form: Specify the mandatory authority form or safety action required/missed from the supplied rule (e.g. "Form T/369(3b) - Authority to pass defective Stop signal", "Clamp & Padlock facing points", "Exchange Private Number").
11. cascades_from_step & cascade_reason: Detect cross-step safety dependencies! If an earlier step's violation/lapse directly invalidates or endangers a later step (e.g., Step 2 failed to set/lock facing points before taking signals off, which directly endangers/invalidates train dispatch in Step 3), set cascades_from_step to that earlier step_number and cascade_reason to a 1-sentence explanation; otherwise null and "".
12. compliant_procedure: For every Critical Violation or Procedural Warning, output 3-4 exact ordered compliant steps prescribed by the cited rule (empty [] if Compliant or No Governing SOP).
13. preventive_recommendations: 2 to 3 concise, actionable Divisional Safety Officer directives summarizing systemic preventive actions for the violations found (or empty [] if no violations).

{joined_blocks}"""

    results: dict[int, StepAuditResult] = {}
    missing_items: list[tuple[TimelineStep, float, list[RetrievedChunk]]] = []
    preventive_recs: list[str] = []

    try:
        batch_res: BatchAuditResponse = _call_gemini_with_retry(
            prompt,
            BatchAuditResponse,
            max_output_tokens=2800,
        )
        verdict_by_step = {v.step_number: v for v in (batch_res.verdicts or [])}
        preventive_recs = [r.strip() for r in (batch_res.preventive_recommendations or []) if r.strip()][:3]

        for step, best_score, chunks in pending_items:
            v_item = verdict_by_step.get(step.step_number)
            if v_item is None:
                missing_items.append((step, best_score, chunks))
            else:
                verdict = AuditVerdict(
                    status=v_item.status,
                    rule_cited=v_item.rule_cited,
                    page_number=v_item.page_number,
                    rulebook_name=v_item.rulebook_name,
                    evidence_quote=v_item.evidence_quote,
                    explanation=v_item.explanation,
                    recommended_action=v_item.recommended_action,
                    accountable_official=v_item.accountable_official,
                    required_authority_form=v_item.required_authority_form,
                    no_sop_reason=v_item.no_sop_reason,
                    cascades_from_step=v_item.cascades_from_step,
                    cascade_reason=v_item.cascade_reason,
                    compliant_procedure=v_item.compliant_procedure,
                )
                results[step.step_number] = _finalize_verdict_with_guard(
                    step, verdict, best_score, chunks
                )
    except Exception as exc:
        logger.warning("Batched critic call failed (%s); falling back to per-step audit.", exc)
        missing_items = list(pending_items)

    if missing_items:
        logger.warning("Running fallback single-step audit for %d missing/failed step(s).", len(missing_items))
        with ThreadPoolExecutor(max_workers=3) as pool:
            future_map = {
                pool.submit(
                    audit_single_step,
                    step,
                    best_score,
                    chunks,
                    0.0,
                ): step.step_number
                for step, best_score, chunks in missing_items
            }
            for future in as_completed(future_map):
                s_num = future_map[future]
                results[s_num] = future.result()

    if not preventive_recs:
        for step, _bs, _ch in pending_items:
            res = results.get(step.step_number)
            if (
                res
                and res.verdict.status in ("Critical Violation", "Procedural Warning")
                and res.verdict.recommended_action
                and res.verdict.recommended_action not in preventive_recs
            ):
                preventive_recs.append(res.verdict.recommended_action)
            if len(preventive_recs) >= 3:
                break

    return results, preventive_recs


def summarize_results(results: list[StepAuditResult]) -> AuditSummary:
    counts = {"Critical Violation": 0, "Procedural Warning": 0, "Compliant": 0, "No Governing SOP": 0}
    for item in results:
        counts[item.verdict.status] = counts.get(item.verdict.status, 0) + 1
    return AuditSummary(
        total=len(results),
        critical=counts["Critical Violation"],
        warnings=counts["Procedural Warning"],
        compliant=counts["Compliant"],
        no_sop=counts["No Governing SOP"],
    )


def _build_cache_key(report_text: str) -> str:
    norm_text = _normalize_ws(report_text)
    enabled_key = ",".join(sorted(_enabled_rulebook_ids()))
    key_material = (
        f"{enabled_key}|{get_gemini_model()}|{get_retrieval_mode()}|"
        f"{get_sim_threshold()}|{get_bm25_min()}|{norm_text}"
    )
    return hashlib.sha256(key_material.encode("utf-8")).hexdigest()


def run_audit(
    report_text: str,
    progress_callback: Optional[Callable[[str], None]] = None,
    timeline_callback: Optional[Callable[[list[TimelineStep]], None]] = None,
    use_cache: bool = True,
) -> AuditResponse:
    """Execute the optimized 3-agent forensic pipeline with batched embeddings, batched critic, and cache."""
    t_total_start = time.perf_counter()
    cache_key = _build_cache_key(report_text)

    if use_cache:
        with _CACHE_LOCK:
            cached_resp = _AUDIT_CACHE.get(cache_key)
        if cached_resp is not None:
            if progress_callback:
                progress_callback("extracting_timeline")
            if timeline_callback:
                timeline_callback([item.step for item in cached_resp.steps])
            if progress_callback:
                progress_callback("retrieving_clauses")
                progress_callback("auditing_deviations")
                progress_callback("done")
            total_ms = round((time.perf_counter() - t_total_start) * 1000.0, 1)
            logger.info("[TIMING] CACHE HIT | steps=%d | total=%.1fms", len(cached_resp.steps), total_ms)
            return cached_resp.model_copy(
                update={
                    "timings": AuditTimings(
                        timeline_llm_ms=0.0,
                        embedding_ms=0.0,
                        retrieval_ms=0.0,
                        critic_llm_ms=0.0,
                        total_ms=total_ms,
                        cached=True,
                    )
                }
            )

    sim_threshold = get_sim_threshold()
    bm25_min = get_bm25_min()
    retrieval_mode = get_retrieval_mode()

    if progress_callback:
        progress_callback("extracting_timeline")
    t_tl_start = time.perf_counter()
    incident_metadata, steps = extract_timeline_with_metadata(report_text)
    timeline_llm_ms = round((time.perf_counter() - t_tl_start) * 1000.0, 1)

    if timeline_callback and steps:
        timeline_callback(steps)

    if not steps:
        total_ms = round((time.perf_counter() - t_total_start) * 1000.0, 1)
        if progress_callback:
            progress_callback("done")
        return AuditResponse(
            incident_metadata=incident_metadata,
            summary=summarize_results([]),
            steps=[],
            preventive_recommendations=[],
            timings=AuditTimings(timeline_llm_ms=timeline_llm_ms, total_ms=total_ms),
        )

    if progress_callback:
        progress_callback("retrieving_clauses")
    queries = [
        f"{step.actor}: {step.action}" if step.actor != "Unknown" else step.action
        for step in steps
    ]
    retrieval_list, embedding_ms, retrieval_ms = batch_retrieve_sop_with_stats(
        queries,
        top_k=3,
        mode=retrieval_mode,
    )

    if progress_callback:
        progress_callback("auditing_deviations")
    t_critic_start = time.perf_counter()
    results_by_step: dict[int, StepAuditResult] = {}
    pending_for_llm: list[tuple[TimelineStep, float, list[RetrievedChunk]]] = []

    for step, (best_cosine, best_bm25, chunks) in zip(steps, retrieval_list):
        if not chunks or should_abstain_honesty_lock(
            best_cosine=best_cosine,
            best_bm25=best_bm25,
            sim_threshold=sim_threshold,
            bm25_min=bm25_min,
            mode=retrieval_mode,
            action_text=step.action,
        ):
            tag = classify_no_sop_reason(step.action)
            results_by_step[step.step_number] = _no_sop_result(
                step=step,
                best_score=best_cosine,
                chunks=chunks,
                no_sop_reason=tag,
                reason=(
                    f"No governing rule found in the loaded G&SR Chapter III manual ({tag}; cosine {best_cosine:.2f}, BM25 {best_bm25:.1f}). "
                    "The system abstains rather than guessing an ungrounded SOP."
                ),
            )
        else:
            pending_for_llm.append((step, best_cosine, chunks))

    preventive_recommendations: list[str] = []
    if pending_for_llm:
        batch_results, preventive_recommendations = audit_steps_batch(pending_for_llm)
        results_by_step.update(batch_results)

    critic_llm_ms = round((time.perf_counter() - t_critic_start) * 1000.0, 1)

    ordered_results = [results_by_step[s.step_number] for s in steps]
    summary = summarize_results(ordered_results)
    total_ms = round((time.perf_counter() - t_total_start) * 1000.0, 1)

    timings = AuditTimings(
        timeline_llm_ms=timeline_llm_ms,
        embedding_ms=embedding_ms,
        retrieval_ms=retrieval_ms,
        critic_llm_ms=critic_llm_ms,
        total_ms=total_ms,
        cached=False,
    )
    logger.info(
        "[TIMING] steps=%d (llm=%d, abstained=%d) | timeline_llm=%.1fms | embedding=%.1fms | retrieval=%.1fms | critic_llm=%.1fms | total=%.1fms",
        len(steps),
        len(pending_for_llm),
        len(steps) - len(pending_for_llm),
        timings.timeline_llm_ms,
        timings.embedding_ms,
        timings.retrieval_ms,
        timings.critic_llm_ms,
        timings.total_ms,
    )

    response = AuditResponse(
        incident_metadata=incident_metadata,
        summary=summary,
        steps=ordered_results,
        preventive_recommendations=preventive_recommendations,
        timings=timings,
    )
    if use_cache:
        with _CACHE_LOCK:
            _AUDIT_CACHE[cache_key] = response

    if progress_callback:
        progress_callback("done")

    return response


def warmup_runtime(prewarm_incidents: bool = True) -> None:
    """Load local models, run dummy embedding + tiny Gemini ping, and background-cache sample incidents."""
    _index, _metadata, embedder, _bm25 = load_retrieval_resources()
    # Dummy encode to compile PyTorch/ONNX kernels
    embedder.encode(["warmup"], normalize_embeddings=True, convert_to_numpy=True)

    # Tiny Gemini ping to warm TLS + HTTP connection pool
    try:
        client = get_gemini_client()
        model_name = get_gemini_model()
        client.models.generate_content(
            model=model_name,
            contents="ok",
            config=_build_generate_config(model_name=model_name, max_output_tokens=8),
        )
        logger.info("Gemini client connection warmed up (%s).", model_name)
    except Exception as exc:
        logger.warning("Gemini startup warmup ping skipped: %s", exc)

    if prewarm_incidents:
        incidents_dir = DATA_DIR / "sample_incidents"
        if incidents_dir.exists():
            def _bg_prewarm() -> None:
                for path in sorted(incidents_dir.glob("incident*.txt")):
                    try:
                        run_audit(read_incident_file(path), use_cache=True)
                        time.sleep(1.0)
                    except Exception as exc:
                        logger.warning("Sample pre-warm failed for %s: %s", path.name, exc)

            threading.Thread(target=_bg_prewarm, daemon=True, name="suraksha-prewarm").start()


def get_rule_context(
    rule_id: str,
    page: Optional[int] = None,
    rulebook_id: Optional[str] = None,
) -> Optional[dict]:
    """Return the cited rule chunk plus surrounding previous/next chunks and hierarchy metadata."""
    _index, metadata, _embedder, _bm25 = load_retrieval_resources()
    target_id = (rule_id or "").strip().lower()
    if not target_id:
        return None

    match_idx: Optional[int] = None
    if rulebook_id:
        for i, chunk in enumerate(metadata):
            c_rb = str(chunk.get("rulebook_id") or DEFAULT_RULEBOOK_ID)
            c_id = str(chunk["rule_id"]).strip().lower()
            c_page = int(chunk["page"])
            if c_rb == rulebook_id and c_id == target_id and (page is None or c_page == page):
                match_idx = i
                break

    if match_idx is None:
        for i, chunk in enumerate(metadata):
            c_id = str(chunk["rule_id"]).strip().lower()
            c_page = int(chunk["page"])
            if c_id == target_id and (page is None or c_page == page):
                match_idx = i
                break

    if match_idx is None:
        for i, chunk in enumerate(metadata):
            if str(chunk["rule_id"]).strip().lower() == target_id:
                match_idx = i
                break

    if match_idx is None:
        return None

    current = metadata[match_idx]
    rule_str = str(current["rule_id"])
    rb_id = str(current.get("rulebook_id") or DEFAULT_RULEBOOK_ID)
    rb_name = str(current.get("rulebook_name") or "G&SR Ch. III – Signals")
    rule_type = "Subsidiary Rule (SR)" if rule_str.upper().startswith("SR") else "General Rule (GR)"

    prev_chunk = metadata[match_idx - 1] if match_idx > 0 else None
    if prev_chunk and str(prev_chunk.get("rulebook_id") or DEFAULT_RULEBOOK_ID) != rb_id:
        prev_chunk = None

    next_chunk = metadata[match_idx + 1] if match_idx + 1 < len(metadata) else None
    if next_chunk and str(next_chunk.get("rulebook_id") or DEFAULT_RULEBOOK_ID) != rb_id:
        next_chunk = None

    return {
        "chapter": rb_name,
        "rulebook_id": rb_id,
        "rulebook_name": rb_name,
        "rule_type": rule_type,
        "rule_id": rule_str,
        "page": int(current["page"]),
        "text": str(current["text"]),
        "prev_rule": prev_chunk,
        "next_rule": next_chunk,
    }


# ---------------------------------------------------------------------------
# Rulebook Q&A: POST /ask (Top-4 Hybrid Retrieval + Verbatim Guard)
# ---------------------------------------------------------------------------
def answer_rulebook_question(question: str) -> AskResponse:
    """Answer a question using only top-4 hybrid-retrieved G&SR chunks with honesty lock & verbatim guard."""
    cleaned_q = (question or "").strip()
    if not cleaned_q:
        raise ValueError("Question cannot be empty.")

    sim_threshold = get_sim_threshold()
    bm25_min = get_bm25_min()
    retrieval_mode = get_retrieval_mode()

    best_cosine, best_bm25, chunks = retrieve_sop_with_stats(
        cleaned_q,
        top_k=4,
        mode=retrieval_mode,
    )

    if not chunks or should_abstain_honesty_lock(
        best_cosine=best_cosine,
        best_bm25=best_bm25,
        sim_threshold=sim_threshold,
        bm25_min=bm25_min,
        mode=retrieval_mode,
    ):
        return AskResponse(
            answer="Not found in the loaded rulebook.",
            citations=[],
            abstained=True,
            retrieval_score=best_cosine,
        )

    rules_context = "\n\n".join(
        f"--- SUPPLIED RULE HEADER: rulebook={c.rulebook_name} | rule_id={c.rule_id} | page={c.page} | score={c.score:.4f} ---\n{c.text}"
        for c in chunks
    )

    prompt = f"""You are the SurakshaTrace G&SR Chapter III (Signals) Reference Assistant.
Answer the user's question using ONLY the supplied rule chunks below.

STRICT RULES:
1. Use ONLY the supplied chunks. Never cite rules or facts from memory.
2. Every citation's quote must be copied as a single contiguous verbatim substring (exact characters, dashes, and curly quotes such as ‘on’/‘off’) from one of the supplied chunks.
3. rule_id and page in citations must come directly from the supplied headers.
4. If the supplied chunks do not contain enough information to answer the question, reply with exact answer "Not found in the loaded rulebook." and an empty citations list [].
5. Keep the answer concise, accurate, and grounded.

User Question:
\"\"\"
{cleaned_q}
\"\"\"

Supplied G&SR Chunks:
{rules_context}"""

    llm_res: AskLLMResponse = _call_gemini_with_retry(prompt, AskLLMResponse)
    raw_answer = (llm_res.answer or "").strip()

    if "not found in the loaded rulebook" in raw_answer.lower():
        return AskResponse(
            answer="Not found in the loaded rulebook.",
            citations=[],
            abstained=True,
            retrieval_score=best_cosine,
        )

    # Run the same Verbatim Guard on every returned citation
    verified_citations: list[AskCitation] = []
    for cit in llm_res.citations or []:
        if verify_verbatim_quote(cit.quote, chunks):
            rb_name = _resolve_rulebook_name(cit.rule_id, cit.page, cit.quote, chunks)
            verified_citations.append(
                AskCitation(
                    rule_id=cit.rule_id,
                    page=cit.page,
                    rulebook_name=rb_name,
                    quote=cit.quote,
                )
            )
        else:
            logger.warning(
                "Ask Verbatim Guard dropped unverified citation (rule=%s, page=%s).",
                cit.rule_id,
                cit.page,
            )

    if not verified_citations:
        logger.warning("Ask Verbatim Guard abstained because no verified citations remained.")
        return AskResponse(
            answer="Not found in the loaded rulebook.",
            citations=[],
            abstained=True,
            retrieval_score=best_cosine,
        )

    return AskResponse(
        answer=raw_answer,
        citations=verified_citations,
        abstained=False,
        retrieval_score=best_cosine,
    )


def read_incident_file(file_path: Path) -> str:
    """Load plain text from a .txt or .pdf incident file."""
    if not file_path.exists():
        raise FileNotFoundError(f"Incident file not found: {file_path}")
    if file_path.suffix.lower() == ".pdf":
        try:
            import pymupdf as fitz
        except ImportError:
            import fitz
        with fitz.open(file_path) as doc:
            return "\n".join(page.get_text("text") or "" for page in doc).strip()
    return file_path.read_text(encoding="utf-8").strip()


def main() -> None:
    parser = argparse.ArgumentParser(description="Run SurakshaTrace forensic audit on an incident file.")
    parser.add_argument("incident_file", type=Path, help="Path to incident .txt or .pdf file")
    parser.add_argument("--json", action="store_true", help="Print full JSON response")
    args = parser.parse_args()

    text = read_incident_file(args.incident_file)
    audit = run_audit(text)

    if args.json:
        print(audit.model_dump_json(indent=2))
        return

    print("\n=== SURAKSHATRACE FORENSIC AUDIT ===")
    print(
        f"Total: {audit.summary.total} | Critical: {audit.summary.critical} | "
        f"Warnings: {audit.summary.warnings} | Compliant: {audit.summary.compliant} | "
        f"No Governing SOP: {audit.summary.no_sop}"
    )
    print("-" * 72)
    for item in audit.steps:
        s = item.step
        v = item.verdict
        cite = f"Rule {v.rule_cited} (p.{v.page_number})" if v.rule_cited else "None"
        print(f"\n[Step {s.step_number}] {s.timestamp} | {s.actor}")
        print(f"  Action   : {s.action}")
        print(f"  Verdict  : {v.status} | Score: {item.retrieval_score:.4f} | Cite: {cite}")
        if item.quote_unverified:
            print("  Warning  : quote_unverified=True")
        if v.evidence_quote:
            print(f"  Quote    : \"{v.evidence_quote}\"")
        print(f"  Analysis : {v.explanation}")


if __name__ == "__main__":
    main()

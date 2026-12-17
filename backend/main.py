"""Phase 3: FastAPI server for SurakshaTrace with JSON/multipart audit, SSE streaming, and cached fallback."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import queue
import sys
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from starlette.datastructures import UploadFile

try:
    import pymupdf as fitz
except ImportError:  # pragma: no cover
    import fitz

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.agents import (
    answer_rulebook_question,
    delete_rulebook,
    get_active_rulebook_pdf_path,
    get_indexed_chunk_count,
    get_rule_context,
    list_rulebooks,
    run_audit,
    toggle_rulebook,
    upload_and_ingest_rulebook,
    warmup_runtime,
)
from backend.audit_store import (
    delete_past_audit,
    get_past_audit,
    list_past_audits,
    save_past_audit,
)
from backend.eval_retrieval import run_retrieval_diagnostics
from backend.schemas import AskRequest

logger = logging.getLogger("surakshatrace.api")

DATA_DIR = PROJECT_ROOT / "data"
INCIDENTS_DIR = DATA_DIR / "sample_incidents"
CACHED_AUDIT_PATH = DATA_DIR / "cached_audit.json"

INCIDENT_TITLES = {
    "incident1": "SPAD at Home Signal (Unauthorized Passing)",
    "incident2": "Defective Stop Signal & Point Verification",
    "incident3": "Shunting & Calling-On Signal Violation",
}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Warm up local models, Gemini client, and sample-incident cache at startup."""
    try:
        await asyncio.to_thread(warmup_runtime, True)
        logger.info("Warmup complete (%d chunks indexed).", get_indexed_chunk_count())
    except FileNotFoundError as exc:
        logger.warning("Startup retrieval warmup skipped: %s", exc)
    yield


app = FastAPI(
    title="SurakshaTrace API",
    description="The AI Third Umpire for Indian Railways – RAG-based forensic G&SR auditor.",
    version="1.0.0",
    lifespan=lifespan,
)

_default_cors_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
_extra_cors_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]
_cors_origin_regex = os.getenv("CORS_ORIGIN_REGEX", "").strip() or None

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys([*_default_cors_origins, *_extra_cors_origins])),
    allow_origin_regex=_cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"error": str(exc.detail)})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"error": "Invalid request payload.", "details": exc.errors()},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled API error")
    return JSONResponse(status_code=500, content={"error": f"Internal server error: {exc}"})


def _extract_pdf_bytes(pdf_bytes: bytes) -> str:
    """Extract plain text from uploaded PDF bytes using PyMuPDF."""
    try:
        with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
            text = "\n".join(page.get_text("text") or "" for page in doc).strip()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read uploaded PDF: {exc}") from exc

    if not text:
        raise HTTPException(status_code=400, detail="Uploaded PDF contains no extractable text.")
    return text


async def _parse_incident_input(request: Request) -> tuple[str, bool]:
    """Accept either JSON {'text': '...', 'force_rerun': bool} or multipart form upload (.txt/.pdf or text field)."""
    content_type = (request.headers.get("content-type") or "").lower()

    if "application/json" in content_type:
        try:
            payload = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON body: {exc}") from exc

        if not isinstance(payload, dict) or not isinstance(payload.get("text"), str):
            raise HTTPException(status_code=400, detail="JSON body must include a 'text' string.")
        text = payload["text"].strip()
        if not text:
            raise HTTPException(status_code=400, detail="Incident 'text' cannot be empty.")
        force_rerun = bool(payload.get("force_rerun", False))
        return text, force_rerun

    if "multipart/form-data" in content_type or "application/x-www-form-urlencoded" in content_type:
        form = await request.form()
        force_raw = str(form.get("force_rerun", "")).strip().lower()
        force_rerun = force_raw in {"1", "true", "yes", "on"}
        uploaded = form.get("file")
        if isinstance(uploaded, UploadFile):
            filename = (uploaded.filename or "").lower()
            raw = await uploaded.read()
            if not raw:
                raise HTTPException(status_code=400, detail="Uploaded file is empty.")
            if filename.endswith(".pdf"):
                return _extract_pdf_bytes(raw), force_rerun
            if filename.endswith(".txt") or not filename:
                try:
                    text = raw.decode("utf-8").strip()
                except UnicodeDecodeError:
                    text = raw.decode("latin-1").strip()
                if not text:
                    raise HTTPException(status_code=400, detail="Uploaded text file is empty.")
                return text, force_rerun
            raise HTTPException(status_code=400, detail="Unsupported file type. Upload a .txt or .pdf file.")

        form_text = form.get("text")
        if isinstance(form_text, str) and form_text.strip():
            return form_text.strip(), force_rerun

        raise HTTPException(status_code=400, detail="Provide a .txt/.pdf 'file' or non-empty 'text' field.")

    raise HTTPException(
        status_code=415,
        detail="Unsupported Content-Type. Send application/json or multipart/form-data.",
    )


def _derive_incident_title(incident_id: str, text: str) -> str:
    if incident_id in INCIDENT_TITLES:
        return INCIDENT_TITLES[incident_id]
    for line in text.splitlines():
        cleaned = line.strip().lstrip("#").strip()
        if cleaned:
            return cleaned[:72]
    return incident_id.replace("_", " ").title()


@app.get("/health")
async def health() -> dict[str, Any]:
    return {"status": "ok", "chunks": get_indexed_chunk_count()}


@app.get("/incidents")
async def list_incidents() -> list[dict[str, str]]:
    if not INCIDENTS_DIR.exists():
        return []
    incidents: list[dict[str, str]] = []
    for path in sorted(INCIDENTS_DIR.glob("*.txt")):
        text = path.read_text(encoding="utf-8").strip()
        incident_id = path.stem
        incidents.append(
            {
                "id": incident_id,
                "title": _derive_incident_title(incident_id, text),
                "text": text,
            }
        )
    return incidents


@app.post("/audit")
async def audit_incident(request: Request) -> dict[str, Any]:
    report_text, force_rerun = await _parse_incident_input(request)
    try:
        result = await asyncio.to_thread(run_audit, report_text, None, None, not force_rerun)
        enabled_books = [
            r["name"] for r in list_rulebooks().get("rulebooks", []) if r.get("enabled", True)
        ]
        await asyncio.to_thread(save_past_audit, result, report_text, enabled_books)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Audit pipeline failed: {exc}") from exc
    return result.model_dump()


def _format_sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.post("/audit/stream")
async def audit_incident_stream(request: Request) -> StreamingResponse:
    report_text, force_rerun = await _parse_incident_input(request)
    event_queue: queue.Queue[tuple[str, dict[str, Any]] | None] = queue.Queue()

    def worker() -> None:
        try:
            def on_progress(stage: str) -> None:
                if stage != "done":
                    event_queue.put(("progress", {"stage": stage}))

            def on_timeline(steps) -> None:
                event_queue.put(("timeline", {"steps": [s.model_dump() for s in steps]}))

            audit_res = run_audit(
                report_text,
                progress_callback=on_progress,
                timeline_callback=on_timeline,
                use_cache=not force_rerun,
            )
            enabled_books = [
                r["name"] for r in list_rulebooks().get("rulebooks", []) if r.get("enabled", True)
            ]
            save_past_audit(audit_res, report_text, enabled_books)
            event_queue.put(("progress", {"stage": "done"}))
            event_queue.put(("result", {"stage": "done", "data": audit_res.model_dump()}))
        except Exception as exc:
            logger.exception("Streaming audit failed")
            event_queue.put(("error", {"error": str(exc)}))
        finally:
            event_queue.put(None)

    threading.Thread(target=worker, daemon=True).start()

    async def event_generator():
        while True:
            item = await asyncio.to_thread(event_queue.get)
            if item is None:
                break
            event_name, payload = item
            yield _format_sse(event_name, payload)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/cached")
async def get_cached_audit() -> dict[str, Any]:
    if not CACHED_AUDIT_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail="Cached demo audit not found at data/cached_audit.json.",
        )
    try:
        with CACHED_AUDIT_PATH.open("r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to read cached_audit.json: {exc}") from exc


@app.post("/ask")
async def ask_rulebook(payload: AskRequest) -> dict[str, Any]:
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    try:
        result = await asyncio.to_thread(answer_rulebook_question, question)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Rulebook Q&A failed: {exc}") from exc
    return result.model_dump()


@app.get("/rulebook.pdf")
async def serve_rulebook_pdf(rulebook_id: str | None = None):
    pdf_path = get_active_rulebook_pdf_path(rulebook_id=rulebook_id)
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail=f"Rulebook PDF not found at {pdf_path}.")
    return FileResponse(
        path=pdf_path,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename={pdf_path.name}"},
    )


@app.get("/rule-context")
async def rule_context(rule_id: str, page: int | None = None, rulebook_id: str | None = None) -> dict[str, Any]:
    try:
        ctx = get_rule_context(rule_id=rule_id, page=page, rulebook_id=rulebook_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if ctx is None:
        raise HTTPException(status_code=404, detail=f"Rule '{rule_id}' not found in indexed metadata.")
    return ctx


@app.get("/api/audits")
async def api_list_past_audits() -> dict[str, Any]:
    return {"audits": list_past_audits()}


@app.get("/api/audits/{audit_id}")
async def api_get_past_audit(audit_id: str) -> dict[str, Any]:
    record = get_past_audit(audit_id.strip())
    if record is None:
        raise HTTPException(status_code=404, detail=f"Past audit '{audit_id}' not found.")
    return record


@app.delete("/api/audits/{audit_id}")
async def api_delete_past_audit(audit_id: str) -> dict[str, Any]:
    try:
        remaining = delete_past_audit(audit_id.strip())
        return {"deleted": audit_id.strip(), "audits": remaining}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/rulebooks")
async def api_list_rulebooks() -> dict[str, Any]:
    return list_rulebooks()


@app.patch("/api/rulebooks/{rulebook_id}")
async def api_patch_rulebook(rulebook_id: str, request: Request, enabled: bool | None = None) -> dict[str, Any]:
    next_enabled = enabled
    if next_enabled is None:
        try:
            body = await request.json()
            if isinstance(body, dict) and "enabled" in body:
                next_enabled = bool(body["enabled"])
        except Exception:
            pass
    try:
        return await asyncio.to_thread(toggle_rulebook, rulebook_id.strip(), next_enabled)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/rulebooks/{rulebook_id}/toggle")
async def api_toggle_rulebook(rulebook_id: str, enabled: bool | None = None) -> dict[str, Any]:
    try:
        return await asyncio.to_thread(toggle_rulebook, rulebook_id.strip(), enabled)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/api/rulebooks/{rulebook_id}")
async def api_delete_rulebook(rulebook_id: str) -> dict[str, Any]:
    try:
        return await asyncio.to_thread(delete_rulebook, rulebook_id.strip())
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/rulebooks/upload")
async def api_upload_rulebook(request: Request) -> dict[str, Any]:
    form = await request.form()
    uploaded = form.get("file")
    if not isinstance(uploaded, UploadFile):
        raise HTTPException(status_code=400, detail="Provide a .pdf 'file' field.")
    filename = uploaded.filename or "rulebook.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only .pdf rulebooks/correction slips are supported.")
    raw = await uploaded.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")
    name_val = form.get("rulebook_name") or form.get("name")
    display_name = str(name_val).strip() if isinstance(name_val, str) else None
    try:
        return await asyncio.to_thread(upload_and_ingest_rulebook, raw, filename, display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to ingest PDF: {exc}") from exc


@app.get("/api/diagnostics/retrieval")
async def api_retrieval_diagnostics() -> dict[str, Any]:
    try:
        return await asyncio.to_thread(run_retrieval_diagnostics)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

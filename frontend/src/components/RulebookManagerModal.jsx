import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileUp,
  Loader2,
  Power,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { deleteRulebook, toggleRulebook, uploadRulebook } from "../api";

const INDEX_STEPS = [
  "Extracting text",
  "Chunking rules",
  "Indexing into FAISS & BM25",
];

function formatTimestamp(isoString) {
  if (!isoString) return "Built-in baseline";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function RulebookManagerModal({
  isOpen,
  onClose,
  rulebooksData,
  onRulebookUpdated,
}) {
  const [customName, setCustomName] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [progressIdx, setProgressIdx] = useState(0);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (busyAction !== "upload") {
      setProgressIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setProgressIdx((prev) => (prev < INDEX_STEPS.length - 1 ? prev + 1 : prev));
    }, 900);
    return () => clearInterval(timer);
  }, [busyAction]);

  if (!isOpen) return null;

  const rulebooks = rulebooksData?.rulebooks || [];
  const totalChunks = rulebooksData?.total_chunks ?? 0;
  const enabledChunks = rulebooksData?.enabled_chunks ?? 0;
  const enabledCount = rulebooks.filter((rb) => rb.enabled !== false).length;

  const acceptPdfFile = (file) => {
    if (!file) return;
    setError("");
    setSuccessMsg("");
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Only selectable-text .pdf rulebooks or SOP documents are supported.");
      return;
    }
    setSelectedFile(file);
    if (!customName.trim()) {
      const cleaned = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();
      setCustomName(cleaned);
    }
  };

  const handleFileInput = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) acceptPdfFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) acceptPdfFile(file);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setError("Select or drop a PDF rulebook first.");
      return;
    }
    setBusyAction("upload");
    setProgressIdx(0);
    setError("");
    setSuccessMsg("");
    try {
      const updated = await uploadRulebook(selectedFile, customName);
      setCustomName("");
      setSelectedFile(null);
      onRulebookUpdated(updated);
      setSuccessMsg(
        `Indexed successfully. Active corpus now has ${updated.enabled_chunks} enabled chunks across ${
          updated.rulebooks.filter((r) => r.enabled !== false).length
        } rulebook(s).`
      );
    } catch (err) {
      setError(err.message || "Failed to ingest PDF rulebook.");
    } finally {
      setBusyAction("");
    }
  };

  const handleToggle = async (rb) => {
    if (busyAction) return;
    setBusyAction(`toggle:${rb.id}`);
    setError("");
    setSuccessMsg("");
    try {
      const updated = await toggleRulebook(rb.id, !(rb.enabled !== false));
      onRulebookUpdated(updated);
    } catch (err) {
      setError(err.message || "Failed to update rulebook filter.");
    } finally {
      setBusyAction("");
    }
  };

  const handleDelete = async (rb) => {
    if (busyAction || rb.is_default) return;
    setBusyAction(`delete:${rb.id}`);
    setError("");
    setSuccessMsg("");
    try {
      const updated = await deleteRulebook(rb.id);
      onRulebookUpdated(updated);
      setSuccessMsg(`Removed "${rb.name}" and rebuilt FAISS + BM25 index.`);
    } catch (err) {
      setError(err.message || "Failed to delete rulebook.");
    } finally {
      setBusyAction("");
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0B1120]/65 backdrop-blur-sm p-4 animate-view-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Rulebook Manager"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-[#111827] shadow-2xl border border-orange-100 dark:border-white/10 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-slate-100 dark:border-white/10 bg-[#FFFBF5] dark:bg-[#0B1120]">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F97316]">
              Unified FAISS + BM25 Corpus
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Rulebook Manager &amp; SOP Upload
            </h2>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {enabledChunks} active chunks across {enabledCount} enabled rulebook(s) ({totalChunks} total indexed)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Rulebook Manager"
            className="rounded-full p-2 text-slate-400 hover:bg-orange-100 hover:text-[#F97316] dark:hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-500/15 p-3.5 text-xs font-bold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 p-3.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Drag & Drop Upload New Rulebook */}
          <form
            onSubmit={handleUploadSubmit}
            className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 sm:p-5 border border-orange-100 dark:border-white/10 space-y-3.5"
          >
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#F97316]">
                + Add Rulebook / SOP PDF
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Appends new rules directly to the unified FAISS &amp; BM25 index alongside G&amp;SR Ch. III.
              </p>
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-4 text-center transition-all ${
                isDragging
                  ? "border-[#F97316] bg-orange-50/80 dark:bg-orange-500/10"
                  : selectedFile
                    ? "border-emerald-400 bg-emerald-50/60 dark:bg-emerald-500/10"
                    : "border-orange-200 dark:border-white/15 hover:border-[#F97316] bg-white/70 dark:bg-[#111827]/70"
              }`}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".pdf"
                onChange={handleFileInput}
                className="hidden"
              />
              <div className="flex flex-col items-center gap-1.5">
                <UploadCloud
                  className={`h-6 w-6 ${
                    selectedFile ? "text-emerald-600 dark:text-emerald-400" : "text-[#F97316]"
                  }`}
                />
                {selectedFile ? (
                  <>
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      Ready to index • Click or drop another PDF to replace
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Drag &amp; drop PDF here, or click to browse
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Supports selectable-text PDFs (G&amp;SR Ch. IV, Zonal SRs, SWRs, SOPs). Scanned images are rejected.
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Label Input + Submit */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Rulebook Name / Chapter (e.g., G&SR Ch. IV – Working of Trains)"
                className="flex-1 rounded-xl border border-orange-200 dark:border-white/15 bg-white dark:bg-[#111827] px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none"
              />
              <button
                type="submit"
                disabled={Boolean(busyAction) || !selectedFile}
                className="inline-flex items-center justify-center gap-2 rounded-xl orange-gradient px-4 py-2.5 text-xs font-extrabold text-white shadow-md shadow-orange-500/25 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
              >
                {busyAction === "upload" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Indexing...
                  </>
                ) : (
                  <>
                    <FileUp className="h-4 w-4" />
                    Index into Hybrid Search
                  </>
                )}
              </button>
            </div>

            {/* Live Stage Progress */}
            {busyAction === "upload" && (
              <div className="rounded-xl bg-white dark:bg-[#111827] px-3.5 py-2.5 border border-orange-200 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
                  {INDEX_STEPS.map((label, idx) => {
                    const done = idx < progressIdx;
                    const active = idx === progressIdx;
                    return (
                      <span key={label} className="inline-flex items-center gap-1.5">
                        <span
                          className={
                            active
                              ? "text-[#F97316] animate-pulse"
                              : done
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-slate-400"
                          }
                        >
                          {label}
                        </span>
                        {idx < INDEX_STEPS.length - 1 && (
                          <span className="text-slate-300 dark:text-slate-600">→</span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </form>

          {/* Indexed Rulebooks List */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Indexed Rulebooks ({rulebooks.length})
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">
                Toggle to include or exclude during audit
              </span>
            </div>

            <div className="space-y-2.5">
              {rulebooks.map((rb) => {
                const isEnabled = rb.enabled !== false;
                const isBusyThis =
                  busyAction === `toggle:${rb.id}` || busyAction === `delete:${rb.id}`;
                return (
                  <div
                    key={rb.id}
                    className={`rounded-2xl p-3.5 border transition-all flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                      isEnabled
                        ? "bg-white dark:bg-[#0B1120] border-orange-200 dark:border-orange-500/35 shadow-sm"
                        : "bg-slate-50/70 dark:bg-[#0B1120]/40 border-slate-200/80 dark:border-white/10 opacity-70"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${
                          isEnabled
                            ? "bg-orange-50 dark:bg-orange-500/15 text-[#F97316]"
                            : "bg-slate-200/70 dark:bg-white/10 text-slate-400"
                        }`}
                      >
                        <BookOpen className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                            {rb.name}
                          </p>
                          {rb.is_default && (
                            <span className="rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-extrabold text-slate-500 dark:text-slate-300">
                              Core Manual
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                          {rb.chunk_count ?? rb.chunks} chunks
                          {rb.page_count ? ` • ${rb.page_count} pages` : ""} • {rb.source_filename} •{" "}
                          {formatTimestamp(rb.uploaded_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleToggle(rb)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-extrabold border transition-colors ${
                          isEnabled
                            ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100"
                            : "bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:text-[#0F172A]"
                        }`}
                      >
                        {isBusyThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Power className="h-3 w-3" />
                        )}
                        {isEnabled ? "Enabled" : "Disabled"}
                      </button>

                      {!rb.is_default && (
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleDelete(rb)}
                          title={`Delete ${rb.name} from index`}
                          aria-label={`Delete ${rb.name}`}
                          className="rounded-full p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-300 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

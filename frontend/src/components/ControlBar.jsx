import { useRef } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Database,
  FileText,
  FileUp,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";

export default function ControlBar({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  reportText,
  onChangeReportText,
  uploadedFile,
  onSelectFile,
  onClearFile,
  showCustomTextarea,
  onToggleCustomTextarea,
  onAnalyze,
  onLoadCached,
  isAnalyzing,
  indexedChunks,
  activeRulebookName,
  enabledRulebookCount = 1,
  onOpenRulebookManager,
  forceRerun,
  onToggleForceRerun,
}) {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onSelectFile(file);
    e.target.value = "";
  };

  return (
    <section className="no-print relative z-20 -mt-12 px-4 sm:px-8 lg:px-12">
      <div className="w-full rounded-3xl bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xl p-4 sm:p-6 shadow-2xl shadow-orange-950/10 border border-orange-100/90 dark:border-white/10">
        {/* Main Floating Bar Grid: fits 1280px & 1440px cleanly with zero right-edge clipping */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.4fr_1.2fr_1fr_auto] gap-3 items-stretch">
          {/* Incident Dropdown */}
          <div className="min-w-0 rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-2.5 border border-orange-100 dark:border-white/10 flex flex-col justify-center">
            <label
              htmlFor="incident-select"
              className="text-[11px] font-bold uppercase tracking-wider text-slate-400"
            >
              Incident
            </label>
            <div className="relative flex items-center mt-0.5 min-w-0">
              <select
                id="incident-select"
                value={selectedIncidentId}
                onChange={(e) => onSelectIncident(e.target.value)}
                className="w-full appearance-none bg-transparent pr-7 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none cursor-pointer truncate"
              >
                <option value="custom" className="text-slate-900">
                  Custom / Pasted Incident
                </option>
                <option value="honesty_lock" className="text-slate-900">
                  Honesty Lock Test (Non-G&amp;SR)
                </option>
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id} className="text-slate-900">
                    {inc.title}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 h-4 w-4 text-[#F97316]" />
            </div>
          </div>

          {/* Upload Report (.txt / .pdf) */}
          <div className="min-w-0 rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-2.5 border border-orange-100 dark:border-white/10 flex flex-col justify-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Upload Report (.txt / .pdf)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            {uploadedFile ? (
              <div className="mt-0.5 flex items-center justify-between gap-2 min-w-0">
                <span className="truncate text-sm font-bold text-[#F97316]" title={uploadedFile.name}>
                  {uploadedFile.name}
                </span>
                <button
                  type="button"
                  onClick={onClearFile}
                  className="rounded-full p-1 text-slate-400 hover:bg-orange-100 hover:text-[#F97316] dark:hover:bg-white/10 shrink-0"
                  title="Remove uploaded file"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-0.5 flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] hover:text-[#F97316] transition-colors text-left min-w-0"
              >
                <FileUp className="h-4 w-4 text-[#F97316] shrink-0" />
                <span className="truncate">Choose .txt or .pdf</span>
              </button>
            )}
          </div>

          {/* Interactive Rulebook Chip + "+ Add Rulebook" Trigger */}
          <div
            onClick={onOpenRulebookManager}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenRulebookManager?.();
              }
            }}
            title="Click to manage indexed rulebooks or upload a new G&SR / SOP PDF"
            className="min-w-0 cursor-pointer text-left rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-2.5 border border-orange-100 dark:border-white/10 hover:border-[#F97316] transition-colors flex flex-col justify-center group"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Rulebook
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenRulebookManager?.();
                }}
                className="inline-flex items-center gap-0.5 rounded-full bg-orange-100/90 dark:bg-orange-500/20 px-2 py-0.5 text-[10px] font-extrabold text-[#F97316] hover:bg-[#F97316] hover:text-white transition-colors shrink-0"
              >
                <Plus className="h-2.5 w-2.5" />
                Add Rulebook
              </button>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] min-w-0">
              <BookOpen className="h-4 w-4 text-[#F97316] shrink-0" />
              <span className="truncate" title={activeRulebookName || "G&SR Ch. III – Signals"}>
                {activeRulebookName || "G&SR Ch. III – Signals"}
              </span>
            </div>
            {indexedChunks !== null && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                {indexedChunks} chunks • {enabledRulebookCount} {enabledRulebookCount === 1 ? "book" : "books"} active
              </span>
            )}
          </div>

          {/* Primary CTA (auto column, never clipped) */}
          <button
            type="button"
            disabled={isAnalyzing || (!uploadedFile && !reportText.trim())}
            onClick={onAnalyze}
            className="shrink-0 rounded-2xl orange-gradient px-6 py-3.5 text-sm sm:text-base font-extrabold text-white shadow-lg shadow-orange-500/30 hover:brightness-105 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin shrink-0" />
                <span>Auditing...</span>
              </>
            ) : (
              <>
                <span>Analyze Incident</span>
                <ArrowRight className="h-5 w-5 shrink-0" />
              </>
            )}
          </button>
        </div>

        {/* Secondary Controls: Paste Custom Incident + Load Cached Demo */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onToggleCustomTextarea}
              className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#F97316] dark:text-amber-300 hover:bg-orange-100 dark:hover:bg-white/15 transition-colors"
            >
              <FileText className="h-3.5 w-3.5" />
              {showCustomTextarea ? "Hide incident text" : "Paste custom incident"}
            </button>

            {reportText.trim() && !uploadedFile && !showCustomTextarea && (
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-md lg:max-w-xl">
                Loaded: &ldquo;{reportText.trim().slice(0, 80)}...&rdquo;
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleForceRerun}
              title="Bypass pre-computed cache and run fresh live RAG + Gemini inference"
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border transition-colors ${
                forceRerun
                  ? "bg-orange-50 dark:bg-[#F97316]/20 text-[#F97316] border-[#F97316]"
                  : "bg-white dark:bg-[#0B1120] text-slate-500 dark:text-slate-300 border-slate-200 dark:border-white/15 hover:border-[#F97316]"
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${forceRerun ? "text-[#F97316]" : ""}`} />
              Force Re-Run Live: {forceRerun ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onLoadCached}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1120] px-3.5 py-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#F97316] hover:text-[#F97316] transition-colors disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5 text-[#F97316]" />
              Load cached demo
            </button>
          </div>
        </div>

        {/* Expandable Inline Rounded Textarea */}
        {showCustomTextarea && (
          <div className="mt-4 animate-fade-up">
            <textarea
              rows={6}
              value={reportText}
              onChange={(e) => onChangeReportText(e.target.value)}
              placeholder="Paste a messy railway incident log here (timestamps, Loco Pilot/Station Master actions, signal aspects, shunting events)..."
              className="w-full rounded-2xl border border-orange-200 dark:border-white/15 bg-[#FFFBF5] dark:bg-[#0B1120] p-4 text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:border-[#F97316] focus:ring-2 focus:ring-[#F97316]/20 focus:outline-none"
            />
          </div>
        )}
      </div>
    </section>
  );
}

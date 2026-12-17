import { useEffect } from "react";
import {
  AlertCircle,
  BookOpen,
  Clock,
  FileSearch,
  History,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

function formatAuditTime(isoString) {
  if (!isoString) return "";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PastAuditsDrawer({
  isOpen,
  onClose,
  audits = [],
  loadingList = false,
  loadingAuditId = "",
  deletingAuditId = "",
  error = "",
  onRefresh,
  onSelectAudit,
  onDeleteAudit,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Past Audits History"
    >
      <div
        className="fixed inset-0 bg-[#0B1120]/60 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col bg-white dark:bg-[#111827] shadow-2xl border-l border-orange-100 dark:border-white/10 animate-view-enter">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-orange-100 dark:border-white/10 bg-[#FFFBF5] dark:bg-[#0B1120] px-6 py-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F97316]">
              Forensic Archive
            </p>
            <h2 className="mt-0.5 flex items-center gap-2 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <History className="h-5 w-5 text-[#F97316]" />
              Past Audits ({audits.length})
            </h2>
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              Click any saved audit to inspect its timeline &amp; evidence without re-running AI.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loadingList}
              title="Refresh saved audits"
              aria-label="Refresh saved audits"
              className="rounded-full p-2 text-slate-400 hover:bg-orange-100 hover:text-[#F97316] dark:hover:bg-white/10 transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loadingList ? "animate-spin text-[#F97316]" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Past Audits"
              className="rounded-full p-2 text-slate-400 hover:bg-orange-100 hover:text-[#F97316] dark:hover:bg-white/10 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {error && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-500/15 p-3 text-xs font-bold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loadingList && audits.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#F97316] mb-2" />
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Loading past audits...
              </p>
            </div>
          ) : audits.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-orange-200 dark:border-white/15 bg-[#FFFBF5] dark:bg-[#0B1120]/60 p-8 text-center mt-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 dark:bg-orange-500/15 text-[#F97316] mb-3">
                <FileSearch className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                No Saved Audits Yet
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Run an audit on any railway incident report and the full verified forensic report will be archived here automatically.
              </p>
            </div>
          ) : (
            audits.map((item) => {
              const counts = item.counts || {};
              const meta = item.incident_metadata || {};
              const isBusyLoad = loadingAuditId === item.audit_id;
              const isBusyDelete = deletingAuditId === item.audit_id;
              const trainStationParts = [meta.train_no, meta.station].filter(
                (v) => v && v !== "Unknown"
              );

              return (
                <div
                  key={item.audit_id}
                  onClick={() => !isBusyLoad && !isBusyDelete && onSelectAudit(item.audit_id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !isBusyLoad && !isBusyDelete) {
                      e.preventDefault();
                      onSelectAudit(item.audit_id);
                    }
                  }}
                  className="group cursor-pointer rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 border border-orange-100 dark:border-white/10 hover:border-[#F97316] hover:shadow-md transition-all space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] group-hover:text-[#F97316] transition-colors line-clamp-2">
                        {item.incident_title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-[#F97316]" />
                          {formatAuditTime(item.timestamp)}
                        </span>
                        {trainStationParts.length > 0 && (
                          <span className="rounded-full bg-white dark:bg-[#111827] px-2 py-0.5 border border-slate-200 dark:border-white/10 text-[10px] font-bold">
                            {trainStationParts.join(" • ")}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusyDelete || isBusyLoad}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteAudit(item.audit_id);
                      }}
                      title="Delete saved audit"
                      aria-label={`Delete ${item.incident_title}`}
                      className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-300 transition-colors shrink-0"
                    >
                      {isBusyDelete ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {/* Verdict Summary Badges */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-extrabold text-slate-600 dark:text-slate-300">
                      {item.total_steps} steps
                    </span>
                    {(counts.critical || 0) > 0 && (
                      <span className="rounded-full bg-red-100 dark:bg-red-500/20 px-2 py-0.5 text-[10px] font-extrabold text-red-700 dark:text-red-300">
                        {counts.critical} Critical
                      </span>
                    )}
                    {(counts.warnings || 0) > 0 && (
                      <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
                        {counts.warnings} Warning
                      </span>
                    )}
                    {(counts.compliant || 0) > 0 && (
                      <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        {counts.compliant} Compliant
                      </span>
                    )}
                    {(counts.no_sop || 0) > 0 && (
                      <span className="rounded-full bg-slate-200/70 dark:bg-slate-700/60 px-2 py-0.5 text-[10px] font-extrabold text-slate-600 dark:text-slate-300">
                        {counts.no_sop} No SOP
                      </span>
                    )}
                  </div>

                  {/* Rulebooks Used + Open state */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-orange-100/80 dark:border-white/10">
                    <div className="flex flex-wrap items-center gap-1 min-w-0">
                      {(item.rulebooks_used || []).slice(0, 2).map((rb) => (
                        <span
                          key={rb}
                          className="inline-flex items-center gap-1 rounded-full bg-orange-50 dark:bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-[#F97316] truncate max-w-[200px]"
                        >
                          <BookOpen className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{rb}</span>
                        </span>
                      ))}
                      {(item.rulebooks_used || []).length > 2 && (
                        <span className="text-[10px] font-bold text-slate-400">
                          +{item.rulebooks_used.length - 2} more
                        </span>
                      )}
                    </div>

                    <span className="text-[11px] font-extrabold text-[#F97316] shrink-0">
                      {isBusyLoad ? (
                        <span className="inline-flex items-center gap-1">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Loading...
                        </span>
                      ) : (
                        "Open Report →"
                      )}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}

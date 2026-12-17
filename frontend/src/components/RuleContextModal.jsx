import { useEffect, useState } from "react";
import { BookOpen, ChevronRight, ExternalLink, Loader2, X } from "lucide-react";
import { getRuleContext, getRulebookPdfUrl } from "../api";

export default function RuleContextModal({ targetRule, onClose }) {
  const [loading, setLoading] = useState(false);
  const [contextData, setContextData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!targetRule) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [targetRule, onClose]);

  useEffect(() => {
    if (!targetRule?.rule_id) return;
    let active = true;
    setLoading(true);
    setError("");
    setContextData(null);

    getRuleContext(targetRule.rule_id, targetRule.page_number, targetRule.rulebook_id)
      .then((data) => {
        if (active) setContextData(data);
      })
      .catch((err) => {
        if (active) setError(err.message || "Could not load surrounding rule text.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [targetRule]);

  if (!targetRule) return null;

  const fallbackText = targetRule.fallback_text || "";
  const ruleType =
    contextData?.rule_type ||
    (String(targetRule.rule_id).toUpperCase().startsWith("SR")
      ? "Subsidiary Rule (SR)"
      : "General Rule (GR)");
  const chapter = contextData?.rulebook_name || targetRule.rulebook_name || contextData?.chapter || "Chapter III – Signals";
  const resolvedRulebookId = contextData?.rulebook_id || targetRule.rulebook_id;
  const pageNum = contextData?.page ?? targetRule.page_number;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="G&SR Rulebook Page Preview"
    >
      <div
        className="fixed inset-0 bg-[#0B1120]/60 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white dark:bg-[#111827] shadow-2xl border-l border-orange-100 dark:border-white/10 animate-view-enter">
        {/* Header & Citation Hierarchy */}
        <div className="border-b border-orange-100 dark:border-white/10 bg-[#FFFBF5] dark:bg-[#0B1120] px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-1 text-[11px] font-bold text-[#F97316]">
                <span>G&amp;SR</span>
                <ChevronRight className="h-3 w-3" />
                <span>{chapter}</span>
                <ChevronRight className="h-3 w-3" />
                <span>{ruleType}</span>
              </div>
              <h2 className="mt-1 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Rule {targetRule.rule_id} • Page {pageNum}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close rule preview"
              className="rounded-full p-2 text-slate-400 hover:bg-orange-100 hover:text-[#F97316] dark:hover:bg-white/10 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href={getRulebookPdfUrl(pageNum, resolvedRulebookId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full orange-gradient px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:brightness-105 transition-all"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Open Full PDF at Page {pageNum}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Body: Surrounding Rule Context */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading && (
            <div className="flex items-center gap-2 text-sm font-bold text-[#F97316]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading surrounding G&amp;SR context...
            </div>
          )}

          {error && !fallbackText && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 p-4 text-xs font-bold text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30">
              {error}
            </div>
          )}

          {/* Previous Rule Context */}
          {contextData?.prev_rule && (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#0B1120]/70 p-4 border border-slate-200/80 dark:border-white/10 opacity-80">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                Preceding Clause: Rule {contextData.prev_rule.rule_id} • Page {contextData.prev_rule.page}
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                {contextData.prev_rule.text}
              </p>
            </div>
          )}

          {/* Cited Target Rule */}
          {(contextData?.text || fallbackText) && (
            <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-5 border-2 border-[#F97316] shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#F97316]">
                  Cited Rule {targetRule.rule_id} • Page {pageNum}
                </span>
                <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  {ruleType}
                </span>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-[#0F172A] dark:text-[#F8FAFC] whitespace-pre-line font-medium">
                {contextData?.text || fallbackText}
              </p>
            </div>
          )}

          {/* Next Rule Context */}
          {contextData?.next_rule && (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#0B1120]/70 p-4 border border-slate-200/80 dark:border-white/10 opacity-80">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                Following Clause: Rule {contextData.next_rule.rule_id} • Page {contextData.next_rule.page}
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                {contextData.next_rule.text}
              </p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
